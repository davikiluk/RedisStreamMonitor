import {
  StreamConsumer,
  StreamConsumerGroup,
  StreamMessage,
  StreamMessageStatus,
  StreamMonitorStream,
  StreamStatusCounts,
} from './types'

export const STATUS_LABELS: Record<StreamMessageStatus, string> = {
  pendente: 'Pendente',
  'em processamento': 'Em processamento',
  processada: 'Processada',
}

export const STATUS_DESCRIPTIONS: Record<StreamMessageStatus, string> = {
  pendente:
    'Na stream, ainda não entregue a nenhum consumidor.',
  'em processamento':
    'Entregue a um consumidor, aguardando ACK (PEL / XPENDING).',
  processada: 'Confirmada com XACK.',
}

export const contarPorStatus = (
  mensagens: StreamMessage[],
): StreamStatusCounts => {
  const counts: StreamStatusCounts = {
    pendentes: 0,
    emProcessamento: 0,
    processadas: 0,
    total: mensagens.length,
  }

  mensagens.forEach((mensagem) => {
    if (mensagem.status === 'pendente') {
      counts.pendentes += 1
    } else if (mensagem.status === 'em processamento') {
      counts.emProcessamento += 1
    } else {
      counts.processadas += 1
    }
  })

  return counts
}

export const mensagensDoConsumidor = (
  consumidor: StreamConsumer,
): StreamMessage[] => consumidor.mensagens

export const mensagensDoGrupo = (
  grupo: StreamConsumerGroup,
): StreamMessage[] => [
  ...grupo.naoAtribuidas,
  ...grupo.consumidores.flatMap((consumidor) => consumidor.mensagens),
]

export const mensagensDaStream = (
  stream: StreamMonitorStream,
): StreamMessage[] =>
  stream.grupos.flatMap((grupo) => mensagensDoGrupo(grupo))

export const contarConsumidor = (
  consumidor: StreamConsumer,
): StreamStatusCounts => contarPorStatus(mensagensDoConsumidor(consumidor))

export const contarGrupo = (
  grupo: StreamConsumerGroup,
): StreamStatusCounts => contarPorStatus(mensagensDoGrupo(grupo))

export const contarStream = (
  stream: StreamMonitorStream,
): StreamStatusCounts => contarPorStatus(mensagensDaStream(stream))

export const contarTodos = (
  streams: StreamMonitorStream[],
): StreamStatusCounts =>
  contarPorStatus(streams.flatMap((stream) => mensagensDaStream(stream)))

export const contarConsumidores = (streams: StreamMonitorStream[]): number =>
  streams.reduce(
    (total, stream) =>
      total +
      stream.grupos.reduce(
        (subtotal, grupo) => subtotal + grupo.consumidores.length,
        0,
      ),
    0,
  )

export const filtrarStreams = (
  streams: StreamMonitorStream[],
  termo: string,
): StreamMonitorStream[] => {
  const busca = termo.trim().toLowerCase()

  if (!busca) {
    return streams
  }

  return streams
    .map((stream) => {
      if (stream.nome.toLowerCase().includes(busca)) {
        return stream
      }

      const grupos = stream.grupos
        .map((grupo) => {
          if (grupo.nome.toLowerCase().includes(busca)) {
            return grupo
          }

          const consumidores = grupo.consumidores.filter((consumidor) =>
            consumidor.nome.toLowerCase().includes(busca),
          )

          if (consumidores.length === 0) {
            return null
          }

          return { ...grupo, consumidores }
        })
        .filter((grupo): grupo is StreamConsumerGroup => grupo !== null)

      if (grupos.length === 0) {
        return null
      }

      return { ...stream, grupos }
    })
    .filter((stream): stream is StreamMonitorStream => stream !== null)
}

export const percentual = (parte: number, total: number): number => {
  if (total === 0) {
    return 0
  }

  return Math.round((parte / total) * 1000) / 10
}

export const formatarDataHora = (iso: string | null): string => {
  if (!iso) {
    return '—'
  }

  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export const formatarPayload = (
  payload: StreamMessage['payload'],
): string =>
  Object.entries(payload)
    .map(([chave, valor]) => `${chave}: ${valor}`)
    .join(', ')
