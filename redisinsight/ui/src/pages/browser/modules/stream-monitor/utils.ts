import {
  StreamConsumer,
  StreamConsumerGroup,
  StreamConsumerRow,
  StreamMessage,
  StreamMessagePayload,
  StreamMessageStatus,
  StreamMonitorApiData,
  StreamMonitorApiResponse,
  StreamMonitorDetalhe,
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

/**
 * Adapta a resposta de `POST streams/monitor/get` para a visão macro.
 *
 * As linhas da API já vêm ordenadas pelo backend e com as contagens
 * prontas, então o mapeamento não recalcula nada: cada linha vira uma
 * `StreamConsumerRow` com as contagens da API. As mensagens não vêm no
 * agregado (o endpoint devolve contagens, não payloads), então
 * `consumidor.mensagens` e `grupo.naoAtribuidas` ficam vazios — o detalhe
 * (fila do grupo e mensagens recentes) é buscado sob demanda nos endpoints
 * existentes. Os totais da resposta já são por grupo distinto e nunca
 * somam as linhas; o `total` é a soma dos três.
 *
 * O backend devolve `sobrecarregado` só como nome. O nome pode se repetir
 * em grupos diferentes, então `encontrarLinhaSobrecarregada` resolve o
 * marcado como a primeira linha com esse nome na lista já ordenada — o
 * vencedor do backend é o primeiro nessa ordem.
 */
export const mapMonitorResponseToData = (
  resposta: StreamMonitorApiResponse,
): StreamMonitorApiData => {
  const linhas: StreamConsumerRow[] = resposta.consumidores.map((linha) => ({
    consumidor: {
      nome: linha.nome,
      ativo: linha.ativo,
      ultimaAtividade: linha.ultimaAtividade,
      mensagens: [],
    },
    grupo: {
      nome: linha.grupo,
      naoAtribuidas: [],
      consumidores: [],
    },
    stream: linha.stream,
    contagens: {
      pendentes: linha.pendentes,
      emProcessamento: linha.emProcessamento,
      processadas: linha.processadas,
      total: linha.pendentes + linha.emProcessamento + linha.processadas,
    },
  }))

  const totais = resposta.totais
  const totalStreams = new Set(linhas.map((linha) => linha.stream)).size

  return {
    linhas,
    totais: {
      pendentes: totais.pendentes,
      emProcessamento: totais.emProcessamento,
      processadas: totais.processadas,
      total: totais.pendentes + totais.emProcessamento + totais.processadas,
    },
    totalStreams,
    totalConsumidores: linhas.length,
    sobrecarregado: resposta.sobrecarregado,
  }
}

/**
 * Resolve o consumidor sobrecarregado da API para a linha da lista: a
 * primeira linha com o nome marcado, na lista já ordenada pelo backend.
 * Sem nome marcado, ou sem linha com esse nome, devolve `null`.
 */
export const encontrarLinhaSobrecarregada = (
  linhas: StreamConsumerRow[],
  sobrecarregado: string | null,
): StreamConsumerRow | null => {
  if (!sobrecarregado) {
    return null
  }

  return linhas.find((linha) => linha.consumidor.nome === sobrecarregado) ?? null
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

/**
 * Chave do detalhe de um consumidor no estado do slice: identifica a
 * linha (stream + grupo + consumidor) sem ambiguidade, porque o nome do
 * consumidor pode se repetir em grupos diferentes.
 */
export const chaveDetalheMonitor = (
  stream: string,
  grupo: string,
  consumidor: string,
): string => JSON.stringify([stream, grupo, consumidor])

/**
 * Criação de uma entrada a partir do próprio ID de stream
 * (`<milissegundos>-<sequência>`): o timestamp é a primeira parte do
 * ID. Devolve ISO 8601 ou null quando o ID não segue esse formato —
 * nunca inventa uma data.
 */
export const extrairCriadoEmDoId = (id: string): string | null => {
  const milissegundos = parseInt(id.split('-')[0], 10)

  if (!Number.isFinite(milissegundos) || milissegundos <= 0) {
    return null
  }

  return new Date(milissegundos).toISOString()
}

/**
 * Duração legível para o tempo ocioso da PEL (ms desde a última
 * entrega): `850 ms`, `22,4 s`, `3,5 min`, `2,0 h`.
 */
export const formatarDuracaoMs = (ms: number): string => {
  if (ms < 1000) {
    return `${ms} ms`
  }

  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1).replace('.', ',')} s`
  }

  if (ms < 3_600_000) {
    return `${(ms / 60_000).toFixed(1).replace('.', ',')} min`
  }

  return `${(ms / 3_600_000).toFixed(1).replace('.', ',')} h`
}

/** Quantas entradas recentes e quantas pendentes o detalhe busca. */
export const DETALHE_RECENTES_PADRAO = 20
export const DETALHE_PENDENTES_PADRAO = 100

/**
 * Monta o detalhe real de um consumidor a partir do que os dois
 * endpoints existentes devolvem, já decodificado (o slice converte os
 * buffers da API para texto antes de chamar esta função):
 *
 * - `pendentes`: a PEL do consumidor (`pending-messages/get`) — ID,
 *   consumidor, ocioso (ms) e entregas; a criação vem do ID.
 * - `recentes`: as entradas recentes da stream (`entries/get`) — ID e
 *   payload; uma entrada recente está `emProcessamento` quando o ID
 *   dela está na PEL deste consumidor. As demais não ganham selo de
 *   status: só com estes dois endpoints não dá para afirmar se já foram
 *   confirmadas com XACK ou se ainda não foram entregues.
 */
export const montarDetalheMonitor = (
  pendentes: Array<{
    id: string
    consumidor: string
    ociosoMs: number
    entregas: number
  }>,
  recentes: Array<{ id: string; payload: StreamMessagePayload }>,
): StreamMonitorDetalhe => {
  const idsEmProcessamento = new Set(pendentes.map((entrada) => entrada.id))

  return {
    pendentes: pendentes.map((entrada) => ({
      ...entrada,
      criadoEm: extrairCriadoEmDoId(entrada.id),
    })),
    recentes: recentes.map((entrada) => ({
      ...entrada,
      criadoEm: extrairCriadoEmDoId(entrada.id),
      emProcessamento: idsEmProcessamento.has(entrada.id),
    })),
  }
}
