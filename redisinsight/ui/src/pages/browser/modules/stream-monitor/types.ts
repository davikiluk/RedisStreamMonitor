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
