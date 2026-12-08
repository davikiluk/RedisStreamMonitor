export type StreamMessageStatus = 'pendente' | 'em processamento' | 'processada'

export interface StreamMessagePayload {
  [chave: string]: string | number
}

export interface StreamMessage {
  id: string
  stream: string
  grupo: string
  consumidor: string | null
  payload: StreamMessagePayload
  status: StreamMessageStatus
  criadoEm: string
  entregueEm: string | null
  processadoEm: string | null
}

export interface StreamConsumer {
  nome: string
  ativo: boolean
  ultimaAtividade: string | null
  mensagens: StreamMessage[]
}

export interface StreamConsumerGroup {
  nome: string
  naoAtribuidas: StreamMessage[]
  consumidores: StreamConsumer[]
}

export interface StreamMonitorStream {
  nome: string
  grupos: StreamConsumerGroup[]
}

export interface StreamStatusCounts {
  pendentes: number
  emProcessamento: number
  processadas: number
  total: number
}

export interface StreamMonitorData {
  streams: StreamMonitorStream[]
  totais: StreamStatusCounts
  totalStreams: number
  totalConsumidores: number
}

/**
 * Uma linha da visão macro: um consumidor com o contexto da stream e do
 * grupo a que ele pertence.
 *
 * Atenção: `contagens.pendentes` é a fila de pendentes do grupo
 * (`grupo.naoAtribuidas.length`), e não um número próprio do consumidor —
 * no Redis, uma mensagem pendente ainda não foi entregue a nenhum
 * consumidor, então ela pertence ao grupo. Somar `pendentes` de todas as
 * linhas contaria a mesma fila várias vezes; os totais globais ficam em
 * `StreamMonitorData.totais`.
 */
export interface StreamConsumerRow {
  consumidor: StreamConsumer
  grupo: StreamConsumerGroup
  stream: string
  contagens: StreamStatusCounts
}
