import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { RedisErrorCodes } from 'src/constants';
import { catchAclError } from 'src/utils';
import {
  BrowserToolKeysCommands,
  BrowserToolStreamCommands,
} from 'src/modules/browser/constants/browser-tool-commands';
import {
  GetStreamMonitorDto,
  GetStreamMonitorResponse,
  StreamMonitorConsumerRowDto,
  StreamMonitorTotalsDto,
} from 'src/modules/browser/stream/dto';
import { plainToInstance } from 'class-transformer';
import { RedisDataType, RedisString } from 'src/common/constants';
import { ClientMetadata } from 'src/common/models';
import { DatabaseClientFactory } from 'src/modules/database/providers/database.client.factory';
import { RedisClient } from 'src/modules/redis/client';
import { checkIfKeyNotExists } from 'src/modules/browser/utils';
import { convertArrayReplyToObject } from 'src/modules/redis/utils';

/**
 * A consumer is considered active when its XINFO CONSUMERS idle (ms since its
 * last interaction with the group) is below this limit. This is a product
 * decision, not Redis data: Redis only reports idle, never "active".
 */
const ACTIVE_IDLE_LIMIT_MS = 60 * 60 * 1000; // 1 hour

/**
 * Page size of the SCAN calls used to list stream keys when no keys are
 * requested. It is a paging size, not a ceiling: the loop runs until the
 * cursor returns to 0.
 */
const SCAN_COUNT = 1000;

interface MonitorGroupStats {
  name: string;
  /** Size of the group PEL (XPENDING summary). */
  pel: number;
  /** Entries of the group that were never delivered to any consumer. */
  nuncaEntregues: number;
  /**
   * Processed messages of the group, derived. Redis stores no ACK history,
   * so this is only observable per group, never per consumer.
   */
  processadas: number;
  consumidores: {
    nome: string;
    /** Own PEL entries of the consumer (XINFO CONSUMERS pending). */
    emProcessamento: number;
    /** Idle in ms (XINFO CONSUMERS idle). */
    idle: number | null;
  }[];
}

@Injectable()
export class StreamMonitorService {
  private logger = new Logger('StreamMonitorService');

  constructor(private databaseClientFactory: DatabaseClientFactory) {}

  /**
   * Aggregated monitor for the Stream Monitor macro view.
   * Returns one row per consumer, already sorted, the single overloaded
   * consumer (or null) and totals computed once per distinct group.
   * No step writes to Redis.
   * @param clientMetadata
   * @param dto
   */
  async getMonitor(
    clientMetadata: ClientMetadata,
    dto: GetStreamMonitorDto,
  ): Promise<GetStreamMonitorResponse> {
    try {
      this.logger.debug('Getting stream monitor data.', clientMetadata);
      const client: RedisClient =
        await this.databaseClientFactory.getOrCreateClient(clientMetadata);

      const keys = await this.resolveStreamKeys(client, dto.keys);
      const pageSize = dto.maxEntries ?? 100;

      const linhas: StreamMonitorConsumerRowDto[] = [];
      const totais: StreamMonitorTotalsDto = {
        pendentes: 0,
        emProcessamento: 0,
        processadas: 0,
      };

      for (const key of keys) {
        const grupos = await this.getGroupStats(client, key, pageSize);

        for (const grupo of grupos) {
          // Totals are computed once per distinct group (stream + group).
          // The pendentes of a group are counted once, even when the group
          // has several consumers: summing rows would count the same queue
          // once per consumer.
          totais.pendentes += grupo.nuncaEntregues;
          totais.emProcessamento += grupo.pel;
          totais.processadas += grupo.processadas;

          for (const consumidor of grupo.consumidores) {
            const idle = consumidor.idle;
            linhas.push({
              nome: consumidor.nome,
              stream: key,
              grupo: grupo.name,
              ativo: idle != null && idle < ACTIVE_IDLE_LIMIT_MS,
              ultimaAtividade:
                idle != null
                  ? new Date(Date.now() - idle).toISOString()
                  : null,
              // The group queue repeats on every row of the group.
              pendentes: grupo.nuncaEntregues,
              emProcessamento: consumidor.emProcessamento,
              // Derived per group: Redis does not record which consumer
              // acknowledged which message, so the group total is shown on
              // every row of the group instead of inventing a split.
              processadas: grupo.processadas,
            });
          }
        }
      }

      const ordenadas = StreamMonitorService.ordenarLinhas(linhas);
      const sobrecarregado =
        StreamMonitorService.encontrarSobrecarregado(ordenadas);

      return plainToInstance(GetStreamMonitorResponse, {
        consumidores: ordenadas,
        sobrecarregado: sobrecarregado?.nome ?? null,
        totais,
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }

      if (
        error instanceof BadRequestException ||
        (error as Error)?.message?.includes(RedisErrorCodes.WrongType)
      ) {
        throw new BadRequestException((error as Error).message);
      }

      this.logger.error('Failed to get stream monitor data.', error);
      throw catchAclError(error);
    }
  }

  /**
   * Resolve the stream keys to monitor: the requested keys (validated as
   * existing stream keys) or, when none are requested, every stream key of
   * the database (SCAN TYPE stream).
   */
  private async resolveStreamKeys(
    client: RedisClient,
    keys?: string[],
  ): Promise<string[]> {
    if (keys?.length) {
      const resolved: string[] = [];
      for (const key of keys) {
        await checkIfKeyNotExists(key as RedisString, client);
        const type = (
          await client.sendCommand([
            BrowserToolKeysCommands.Type,
            key,
          ])
        )?.toString();

        if (type !== RedisDataType.Stream) {
          throw new BadRequestException(
            `Key "${key}" is not a stream (type: ${type}).`,
          );
        }
        resolved.push(key);
      }
      return resolved;
    }

    const found: string[] = [];
    let cursor = '0';
    do {
      const reply = (await client.sendCommand([
        BrowserToolKeysCommands.Scan,
        cursor,
        'MATCH',
        '*',
        'COUNT',
        `${SCAN_COUNT}`,
        'TYPE',
        RedisDataType.Stream,
      ])) as [unknown, unknown[]];
      const [nextCursor, batch] = reply || [];
      cursor = nextCursor?.toString() ?? '0';
      found.push(...(batch || []).map((key) => key?.toString() ?? ''));
    } while (cursor !== '0');
    return found;
  }

  /**
   * Per-group stats of one stream: PEL size, never-delivered count,
   * derived processed count and the consumers with their own pending and
   * idle. Steps 2-5 of the design: XINFO STREAM (total), XINFO GROUPS
   * (groups + lastDeliveredId) and, per group, XINFO CONSUMERS + XPENDING
   * (summary) in a single pipeline.
   */
  private async getGroupStats(
    client: RedisClient,
    key: string,
    pageSize: number,
  ): Promise<MonitorGroupStats[]> {
    const info = convertArrayReplyToObject(
      (await client.sendCommand([
        BrowserToolStreamCommands.XInfoStream,
        key,
      ])) as string[],
    );
    const total = Number(info.length ?? 0);

    const groupsReply = (await client.sendCommand([
      BrowserToolStreamCommands.XInfoGroups,
      key,
    ])) as unknown[];

    const stats: MonitorGroupStats[] = [];
    for (const rawGroup of groupsReply || []) {
      const group = StreamMonitorService.parseGroupInfo(rawGroup);

      const [[consumersError, consumersReply], [pendingError, pendingReply]] =
        await client.sendPipeline([
          [BrowserToolStreamCommands.XInfoConsumers, key, group.name],
          [BrowserToolStreamCommands.XPending, key, group.name],
        ]);
      if (consumersError) {
        throw consumersError;
      }
      if (pendingError) {
        throw pendingError;
      }

      // XPENDING summary: [count, smallestId, greatestId, [[consumer, count], ...]]
      const pel = Number(
        (pendingReply as unknown[])?.[0] ?? group.pending ?? 0,
      );

      const consumidores = ((consumersReply as unknown[]) || []).map(
        (rawConsumer) => {
          const consumer =
            StreamMonitorService.parseConsumerInfo(rawConsumer);
          return {
            nome: consumer.name,
            emProcessamento: consumer.pending,
            idle: consumer.idle,
          };
        },
      );

      const { nuncaEntregues, processadas } =
        await this.deriveGroupCounts(client, key, {
          total,
          pel,
          lastDeliveredId: group.lastDeliveredId,
          entriesRead: group.entriesRead,
          lag: group.lag,
        }, pageSize);

      stats.push({
        name: group.name,
        pel,
        nuncaEntregues,
        processadas,
        consumidores,
      });
    }
    return stats;
  }

  /**
   * Derive the two counts Redis does not report directly, per group.
   *
   * Redis >= 7.0 reports entries-read and lag in XINFO GROUPS:
   * - never-delivered = lag (entries still waiting to be delivered)
   * - processed = entries-read - PEL
   * entries-read is a *logical* counter: the number of entries the group
   * "should have read" to get to its current last-delivered-id. For a
   * group created at 0 (or at the first entry) that is exactly the number
   * of entries it delivered, so processed is exact. For a group created
   * mid-stream (for example the guide's `auditoria`, created at the then
   * last entry), entries-read also counts the entries that existed before
   * the group was created and that the group never saw: with the guide
   * data the real API reports 12 processed for `auditoria` (10 entries
   * before its creation + 2 delivered - 0 PEL), while the mock shows 2
   * (only the entries the group actually saw). Redis does not record a
   * group's creation ID, so the exact per-group-universe count is not
   * derivable from Redis data alone; the service reports the logical
   * counter and documents the difference instead of inventing a split.
   * entries-read and lag are NULL when the group was created with an
   * arbitrary ID or entries were deleted after last-delivered-id (see the
   * XINFO GROUPS docs); both cases fall through to the XRANGE path below.
   *
   * Without entries-read/lag (Redis < 7.0, or NULL counters):
   * - never-delivered = entries with ID greater than lastDeliveredId,
   *   counted with XRANGE (exclusive start) in pages of `pageSize`
   * - processed = total (XLEN) - PEL - never-delivered
   * This is exact for groups created at 0/$ and gives the same logical
   * count as the entries-read path otherwise (XLEN - lag = entries-read
   * when nothing was deleted).
   *
   * Both paths clamp processed at 0.
   */
  private async deriveGroupCounts(
    client: RedisClient,
    key: string,
    group: {
      total: number;
      pel: number;
      lastDeliveredId: string;
      entriesRead: number | null;
      lag: number | null;
    },
    pageSize: number,
  ): Promise<{ nuncaEntregues: number; processadas: number }> {
    if (group.entriesRead != null && group.lag != null) {
      return {
        nuncaEntregues: group.lag,
        processadas: Math.max(0, group.entriesRead - group.pel),
      };
    }

    const nuncaEntregues = await this.countUndelivered(
      client,
      key,
      group.lastDeliveredId,
      pageSize,
    );
    return {
      nuncaEntregues,
      processadas: Math.max(0, group.total - group.pel - nuncaEntregues),
    };
  }

  /**
   * Count the entries of a stream with ID greater than lastDeliveredId
   * (the entries the group never saw), paging XRANGE with an exclusive
   * start so no entry is counted twice.
   */
  private async countUndelivered(
    client: RedisClient,
    key: string,
    lastDeliveredId: string,
    pageSize: number,
  ): Promise<number> {
    let count = 0;
    let start = `(${lastDeliveredId}`;
    for (;;) {
      const entries = (await client.sendCommand([
        BrowserToolStreamCommands.XRange,
        key,
        start,
        '+',
        'COUNT',
        `${pageSize}`,
      ])) as unknown[][];
      if (!entries?.length) {
        break;
      }
      count += entries.length;
      if (entries.length < pageSize) {
        break;
      }
      start = `(${entries[entries.length - 1][0]}`;
    }
    return count;
  }

  /**
   * Parse one XINFO GROUPS entry (flat array) into its fields.
   * entries-read and lag only exist on Redis >= 7.0, and are NULL when the
   * group's read counter is invalid (arbitrary creation ID or deletions
   * after last-delivered-id); they are null otherwise.
   */
  private static parseGroupInfo(rawGroup: unknown): {
    name: string;
    consumers: number;
    pending: number;
    lastDeliveredId: string;
    entriesRead: number | null;
    lag: number | null;
  } {
    const info = convertArrayReplyToObject(rawGroup as string[]);
    return {
      name: info.name?.toString(),
      consumers: Number(info.consumers ?? 0),
      pending: Number(info.pending ?? 0),
      lastDeliveredId: info['last-delivered-id']?.toString() ?? '0-0',
      entriesRead:
        info['entries-read'] != null ? Number(info['entries-read']) : null,
      lag: info.lag != null ? Number(info.lag) : null,
    };
  }

  /**
   * Parse one XINFO CONSUMERS entry (flat array) into its fields.
   */
  private static parseConsumerInfo(rawConsumer: unknown): {
    name: string;
    pending: number;
    idle: number | null;
  } {
    const info = convertArrayReplyToObject(rawConsumer as string[]);
    return {
      name: info.name?.toString(),
      pending: Number(info.pending ?? 0),
      idle: info.idle != null ? Number(info.idle) : null,
    };
  }

  /**
   * Row ordering of the macro view: pendentes desc, emProcessamento desc,
   * processadas desc, nome asc. Mirrors the UI compararConsumidores.
   */
  static compararLinhas(
    a: StreamMonitorConsumerRowDto,
    b: StreamMonitorConsumerRowDto,
  ): number {
    return (
      b.pendentes - a.pendentes ||
      b.emProcessamento - a.emProcessamento ||
      b.processadas - a.processadas ||
      a.nome.localeCompare(b.nome, 'pt-BR')
    );
  }

  static ordenarLinhas(
    linhas: StreamMonitorConsumerRowDto[],
  ): StreamMonitorConsumerRowDto[] {
    return [...linhas].sort(StreamMonitorService.compararLinhas);
  }

  /**
   * The single overloaded consumer, or null. Only active consumers can be
   * marked. There is no minimum threshold: an active consumer with a single
   * message in processing is marked when it is the largest. A tie at the
   * top is broken by the row ordering (compararLinhas). Returns null when
   * no active consumer has messages in processing.
   */
  static encontrarSobrecarregado(
    linhasOrdenadas: StreamMonitorConsumerRowDto[],
  ): StreamMonitorConsumerRowDto | null {
    const ativos = linhasOrdenadas.filter((linha) => linha.ativo);
    if (!ativos.length) {
      return null;
    }
    const [maior] = [...ativos].sort(
      (a, b) =>
        b.emProcessamento - a.emProcessamento ||
        StreamMonitorService.compararLinhas(a, b),
    );
    if (maior.emProcessamento === 0) {
      return null;
    }
    return maior;
  }
}
