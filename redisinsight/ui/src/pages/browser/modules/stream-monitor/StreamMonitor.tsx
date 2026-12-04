import React, { useMemo, useState } from 'react'
import { STREAM_MONITOR_MOCK_DATA } from './mock-data'
import { StreamConsumer, StreamConsumerGroup, StreamMessage, StreamMonitorData, StreamMonitorStream, StreamStatusCounts } from './types'
import {
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  contarConsumidor,
  contarGrupo,
  contarStream,
  filtrarStreams,
  formatarDataHora,
  formatarPayload,
  percentual,
} from './utils'
import styles from './styles.module.scss'

export interface StreamMonitorProps {
  data?: StreamMonitorData
}

const Contagens = ({ contagens }: { contagens: StreamStatusCounts }) => (
  <span className={styles.counts}>
    <span>
      {contagens.pendentes} pendentes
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

const ConsumidorSecao = ({ consumidor }: { consumidor: StreamConsumer }) => {
  const [expandido, setExpandido] = useState<boolean>(false)
  const contagens = contarConsumidor(consumidor)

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
        {!consumidor.ativo && (
          <span className={`${styles.badge} ${styles.badgeInactive}`}>
            inativo
          </span>
        )}
        <Contagens contagens={contagens} />
      </button>
      {expandido && (
        <ul className={styles.messageList}>
          {consumidor.mensagens.map((mensagem) => (
            <MensagemItem key={mensagem.id} mensagem={mensagem} />
          ))}
        </ul>
      )}
    </div>
  )
}

const GrupoSecao = ({ grupo }: { grupo: StreamConsumerGroup }) => {
  const [expandido, setExpandido] = useState<boolean>(true)
  const contagens = contarGrupo(grupo)

  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.sectionHeader}
        onClick={() => setExpandido(!expandido)}
        aria-expanded={expandido}
        data-testid={`grupo-${grupo.nome}`}
      >
        <span>{expandido ? '▾' : '▸'}</span>
        <span className={styles.sectionName}>Grupo: {grupo.nome}</span>
        <Contagens contagens={contagens} />
      </button>
      {expandido && (
        <>
          <div className={styles.pendingQueue}>
            <h4 className={styles.pendingQueueTitle}>
              Fila de pendentes (não atribuídas): {grupo.naoAtribuidas.length}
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
          {grupo.consumidores.map((consumidor) => (
            <ConsumidorSecao key={consumidor.nome} consumidor={consumidor} />
          ))}
        </>
      )}
    </div>
  )
}

const StreamSecao = ({ stream }: { stream: StreamMonitorStream }) => {
  const [expandido, setExpandido] = useState<boolean>(true)
  const contagens = contarStream(stream)

  return (
    <section className={styles.stream} data-testid={`stream-${stream.nome}`}>
      <button
        type="button"
        className={styles.sectionHeader}
        onClick={() => setExpandido(!expandido)}
        aria-expanded={expandido}
      >
        <span>{expandido ? '▾' : '▸'}</span>
        <span className={styles.sectionName}>Stream: {stream.nome}</span>
        <Contagens contagens={contagens} />
      </button>
      {expandido && (
        <>
          <div style={{ padding: '0 16px' }}>
            <BarraProporcional contagens={contagens} />
          </div>
          {stream.grupos.map((grupo) => (
            <GrupoSecao key={grupo.nome} grupo={grupo} />
          ))}
        </>
      )}
    </section>
  )
}

const StreamMonitor = ({ data = STREAM_MONITOR_MOCK_DATA }: StreamMonitorProps) => {
  const [busca, setBusca] = useState<string>('')

  const streamsFiltradas = useMemo(
    () => filtrarStreams(data.streams, busca),
    [busca, data.streams],
  )

  return (
    <div className={styles.container} data-testid="stream-monitor">
      <header className={styles.header}>
        <h2 className={styles.title}>Monitor de Streams</h2>
        <p className={styles.subtitle}>
          Mensagens de Stream agrupadas por consumidor, com pendentes, em
          processamento e processadas. Pendente: na stream, ainda não entregue
          a nenhum consumidor. Em processamento: entregue a um consumidor,
          aguardando ACK (PEL / XPENDING). Processada: confirmada com XACK.
        </p>
      </header>

      <label htmlFor="stream-monitor-busca">
        Buscar por stream, grupo ou consumidor
      </label>
      <input
        id="stream-monitor-busca"
        data-testid="stream-monitor-busca"
        className={styles.search}
        type="search"
        value={busca}
        onChange={(event) => setBusca(event.target.value)}
        placeholder="Ex.: pedidos:criados, worker-pedidos-1…"
      />

      <div className={styles.totals} data-testid="stream-monitor-totais">
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Pendentes</span>
          <span className={styles.totalValue}>{data.totais.pendentes}</span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Em processamento</span>
          <span className={styles.totalValue}>
            {data.totais.emProcessamento}
          </span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Processadas</span>
          <span className={styles.totalValue}>{data.totais.processadas}</span>
        </div>
        <div className={styles.totalCard}>
          <span className={styles.totalLabel}>Total de mensagens</span>
          <span className={styles.totalValue}>{data.totais.total}</span>
        </div>
      </div>

      <BarraProporcional contagens={data.totais} />

      {streamsFiltradas.length === 0 ? (
        <p className={styles.empty}>
          Nenhuma stream encontrada para “{busca}”.
        </p>
      ) : (
        streamsFiltradas.map((stream) => (
          <StreamSecao key={stream.nome} stream={stream} />
        ))
      )}
    </div>
  )
}

export { StreamMonitor }
export default React.memo(StreamMonitor)
