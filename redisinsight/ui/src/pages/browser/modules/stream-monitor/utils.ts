import {
  StreamConsumer,
  StreamConsumerGroup,
  StreamConsumerRow,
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

/**
 * Contagens de uma linha da visão macro: em processamento e processadas
 * são as mensagens do próprio consumidor; pendentes é a fila de pendentes
 * do grupo (`grupo.naoAtribuidas`), porque uma mensagem pendente ainda
 * não foi entregue a nenhum consumidor. O `total` da linha é a soma dos
 * três, usado só para a barra proporcional da linha.
 */
export const contarLinhaConsumidor = (
  consumidor: StreamConsumer,
  grupo: StreamConsumerGroup,
): StreamStatusCounts => {
  const proprias = contarConsumidor(consumidor)
  const pendentesDoGrupo = grupo.naoAtribuidas.length

  return {
    pendentes: pendentesDoGrupo,
    emProcessamento: proprias.emProcessamento,
    processadas: proprias.processadas,
    total: pendentesDoGrupo + proprias.total,
  }
}

/**
 * Achata streams > grupos > consumidores numa lista única de linhas,
 * uma por consumidor, com o contexto da stream e do grupo.
 */
export const listarConsumidores = (
  streams: StreamMonitorStream[],
): StreamConsumerRow[] =>
  streams.flatMap((stream) =>
    stream.grupos.flatMap((grupo) =>
      grupo.consumidores.map((consumidor) => ({
        consumidor,
        grupo,
        stream: stream.nome,
        contagens: contarLinhaConsumidor(consumidor, grupo),
      })),
    ),
  )

/**
 * Regra de ordenação da visão macro: pendentes (fila do grupo) em ordem
 * decrescente, desempate por em processamento, depois por processadas e,
 * por fim, pelo nome do consumidor.
 */
export const compararConsumidores = (
  linhaA: StreamConsumerRow,
  linhaB: StreamConsumerRow,
): number =>
  linhaB.contagens.pendentes - linhaA.contagens.pendentes ||
  linhaB.contagens.emProcessamento - linhaA.contagens.emProcessamento ||
  linhaB.contagens.processadas - linhaA.contagens.processadas ||
  linhaA.consumidor.nome.localeCompare(linhaB.consumidor.nome, 'pt-BR')

export const ordenarConsumidores = (
  linhas: StreamConsumerRow[],
): StreamConsumerRow[] => [...linhas].sort(compararConsumidores)

/**
 * Busca da visão macro por consumidor, stream ou grupo (sem diferenciar
 * maiúsculas e minúsculas). Sem termo, devolve a lista como recebida.
 */
export const filtrarConsumidores = (
  linhas: StreamConsumerRow[],
  termo: string,
): StreamConsumerRow[] => {
  const busca = termo.trim().toLowerCase()

  if (!busca) {
    return linhas
  }

  return linhas.filter(
    (linha) =>
      linha.consumidor.nome.toLowerCase().includes(busca) ||
      linha.stream.toLowerCase().includes(busca) ||
      linha.grupo.nome.toLowerCase().includes(busca),
  )
}

/**
 * Consumidor ativo com a maior carga em processamento — o "sobrecarregado"
 * da visão macro. Em caso de empate, vale a mesma ordem da lista
 * (pendentes, processadas e nome). Sem nenhum consumidor ativo com
 * mensagens em processamento, não há sobrecarga: devolve `null`.
 */
export const encontrarConsumidorSobrecarregado = (
  linhas: StreamConsumerRow[],
): StreamConsumerRow | null => {
  const ativos = linhas.filter((linha) => linha.consumidor.ativo)

  if (ativos.length === 0) {
    return null
  }

  const [maior] = [...ativos].sort(
    (linhaA, linhaB) =>
      linhaB.contagens.emProcessamento - linhaA.contagens.emProcessamento ||
      compararConsumidores(linhaA, linhaB),
  )

  if (maior.contagens.emProcessamento === 0) {
    return null
  }

  return maior
}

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
