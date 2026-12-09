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

/**
 * Contrato da API real (`POST streams/monitor/get`, ver o endpoint
 * `ApiEndpoints.STREAMS_MONITOR_GET`).
 *
 * A resposta devolve contagens, não payloads: uma linha por consumidor, já
 * ordenada, o nome do único consumidor sobrecarregado (ou null) e os totais
 * por grupo distinto. Os tipos espelham os DTOs do backend
 * (`GetStreamMonitorResponse`, `StreamMonitorConsumerRowDto`,
 * `StreamMonitorTotalsDto` em `redisinsight/api/src/modules/browser/stream`).
 * Quando o apiClient for regenerado a partir do Swagger
 * (`npm run generate:api-client`), prefira os tipos gerados.
 *
 * As duas contagens enganosas valem também aqui:
 * - `pendentes` é a fila do grupo e se repete em todas as linhas do grupo:
 *   nunca somar as linhas.
 * - `processadas` é derivada por grupo (total visível ao grupo − PEL −
 *   nunca entregues), porque o Redis não guarda histórico de ACKs; o valor
 *   do grupo se repete em todas as linhas do grupo.
 */
export interface StreamMonitorApiRow {
  nome: string
  stream: string
  grupo: string
  ativo: boolean
  ultimaAtividade: string | null
  pendentes: number
  emProcessamento: number
  processadas: number
}

export interface StreamMonitorApiResponse {
  consumidores: StreamMonitorApiRow[]
  sobrecarregado: string | null
  totais: {
    pendentes: number
    emProcessamento: number
    processadas: number
  }
}

export interface StreamMonitorApiRequest {
  keys?: string[]
  maxEntries?: number
}

/**
 * A resposta da API já adaptada para a visão macro: as linhas no formato
 * que o componente `StreamMonitor` exibe, os totais globais (com `total`)
 * e o nome do consumidor sobrecarregado (ou null).
 *
 * As linhas da API não carregam mensagens: `consumidor.mensagens` e
 * `grupo.naoAtribuidas` ficam vazios até que o detalhe seja buscado sob
 * demanda nos endpoints existentes (`pending-messages/get` e `entries/get`).
 * As contagens da linha já vêm prontas da API e não são recalculadas a
 * partir das mensagens.
 */
export interface StreamMonitorApiData {
  linhas: StreamConsumerRow[]
  totais: StreamStatusCounts
  totalStreams: number
  totalConsumidores: number
  sobrecarregado: string | null
}

/**
 * Uma entrada da PEL de um consumidor (`POST
 * streams/consumer-groups/consumers/pending-messages/get`): o que a API
 * devolve de verdade — ID, consumidor, tempo ocioso (ms desde a última
 * entrega) e quantas vezes foi entregue. O endpoint não devolve payload:
 * o payload vem de `entries/get` (ver `StreamMonitorDetalheRecente`).
 *
 * `criadoEm` é derivado do próprio ID (`<milissegundos>-<sequência>`,
 * o formato de ID de stream do Redis) e pode ser null quando o ID não
 * segue esse formato. `entregueEm`/`processadoEm` não existem aqui: a
 * última entrega é `agora − ociosoMs`, então a tela mostra o tempo
 * ocioso em vez de inventar um horário absoluto.
 */
export interface StreamMonitorDetalhePendente {
  id: string
  consumidor: string
  ociosoMs: number
  entregas: number
  criadoEm: string | null
}

/**
 * Uma entrada recente da stream (`POST streams/entries/get`): ID,
 * payload (campos da entrada) e criação derivada do ID. `emProcessamento`
 * é verdadeiro quando o ID está na PEL deste consumidor (ou seja, foi
 * entregue a ele e aguarda ACK); para as demais entradas recentes não dá
 * para afirmar, só com estes dois endpoints, se já foram confirmadas com
 * XACK ou se ainda não foram entregues — por isso elas não ganham selo
 * de status. Nada aqui é inventado: só aparece o que a API devolveu.
 */
export interface StreamMonitorDetalheRecente {
  id: string
  payload: StreamMessagePayload
  criadoEm: string | null
  emProcessamento: boolean
}

/**
 * Detalhe real de um consumidor, buscado sob demanda ao expandir a
 * linha com dados reais: a PEL do consumidor (`pendentes`) e as entradas
 * recentes da stream (`recentes`).
 *
 * Atenção: a fila de pendentes do grupo (mensagens nunca entregues a
 * nenhum consumidor) NÃO tem listagem por mensagem nestes endpoints — o
 * Redis só expõe a contagem dela (`XPENDING`/`XINFO GROUPS`, já refletida
 * em `contagens.pendentes` da linha). O detalhe mostra a contagem, não
 * uma lista inventada dessa fila.
 */
export interface StreamMonitorDetalhe {
  pendentes: StreamMonitorDetalhePendente[]
  recentes: StreamMonitorDetalheRecente[]
}

/**
 * Estado do detalhe de um consumidor no slice: um por linha, indexado
 * pela chave de `chaveDetalheMonitor(stream, grupo, consumidor)`.
 */
export interface StreamMonitorDetalheEstado {
  carregando: boolean
  erro: string
  dados: StreamMonitorDetalhe | null
}
