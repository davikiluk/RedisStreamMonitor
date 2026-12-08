import React, { useEffect, useMemo, useState } from 'react'
import { STREAM_MONITOR_MOCK_DATA } from './mock-data'
import {
  StreamConsumerRow,
  StreamMessage,
  StreamMonitorApiData,
  StreamMonitorData,
  StreamMonitorDetalheEstado,
  StreamStatusCounts,
} from './types'
import {
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  chaveDetalheMonitor,
  contarGrupo,
  encontrarConsumidorSobrecarregado,
  encontrarLinhaSobrecarregada,
  filtrarConsumidores,
  formatarDataHora,
  formatarDuracaoMs,
  formatarPayload,
  listarConsumidores,
  ordenarConsumidores,
  percentual,
} from './utils'
import styles from './styles.module.scss'

export interface StreamMonitorProps {
  /**
   * Dados de exemplo (mock), usados por padrão. O mock fica como
   * fallback/dados de exemplo e como fixture dos testes.
   */
  data?: StreamMonitorData
  /**
   * Dados reais de `POST streams/monitor/get`, já adaptados por
   * `mapMonitorResponseToData`. Quando informado, tem prioridade sobre
   * `data`: a lista usa as linhas da API (já ordenadas) e os totais da
   * API. O detalhe (PEL do consumidor e mensagens recentes) é buscado
   * sob demanda ao expandir a linha — ver `detalhes` e
   * `onCarregarDetalhe`.
   */
  apiData?: StreamMonitorApiData
  /**
   * Detalhes reais já buscados, um por linha, indexados pela chave de
   * `chaveDetalheMonitor(stream, grupo, consumidor)`. Só usado com
   * `apiData`. Sem entrada para a linha expandida, o componente chama
   * `onCarregarDetalhe` uma vez ao expandir.
   */
  detalhes?: Record<string, StreamMonitorDetalheEstado>
  /**
   * Chamado ao expandir uma linha com dados reais sem detalhe carregado.
   * O responsável (em geral `StreamMonitorView`) busca o detalhe com
   * `fetchStreamMonitorDetails` e devolve o resultado em `detalhes`.
   * Sem ele, o detalhe real mostra a nota de “detalhe sob demanda”.
   */
  onCarregarDetalhe?: (linha: StreamConsumerRow) => void
}

const Contagens = ({
  contagens,
  pendentesDoGrupo = false,
}: {
  contagens: StreamStatusCounts
  pendentesDoGrupo?: boolean
}) => (
  <span className={styles.counts}>
    <span title="Fila de pendentes do grupo: mensagens na stream ainda não entregues a nenhum consumidor.">
      {contagens.pendentes} pendentes
      {pendentesDoGrupo ? ' (fila do grupo)' : ''}
    </span>
    <span>
      {contagens.emProcessamento} em processamento
    </span>
    <span>
      {contagens.processadas} processadas
    </span>
  </span>
)

const BarraProporcional = ({ contagens }: { contagens: StreamStatusCounts }) => (
  <div
    className={styles.bar}
    data-testid="stream-monitor-barra"
    role="img"
    aria-label={`${contagens.pendentes} pendentes, ${contagens.emProcessamento} em processamento, ${contagens.processadas} processadas`}
  >
    <div
      className={styles.barPending}
      style={{ width: `${percentual(contagens.pendentes, contagens.total)}%` }}
      title={`${STATUS_LABELS.pendente}: ${contagens.pendentes}`}
    />
    <div
      className={styles.barProcessing}
      style={{
        width: `${percentual(contagens.emProcessamento, contagens.total)}%`,
      }}
      title={`${STATUS_LABELS['em processamento']}: ${contagens.emProcessamento}`}
    />
    <div
      className={styles.barProcessed}
      style={{ width: `${percentual(contagens.processadas, contagens.total)}%` }}
      title={`${STATUS_LABELS.processada}: ${contagens.processadas}`}
    />
  </div>
)

const MensagemItem = ({ mensagem }: { mensagem: StreamMessage }) => (
  <li className={styles.message} data-testid={`mensagem-${mensagem.id}`}>
    <span className={styles.messageId}>{mensagem.id}</span>
    <span className={styles.messagePayload}>
      {formatarPayload(mensagem.payload)}
    </span>
    <span className={styles.messageMeta}>
      <span
        className={
          mensagem.status === 'pendente'
            ? `${styles.badge} ${styles.badgePending}`
            : mensagem.status === 'em processamento'
              ? `${styles.badge} ${styles.badgeProcessing}`
              : `${styles.badge} ${styles.badgeProcessed}`
        }
        title={STATUS_DESCRIPTIONS[mensagem.status]}
      >
        {STATUS_LABELS[mensagem.status]}
      </span>
      <span>
        Criada: {formatarDataHora(mensagem.criadoEm)}
      </span>
      <span>
        Entregue: {formatarDataHora(mensagem.entregueEm)}
      </span>
      <span>
        Processada: {formatarDataHora(mensagem.processadoEm)}
      </span>
    </span>
  </li>
)

/**
 * Detalhe real de um consumidor (dados da API): a PEL do consumidor e
 * as mensagens recentes da stream, buscadas sob demanda. Mostra só o
 * que os endpoints devolveram — IDs, payloads, tempo ocioso e entregas —
 * com estados de carregando, erro (com nova tentativa) e vazio. A fila
 * de pendentes do grupo (mensagens nunca entregues) não tem listagem por
 * mensagem nestes endpoints: só a contagem dela é exibida, na caixa
 * abaixo, sem inventar uma lista.
 */
const DetalheReal = ({
  linha,
  detalhe,
  onCarregarDetalhe,
}: {
  linha: StreamConsumerRow
  detalhe?: StreamMonitorDetalheEstado
  onCarregarDetalhe?: (linha: StreamConsumerRow) => void
}) => {
  if (!detalhe || detalhe.carregando) {
    return (
      <p
        className={styles.empty}
        data-testid="stream-monitor-detalhe-carregando"
      >
        Carregando detalhes de {linha.consumidor.nome}…
      </p>
    )
  }

  if (detalhe.erro) {
    return (
      <div>
        <p
          className={styles.empty}
          data-testid="stream-monitor-detalhe-erro"
        >
          Não foi possível carregar os detalhes de{' '}
          {linha.consumidor.nome}: {detalhe.erro}
        </p>
        <button
          type="button"
          className={styles.retryButton}
          data-testid="stream-monitor-detalhe-tentar-novamente"
          onClick={() => onCarregarDetalhe?.(linha)}
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  const dados = detalhe.dados ?? { pendentes: [], recentes: [] }

  return (
    <>
      <div className={styles.pendingQueue}>
        <h4 className={styles.pendingQueueTitle}>
          Fila de pendentes do grupo {linha.grupo.nome}:{' '}
          {linha.contagens.pendentes}
        </h4>
        <p className={styles.detailNote}>
          São as mensagens da stream que ainda não foram entregues a nenhum
          consumidor. Os endpoints existentes não devolvem essa fila
          mensagem por mensagem — só a contagem dela, que já está na linha
          acima — então aqui aparece só o total.
        </p>
      </div>

      <div data-testid="stream-monitor-detalhe-pendentes">
        <h4 className={styles.detailsTitle}>
          Em processamento — PEL de {linha.consumidor.nome} (
          {dados.pendentes.length})
        </h4>
        {dados.pendentes.length === 0 ? (
          <p className={styles.empty}>
            Sem mensagens em processamento para este consumidor.
          </p>
        ) : (
          <ul className={styles.messageList}>
            {dados.pendentes.map((entrada) => (
              <li
                key={entrada.id}
                className={styles.message}
                data-testid={`detalhe-pendente-${entrada.id}`}
              >
                <span className={styles.messageId}>{entrada.id}</span>
                <span className={styles.messageMeta}>
                  <span
                    className={`${styles.badge} ${styles.badgeProcessing}`}
                    title={STATUS_DESCRIPTIONS['em processamento']}
                  >
                    {STATUS_LABELS['em processamento']}
                  </span>
                  <span>
                    Criada: {formatarDataHora(entrada.criadoEm)}
                  </span>
                  <span>
                    Ociosa há {formatarDuracaoMs(entrada.ociosoMs)}
                  </span>
                  <span>
                    Entregas: {entrada.entregas}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div data-testid="stream-monitor-detalhe-recentes">
        <h4 className={styles.detailsTitle}>
          Mensagens recentes da stream {linha.stream} (
          {dados.recentes.length})
        </h4>
        {dados.recentes.length === 0 ? (
          <p className={styles.empty}>
            Sem mensagens recentes nesta stream.
          </p>
        ) : (
          <ul className={styles.messageList}>
            {dados.recentes.map((entrada) => (
              <li
                key={entrada.id}
                className={styles.message}
                data-testid={`detalhe-recente-${entrada.id}`}
              >
                <span className={styles.messageId}>{entrada.id}</span>
                <span className={styles.messagePayload}>
                  {formatarPayload(entrada.payload)}
                </span>
                <span className={styles.messageMeta}>
                  {entrada.emProcessamento && (
                    <span
                      className={`${styles.badge} ${styles.badgeProcessing}`}
                      title={STATUS_DESCRIPTIONS['em processamento']}
                    >
                      {STATUS_LABELS['em processamento']}
                    </span>
                  )}
                  <span>
                    Criada: {formatarDataHora(entrada.criadoEm)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.detailNote}>
          Só as entradas marcadas “Em processamento” estão na PEL deste
          consumidor. Para as demais, estes endpoints não dizem se já foram
          confirmadas com XACK ou se ainda não foram entregues.
        </p>
      </div>
    </>
  )
}

const ConsumidorLinha = ({
  linha,
  cargaAlta,
  detalheSobDemanda = false,
  detalhe,
  onCarregarDetalhe,
}: {
  linha: StreamConsumerRow
  cargaAlta: boolean
  /**
   * Verdadeiro quando a linha veio da API real: o agregado devolve
   * contagens, não payloads, então a PEL do consumidor e as mensagens
   * recentes são buscadas sob demanda nos endpoints existentes
   * (`pending-messages/get` e `entries/get`) ao expandir a linha.
   */
  detalheSobDemanda?: boolean
  detalhe?: StreamMonitorDetalheEstado
  onCarregarDetalhe?: (linha: StreamConsumerRow) => void
}) => {
  const [expandido, setExpandido] = useState<boolean>(false)
  const { consumidor, grupo } = linha
  const contagensGrupo = contarGrupo(grupo)

  useEffect(() => {
    if (
      expandido &&
      detalheSobDemanda &&
      !detalhe &&
      onCarregarDetalhe
    ) {
      onCarregarDetalhe(linha)
    }
  }, [expandido, detalheSobDemanda, detalhe, onCarregarDetalhe, linha])

  return (
    <div className={styles.consumer}>
      <button
        type="button"
        className={styles.sectionHeader}
        onClick={() => setExpandido(!expandido)}
        aria-expanded={expandido}
        data-testid={`consumidor-${consumidor.nome}`}
      >
        <span>{expandido ? '▾' : '▸'}</span>
        <span className={styles.sectionName}>{consumidor.nome}</span>
        <span className={styles.rowContext}>
          {linha.stream} · {grupo.nome}
        </span>
        {!consumidor.ativo && (
          <span className={`${styles.badge} ${styles.badgeInactive}`}>
            inativo
          </span>
        )}
        {cargaAlta && (
          <span className={`${styles.badge} ${styles.badgeHighLoad}`}>
            Carga alta
          </span>
        )}
        <Contagens contagens={linha.contagens} pendentesDoGrupo />
      </button>
      <BarraProporcional contagens={linha.contagens} />
      {expandido && (
        <div className={styles.details}>
          <dl className={styles.detailsGrid}>
            <div>
              <dt>Stream</dt>
              <dd>{linha.stream}</dd>
            </div>
            <div>
              <dt>Grupo</dt>
              <dd>{grupo.nome}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{consumidor.ativo ? 'Ativo' : 'Inativo'}</dd>
            </div>
            <div>
              <dt>Última atividade</dt>
              <dd>{formatarDataHora(consumidor.ultimaAtividade)}</dd>
            </div>
          </dl>

          {detalheSobDemanda ? (
            onCarregarDetalhe ? (
              <DetalheReal
                linha={linha}
                detalhe={detalhe}
                onCarregarDetalhe={onCarregarDetalhe}
              />
            ) : (
              <p
                className={styles.empty}
                data-testid="stream-monitor-detalhe-sob-demanda"
              >
                Detalhe sob demanda: a PEL do consumidor e as mensagens
                recentes são buscadas nos endpoints existentes
                (pending-messages/get e entries/get) quando esta tela é
                ligada ao `fetchStreamMonitorDetails`. As contagens acima
                já são os dados reais do Redis.
              </p>
            )
          ) : (
            <>
              <div className={styles.groupTotals}>
                <h4 className={styles.detailsTitle}>
                  Totais do grupo {grupo.nome}
                </h4>
                <Contagens contagens={contagensGrupo} />
              </div>

              <div className={styles.pendingQueue}>
                <h4 className={styles.pendingQueueTitle}>
                  Fila de pendentes do grupo (não atribuídas):{' '}
                  {grupo.naoAtribuidas.length}
                </h4>
                {grupo.naoAtribuidas.length === 0 ? (
                  <span>Sem mensagens aguardando consumidor.</span>
                ) : (
                  <ul className={styles.messageList}>
                    {grupo.naoAtribuidas.map((mensagem) => (
                      <MensagemItem key={mensagem.id} mensagem={mensagem} />
                    ))}
                  </ul>
                )}
              </div>

              <h4 className={styles.detailsTitle}>
                Mensagens recentes de {consumidor.nome} (
                {consumidor.mensagens.length})
              </h4>
              {consumidor.mensagens.length === 0 ? (
                <p className={styles.empty}>Sem mensagens atribuídas.</p>
              ) : (
                <ul className={styles.messageList}>
                  {consumidor.mensagens.map((mensagem) => (
                    <MensagemItem key={mensagem.id} mensagem={mensagem} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

const StreamMonitor = ({
  data = STREAM_MONITOR_MOCK_DATA,
  apiData,
  detalhes,
  onCarregarDetalhe,
}: StreamMonitorProps) => {
  const [busca, setBusca] = useState<string>('')

  const dadosReais = apiData !== undefined

  const linhasOrdenadas = useMemo(
    () =>
      dadosReais
        ? apiData.linhas
        : ordenarConsumidores(listarConsumidores(data.streams)),
    [dadosReais, apiData, data.streams],
  )

  const sobrecarregado = useMemo(
    () =>
      dadosReais
        ? encontrarLinhaSobrecarregada(linhasOrdenadas, apiData.sobrecarregado)
        : encontrarConsumidorSobrecarregado(linhasOrdenadas),
    [dadosReais, apiData, linhasOrdenadas],
  )

  const totais = dadosReais ? apiData.totais : data.totais
  const totalConsumidores = dadosReais
    ? apiData.totalConsumidores
    : data.totalConsumidores
  const totalStreams = dadosReais ? apiData.totalStreams : data.totalStreams

  const linhasFiltradas = useMemo(
    () => filtrarConsumidores(linhasOrdenadas, busca),
    [linhasOrdenadas, busca],
  )

  const ehSobrecarregado = (linha: StreamConsumerRow): boolean =>
    sobrecarregado !== null &&
    sobrecarregado.consumidor.nome === linha.consumidor.nome &&
    sobrecarregado.grupo.nome === linha.grupo.nome &&
    sobrecarregado.stream === linha.stream

  return (
    <div className={styles.container} data-testid="stream-monitor">
      <header className={styles.header}>
        <h2 className={styles.title}>Monitor de Streams</h2>
        <p className={styles.subtitle}>
          Visão macro por consumidor: pendentes (fila do grupo), em
          processamento e processadas de cada consumidor, ordenados pelos
          pendentes em ordem decrescente, para identificar quem está
          sobrecarregado. Clique num consumidor para ver os detalhes.
          Pendente: na stream, ainda não entregue a nenhum consumidor. Em
          processamento: entregue a um consumidor, aguardando ACK (PEL /
          XPENDING). Processada: confirmada com XACK.
        </p>
      </header>

      {sobrecarregado && (
        <div
          className={styles.alert}
          data-testid="stream-monitor-alerta-carga"
          role="alert"
        >
          Atenção: {sobrecarregado.consumidor.nome} está com a maior carga —{' '}
          {sobrecarregado.contagens.emProcessamento} mensagens em
          processamento
          {sobrecarregado.contagens.pendentes > 0 &&
            ` e ${sobrecarregado.contagens.pendentes} pendentes na fila do grupo ${sobrecarregado.grupo.nome}`}
          .
        </div>
      )}

      <label htmlFor="stream-monitor-busca">
        Buscar por consumidor, stream ou grupo
      </label>
      <input
        id="stream-monitor-busca"
        data-testid="stream-monitor-busca"
        className={styles.search}
        type="search"
        value={busca}
        onChange={(event) => setBusca(event.target.value)}
        placeholder="Ex.: worker-pedidos-1, pedidos:criados…"
      />

      <div className={styles.totals} data-testid="stream-monitor-totais">
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Pendentes</span>
          <span className={styles.totalValue}>{totais.pendentes}</span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Em processamento</span>
          <span className={styles.totalValue}>
            {totais.emProcessamento}
          </span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Processadas</span>
          <span className={styles.totalValue}>{totais.processadas}</span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Total de mensagens</span>
          <span className={styles.totalValue}>{totais.total}</span>
        </div>
      </div>

      <BarraProporcional contagens={totais} />

      <p className={styles.sortNote}>
        Ordenado pelos pendentes em ordem decrescente (desempate por em
        processamento, processadas e nome). {totalConsumidores}{' '}
        consumidores em {totalStreams} streams.
      </p>

      {linhasFiltradas.length === 0 ? (
        <p className={styles.empty}>
          {busca
            ? `Nenhum consumidor encontrado para “${busca}”.`
            : 'Nenhum consumidor encontrado.'}
        </p>
      ) : (
        <div className={styles.consumerList}>
          {linhasFiltradas.map((linha) => (
            <ConsumidorLinha
              key={`${linha.stream}-${linha.grupo.nome}-${linha.consumidor.nome}`}
              linha={linha}
              cargaAlta={ehSobrecarregado(linha)}
              detalheSobDemanda={dadosReais}
              detalhe={
                dadosReais
                  ? detalhes?.[
                      chaveDetalheMonitor(
                        linha.stream,
                        linha.grupo.nome,
                        linha.consumidor.nome,
                      )
                    ]
                  : undefined
              }
              onCarregarDetalhe={dadosReais ? onCarregarDetalhe : undefined}
            />
          ))}
        </div>
      )}

      <footer className={styles.footer}>
        As pendentes de cada linha são a fila do grupo do consumidor — uma
        mensagem pendente ainda não foi entregue a nenhum consumidor, então
        não pertence a um consumidor específico. Por isso, somar as pendentes
        das linhas contaria a mesma fila várias vezes; os totais acima são
        os valores globais ({totais.pendentes} pendentes,{' '}
        {totais.emProcessamento} em processamento,{' '}
        {totais.processadas} processadas, {totais.total}{' '}
        mensagens).
      </footer>
    </div>
  )
}

export { StreamMonitor }
export default React.memo(StreamMonitor)
