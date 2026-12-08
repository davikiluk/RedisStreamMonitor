import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class GetStreamMonitorDto {
  @ApiPropertyOptional({
    description:
      'Stream keys to monitor. When omitted, all stream keys of the database are listed (SCAN TYPE stream).',
    type: String,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keys?: string[];

  @ApiPropertyOptional({
    description:
      'Page size (COUNT) of the XRANGE calls used to count never-delivered entries of a group when the server does not report entries-read/lag (Redis < 7.0, or NULL counters). It is a paging size, not a ceiling for the list: the list always contains one row per consumer.',
    type: Number,
    default: 100,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxEntries?: number = 100;
}

export class StreamMonitorConsumerRowDto {
  @ApiProperty({
    type: String,
    description: 'Name of the consumer (XINFO CONSUMERS).',
  })
  @IsString()
  nome: string;

  @ApiProperty({
    type: String,
    description: 'Key of the stream the consumer belongs to.',
  })
  @IsString()
  stream: string;

  @ApiProperty({
    type: String,
    description: 'Name of the consumer group (XINFO GROUPS).',
  })
  @IsString()
  grupo: string;

  @ApiProperty({
    type: Boolean,
    description:
      'Whether the consumer is active. Derived from XINFO CONSUMERS idle: active when idle is below the configured limit (see StreamMonitorService.ACTIVE_IDLE_LIMIT_MS).',
  })
  @IsBoolean()
  ativo: boolean;

  @ApiProperty({
    type: String,
    description:
      'Last activity of the consumer (ISO 8601), computed as now minus XINFO CONSUMERS idle. Null when idle is not reported.',
    nullable: true,
  })
  ultimaAtividade: string | null;

  @ApiProperty({
    type: Number,
    description:
      'Pending messages: entries of the group that were never delivered to any consumer (group queue). The same value repeats on every row of the group and must never be summed across rows.',
  })
  @IsInt()
  pendentes: number;

  @ApiProperty({
    type: Number,
    description:
      'Messages in processing: entries delivered to this consumer and waiting for ACK (its own PEL, XINFO CONSUMERS pending).',
  })
  @IsInt()
  emProcessamento: number;

  @ApiProperty({
    type: Number,
    description:
      'Processed messages of the group, DERIVED: total visible to the group minus PEL minus never-delivered entries. Redis does not store ACK history, so the count is only observable per group and is repeated on every row of the group; it is never split across consumers.',
  })
  @IsInt()
  processadas: number;
}

export class StreamMonitorTotalsDto {
  @ApiProperty({
    type: Number,
    description:
      'Pending messages, summed once per distinct group (stream + group), never summing rows.',
  })
  @IsInt()
  pendentes: number;

  @ApiProperty({
    type: Number,
    description: 'Messages in processing (PEL), summed once per distinct group.',
  })
  @IsInt()
  emProcessamento: number;

  @ApiProperty({
    type: Number,
    description:
      'Processed messages, summed once per distinct group from the per-group derivation.',
  })
  @IsInt()
  processadas: number;
}

export class GetStreamMonitorResponse {
  @ApiProperty({
    type: StreamMonitorConsumerRowDto,
    isArray: true,
    description:
      'One row per consumer, already sorted by pendentes desc, emProcessamento desc, processadas desc, nome asc. A consumer in two groups appears twice (two rows). A group without consumers produces no row, but its queue still counts in totais.',
  })
  @Type(() => StreamMonitorConsumerRowDto)
  consumidores: StreamMonitorConsumerRowDto[];

  @ApiProperty({
    type: String,
    description:
      'Name of the single overloaded consumer (the active consumer with the most messages in processing) or null when no active consumer has messages in processing. There is no minimum threshold: an active consumer with a single message in processing is marked when it is the largest.',
    nullable: true,
  })
  sobrecarregado: string | null;

  @ApiProperty({
    type: StreamMonitorTotalsDto,
    description:
      'Totals computed once per distinct group (stream + group). The pendentes of a group are counted once, even when the group has several consumers.',
  })
  @Type(() => StreamMonitorTotalsDto)
  totais: StreamMonitorTotalsDto;
}
