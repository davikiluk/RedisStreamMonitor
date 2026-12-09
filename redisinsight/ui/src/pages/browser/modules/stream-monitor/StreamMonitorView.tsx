import React, { useCallback, useEffect } from 'react'
import { useAppDispatch, useAppSelector } from 'uiSrc/slices/hooks'
import { selectedKeyDataSelector } from 'uiSrc/slices/browser/keys'
import { bufferToString } from 'uiSrc/utils'
import {
  fetchStreamMonitor,
  fetchStreamMonitorDetails,
  streamMonitorSelector,
} from 'uiSrc/slices/browser/stream-monitor'
import {
  StreamConsumerRow,
  StreamMonitor,
} from 'uiSrc/pages/browser/modules/stream-monitor'

/**
 * Monitor de Streams dentro do Browser: a aba “Monitor” dos detalhes
 * de uma stream (ver `StreamTabs` e `StreamViewType.Monitor`).
 *
 * Ao abrir a aba, busca o agregado `POST streams/monitor/get` restrito
 * à stream selecionada (`keys: [chave]`) e exibe a visão macro por
 * consumidor com os dados reais. Sem dados reais (API indisponível ou
 * erro), exibe os dados de exemplo do mock com um aviso — o mock fica
 * como fallback e como fixture dos testes, nunca como dado real.
 *
 * O detalhe de cada consumidor é buscado sob demanda ao expandir a
 * linha (`fetchStreamMonitorDetails`, nos endpoints existentes
 * `pending-messages/get` e `entries/get`).
 *
 * Não é exportado pelo barril `modules/stream-monitor/index.ts`: o slice
 * `stream-monitor` já importa esse barril, então exportar a view por ele
 * criaria um ciclo de importação. Importe direto deste arquivo.
 */
const StreamMonitorView = () => {
  const dispatch = useAppDispatch()
  const { name: keyName } = useAppSelector(selectedKeyDataSelector) ?? {
    name: '',
  }
  const keyNameString = bufferToString(keyName)
  const { data, loading, error, detalhes } =
    useAppSelector(streamMonitorSelector)

  useEffect(() => {
    if (!keyNameString) {
      return
    }

    dispatch<any>(fetchStreamMonitor({ keys: [keyNameString] }))
  }, [keyNameString, dispatch])

  const handleCarregarDetalhe = useCallback(
    (linha: StreamConsumerRow) => {
      dispatch<any>(
        fetchStreamMonitorDetails({
          stream: linha.stream,
          grupo: linha.grupo.nome,
          consumidor: linha.consumidor.nome,
        }),
      )
    },
    [dispatch],
  )

  if (loading && !data) {
    return (
      <p data-testid="stream-monitor-view-carregando">
        Carregando Monitor de Streams…
      </p>
    )
  }

  if (data) {
    return (
      <>
        {error && (
          <p data-testid="stream-monitor-view-erro-atualizacao">
            Não foi possível atualizar os dados reais: {error} Exibindo a
            última lista carregada.
          </p>
        )}
        <StreamMonitor
          apiData={data}
          detalhes={detalhes}
          onCarregarDetalhe={handleCarregarDetalhe}
        />
      </>
    )
  }

  return (
    <>
      {error && (
        <p data-testid="stream-monitor-view-erro">
          Não foi possível carregar os dados reais do Monitor de Streams
          para {keyNameString || 'esta stream'}: {error}
        </p>
      )}
      <p data-testid="stream-monitor-view-mock">
        Exibindo dados de exemplo — conecte-se a um banco com streams e
        grupos de consumidores para ver os dados reais.
      </p>
      <StreamMonitor />
    </>
  )
}

export { StreamMonitorView }
export default StreamMonitorView
