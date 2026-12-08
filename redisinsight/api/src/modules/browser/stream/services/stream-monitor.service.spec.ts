import { Test, TestingModule } from '@nestjs/testing';
import {
  mockBrowserClientMetadata,
  mockStandaloneRedisClient,
  mockDatabaseClientFactory,
} from 'src/__mocks__';
import {
  BrowserToolKeysCommands,
  BrowserToolStreamCommands,
} from 'src/modules/browser/constants/browser-tool-commands';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import ERROR_MESSAGES from 'src/constants/error-messages';
import { RedisErrorCodes } from 'src/constants';
import { StreamMonitorService } from 'src/modules/browser/stream/services/stream-monitor.service';
import { DatabaseClientFactory } from 'src/modules/database/providers/database.client.factory';

/**
 * Scenario from the quick guide (docs/stream-monitor.md, "Testar com um
 * Redis real"): 3 streams, 4 groups, 6 active consumers.
 *
 * pedidos:criados (13 entries)
 * - processamento-pedidos: lastDeliveredId 1764720090000-0, PEL 3,
 *   never-delivered 3, processed 7. Consumers: worker-pedidos-1 (PEL 2),
 *   worker-pedidos-2 (PEL 1), worker-pedidos-3 (PEL 0, idle 2h, inactive).
 * - auditoria: lastDeliveredId 1764720180000-0, PEL 0, never-delivered 1.
 *   The group was created mid-stream (at the then last entry), so its
 *   entries-read logical counter counts the 10 entries that existed
 *   before its creation: entries-read 12, processed 12 - 0 = 12. The mock
 *   shows 2 for this group (only the entries the group actually saw);
 *   Redis does not record the group's creation ID, so the exact
 *   per-group-universe count is not derivable — the service reports the
 *   logical counter (12) and documents the difference.
 * pagamentos:confirmados (10 entries)
 * - baixa-pagamentos: lastDeliveredId <last entry>, PEL 2,
 *   never-delivered 2, processed 6. Consumers: worker-pag-1 (PEL 2),
 *   worker-pag-2 (PEL 0).
 * notificacoes:email (8 entries)
 * - envio-email: lastDeliveredId <last entry>, PEL 1, never-delivered 3,
 *   processed 4. Consumers: mailer-1 (PEL 1), mailer-2 (PEL 0, idle 3h,
 *   inactive).
 *
 * Real-API totals: pendentes 9, em processamento 6, processadas 29
 * (7 + 12 + 6 + 4). The mock totals are 9/6/19: the only difference is
 * the 10 pre-creation entries of `auditoria` counted by entries-read.
 * The overloaded consumer is worker-pedidos-1 in both cases.
 */

const MOCK_STREAMS: Record<
  string,
  {
    length: number;
    groups: {
      name: string;
      consumers: number;
      pending: number;
      lastDeliveredId: string;
      entriesRead: number;
      lag: number;
      consumersReply: (string | number)[][];
      pendingReply: unknown[];
    }[];
  }
> = {
  'pedidos:criados': {
    length: 13,
    groups: [
      {
        name: 'processamento-pedidos',
        consumers: 3,
        pending: 3,
        // 10th of 13 entries: the 3 entries after it were never delivered.
        lastDeliveredId: '1764720090000-0',
        entriesRead: 10,
        lag: 3,
        consumersReply: [
          ['name', 'worker-pedidos-1', 'pending', 2, 'idle', 60000],
          ['name', 'worker-pedidos-2', 'pending', 1, 'idle', 120000],
          ['name', 'worker-pedidos-3', 'pending', 0, 'idle', 7200000],
        ],
        pendingReply: [3, '1764719940000-0', '1764720000000-0', []],
      },
      {
        name: 'auditoria',
        consumers: 1,
        pending: 0,
        // 12th of 13 entries: the last entry was never delivered.
        lastDeliveredId: '1764720180000-0',
        entriesRead: 12,
        lag: 1,
        consumersReply: [['name', 'auditor-1', 'pending', 0, 'idle', 30000]],
        pendingReply: [0, null, null, []],
      },
    ],
  },
  'pagamentos:confirmados': {
    length: 10,
    groups: [
      {
        name: 'baixa-pagamentos',
        consumers: 2,
        pending: 2,
        // 8th of 10 entries: the 2 entries after it were never delivered.
        lastDeliveredId: '1764721070000-0',
        entriesRead: 8,
        lag: 2,
        consumersReply: [
          ['name', 'worker-pag-1', 'pending', 2, 'idle', 45000],
          ['name', 'worker-pag-2', 'pending', 0, 'idle', 90000],
        ],
        pendingReply: [2, '1764721000000-0', '1764721010000-0', []],
      },
    ],
  },
  'notificacoes:email': {
    length: 8,
    groups: [
      {
        name: 'envio-email',
        consumers: 1,
        pending: 1,
        // 5th of 8 entries: the 3 entries after it were never delivered.
        lastDeliveredId: '1764722040000-0',
        entriesRead: 5,
        lag: 3,
        consumersReply: [
          ['name', 'mailer-1', 'pending', 1, 'idle', 20000],
          ['name', 'mailer-2', 'pending', 0, 'idle', 10800000],
        ],
        pendingReply: [1, '1764722000000-0', '1764722000000-0', []],
      },
    ],
  },
};

const buildGroupsReply = (
  stream: (typeof MOCK_STREAMS)[string],
) =>
  stream.groups.map((group) => [
    'name',
    group.name,
    'consumers',
    group.consumers,
    'pending',
    group.pending,
    'last-delivered-id',
    group.lastDeliveredId,
    'entries-read',
    group.entriesRead,
    'lag',
    group.lag,
  ]);

describe('StreamMonitorService', () => {
  const client = mockStandaloneRedisClient;
  let service: StreamMonitorService;

  const setupGuideScenario = (withEntriesRead = true) => {
    client.sendCommand = jest.fn(async (command: unknown[]) => {
      const [cmd, key] = command as [string, string];

      if (cmd === BrowserToolKeysCommands.Exists) {
        return true;
      }
      if (cmd === BrowserToolKeysCommands.Type) {
        return 'stream';
      }
      if (cmd === BrowserToolKeysCommands.Scan) {
        return ['0', Object.keys(MOCK_STREAMS)];
      }
      if (cmd === BrowserToolStreamCommands.XInfoStream) {
        return ['length', MOCK_STREAMS[key].length, 'radix-tree-keys', 1];
      }
      if (cmd === BrowserToolStreamCommands.XInfoGroups) {
        const groups = buildGroupsReply(MOCK_STREAMS[key]);
        if (!withEntriesRead) {
          // Redis < 7.0, or NULL counters: strip entries-read/lag.
          return groups.map((group) => group.slice(0, 8));
        }
        return groups;
      }
      if (cmd === BrowserToolStreamCommands.XRange) {
        // Never-delivered entries after lastDeliveredId, per group.
        const lastDeliveredId = command[2] as string;
        const start = lastDeliveredId.replace(/^\(/, '');
        const undelivered: Record<string, string[]> = {
          '1764720090000-0': [
            '1764720120000-0',
            '1764720180000-0',
            '1764720300000-0',
          ],
          '1764720180000-0': ['1764720300000-0'],
          '1764721070000-0': ['1764721080000-0', '1764721090000-0'],
          '1764722040000-0': [
            '1764722050000-0',
            '1764722060000-0',
            '1764722070000-0',
          ],
        };
        return (undelivered[start] || []).map((id) => [id, ['field', 'value']]);
      }
      throw new Error(`unexpected command: ${cmd}`);
    });

    client.sendPipeline = jest.fn(async (commands: unknown[][]) => {
      const [consumersCommand, pendingCommand] = commands as [
        [string, string, string],
        [string, string, string],
      ];
      const [, key, groupName] = consumersCommand;
      void pendingCommand;
      const group = MOCK_STREAMS[key].groups.find(
        (candidate) => candidate.name === groupName,
      )!;
      return [
        [null, group.consumersReply],
        [null, group.pendingReply],
      ];
    });
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StreamMonitorService,
        {
          provide: DatabaseClientFactory,
          useFactory: mockDatabaseClientFactory,
        },
      ],
    }).compile();

    service = module.get(StreamMonitorService);
  });

  describe('getMonitor', () => {
    it('should return the guide scenario rows sorted, totals and overloaded consumer (entries-read path)', async () => {
      setupGuideScenario(true);

      const result = await service.getMonitor(mockBrowserClientMetadata, {
        keys: [
          'pedidos:criados',
          'pagamentos:confirmados',
          'notificacoes:email',
        ],
      });

      expect(result.sobrecarregado).toEqual('worker-pedidos-1');
      expect(result.totais).toEqual({
        pendentes: 9,
        emProcessamento: 6,
        processadas: 29,
      });
      expect(result.consumidores.map((row) => row.nome)).toEqual([
        'worker-pedidos-1',
        'worker-pedidos-2',
        'mailer-1',
        'worker-pedidos-3',
        'mailer-2',
        'worker-pag-1',
        'worker-pag-2',
        'auditor-1',
      ]);
      expect(result.consumidores[0]).toEqual(
        expect.objectContaining({
          nome: 'worker-pedidos-1',
          stream: 'pedidos:criados',
          grupo: 'processamento-pedidos',
          ativo: true,
          pendentes: 3,
          emProcessamento: 2,
          processadas: 7,
        }),
      );
      // auditoria: the logical counter counts the 10 pre-creation entries.
      expect(result.consumidores[7]).toEqual(
        expect.objectContaining({
          nome: 'auditor-1',
          stream: 'pedidos:criados',
          grupo: 'auditoria',
          ativo: true,
          pendentes: 1,
          emProcessamento: 0,
          processadas: 12,
        }),
      );
      // Inactive consumers (idle >= 1h) never get the badge.
      expect(
        result.consumidores.find((row) => row.nome === 'worker-pedidos-3'),
      ).toEqual(expect.objectContaining({ ativo: false }));
      expect(
        result.consumidores.find((row) => row.nome === 'mailer-2'),
      ).toEqual(expect.objectContaining({ ativo: false }));
    });

    it('should return the same counts through the XRANGE fallback (no entries-read/lag)', async () => {
      setupGuideScenario(false);

      const result = await service.getMonitor(mockBrowserClientMetadata, {
        keys: [
          'pedidos:criados',
          'pagamentos:confirmados',
          'notificacoes:email',
        ],
      });

      expect(result.sobrecarregado).toEqual('worker-pedidos-1');
      expect(result.totais).toEqual({
        pendentes: 9,
        emProcessamento: 6,
        processadas: 29,
      });
      expect(result.consumidores.map((row) => row.nome)).toEqual([
        'worker-pedidos-1',
        'worker-pedidos-2',
        'mailer-1',
        'worker-pedidos-3',
        'mailer-2',
        'worker-pag-1',
        'worker-pag-2',
        'auditor-1',
      ]);
    });

    it('should list all streams when no keys are requested', async () => {
      setupGuideScenario(true);

      const result = await service.getMonitor(mockBrowserClientMetadata, {});

      expect(result.consumidores).toHaveLength(8);
      expect(result.totais).toEqual({
        pendentes: 9,
        emProcessamento: 6,
        processadas: 29,
      });
      expect(client.sendCommand).toHaveBeenCalledWith(
        expect.arrayContaining([BrowserToolKeysCommands.Scan]),
      );
    });

    it('should return empty rows and null overloaded consumer when there are no streams', async () => {
      client.sendCommand = jest.fn(async (command: unknown[]) => {
        if (command[0] === BrowserToolKeysCommands.Scan) {
          return ['0', []];
        }
        throw new Error(`unexpected command: ${command[0]}`);
      });
      client.sendPipeline = jest.fn();

      const result = await service.getMonitor(mockBrowserClientMetadata, {});

      expect(result).toEqual({
        consumidores: [],
        sobrecarregado: null,
        totais: { pendentes: 0, emProcessamento: 0, processadas: 0 },
      });
    });

    it('should throw Not Found when a requested key does not exist', async () => {
      client.sendCommand = jest.fn(async (command: unknown[]) => {
        if (command[0] === BrowserToolKeysCommands.Exists) {
          return false;
        }
        throw new Error(`unexpected command: ${command[0]}`);
      });
      client.sendPipeline = jest.fn();

      try {
        await service.getMonitor(mockBrowserClientMetadata, {
          keys: ['pedidos:criados'],
        });
        fail();
      } catch (e) {
        expect(e).toBeInstanceOf(NotFoundException);
        expect(e.message).toEqual(ERROR_MESSAGES.KEY_NOT_EXIST);
      }
    });

    it('should throw Bad Request when a requested key is not a stream', async () => {
      client.sendCommand = jest.fn(async (command: unknown[]) => {
        if (command[0] === BrowserToolKeysCommands.Exists) {
          return true;
        }
        if (command[0] === BrowserToolKeysCommands.Type) {
          return 'string';
        }
        throw new Error(`unexpected command: ${command[0]}`);
      });
      client.sendPipeline = jest.fn();

      try {
        await service.getMonitor(mockBrowserClientMetadata, {
          keys: ['pedidos:criados'],
        });
        fail();
      } catch (e) {
        expect(e).toBeInstanceOf(BadRequestException);
        expect(e.message).toContain('is not a stream');
      }
    });

    it('should throw Wrong Type error', async () => {
      client.sendCommand = jest.fn(async (command: unknown[]) => {
        if (command[0] === BrowserToolKeysCommands.Exists) {
          return true;
        }
        if (command[0] === BrowserToolKeysCommands.Type) {
          return 'stream';
        }
        throw new Error(RedisErrorCodes.WrongType);
      });
      client.sendPipeline = jest.fn();

      try {
        await service.getMonitor(mockBrowserClientMetadata, {
          keys: ['pedidos:criados'],
        });
        fail();
      } catch (e) {
        expect(e).toBeInstanceOf(BadRequestException);
        expect(e.message).toEqual(RedisErrorCodes.WrongType);
      }
    });

    it('should throw Internal Server error', async () => {
      client.sendCommand = jest.fn(async () => {
        throw new Error('oO');
      });
      client.sendPipeline = jest.fn();

      try {
        await service.getMonitor(mockBrowserClientMetadata, {
          keys: ['pedidos:criados'],
        });
        fail();
      } catch (e) {
        expect(e).toBeInstanceOf(InternalServerErrorException);
        expect(e.message).toEqual('oO');
      }
    });
  });

  describe('compararLinhas / encontrarSobrecarregado', () => {
    const row = (nome: string, overrides = {}) => ({
      nome,
      stream: 'pedidos:criados',
      grupo: 'processamento-pedidos',
      ativo: true,
      ultimaAtividade: null,
      pendentes: 0,
      emProcessamento: 0,
      processadas: 0,
      ...overrides,
    });

    it('should sort by pendentes desc, emProcessamento desc, processadas desc, nome asc', () => {
      const linhas = [
        row('b', { pendentes: 1, emProcessamento: 2, processadas: 5 }),
        row('a', { pendentes: 3, emProcessamento: 0, processadas: 0 }),
        row('c', { pendentes: 3, emProcessamento: 1, processadas: 4 }),
        row('d', { pendentes: 3, emProcessamento: 1, processadas: 9 }),
      ];
      expect(
        StreamMonitorService.ordenarLinhas(linhas).map((linha) => linha.nome),
      ).toEqual(['d', 'c', 'a', 'b']);
    });

    it('should return null when no active consumer has messages in processing', () => {
      expect(
        StreamMonitorService.encontrarSobrecarregado([
          row('a', { emProcessamento: 0 }),
          row('b', { emProcessamento: 0, ativo: false }),
        ]),
      ).toBeNull();
    });

    it('should mark an active consumer with a single message in processing when it is the largest (no floor)', () => {
      const linhas = [
        row('a', { emProcessamento: 1 }),
        row('b', { emProcessamento: 0 }),
      ];
      expect(
        StreamMonitorService.encontrarSobrecarregado(linhas)?.nome,
      ).toEqual('a');
    });

    it('should break a tie at the top with the row ordering', () => {
      const linhas = [
        row('b', { pendentes: 1, emProcessamento: 2, processadas: 5 }),
        row('a', { pendentes: 3, emProcessamento: 2, processadas: 1 }),
      ];
      expect(
        StreamMonitorService.encontrarSobrecarregado(linhas)?.nome,
      ).toEqual('a');
    });

    it('should never mark an inactive consumer', () => {
      const linhas = [
        row('a', { emProcessamento: 5, ativo: false }),
        row('b', { emProcessamento: 1 }),
      ];
      expect(
        StreamMonitorService.encontrarSobrecarregado(linhas)?.nome,
      ).toEqual('b');
    });
  });
});
