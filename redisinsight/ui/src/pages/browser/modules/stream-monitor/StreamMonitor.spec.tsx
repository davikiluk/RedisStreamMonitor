import React from 'react'
import { fireEvent, render } from 'uiSrc/utils/test-utils'
import { StreamMonitor } from './StreamMonitor'
import { chaveDetalheMonitor, mapMonitorResponseToData } from './utils'
import {
  StreamMonitorApiResponse,
  StreamMonitorDetalheEstado,
} from './types'

// Resposta da API real para o cenário do guia, já ordenada pelo backend.
const respostaApi: StreamMonitorApiResponse = {
  consumidores: [
    {
      nome: 'worker-pedidos-1',
      stream: 'pedidos:criados',
      grupo: 'processamento-pedidos',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:01:00Z',
      pendentes: 3,
      emProcessamento: 2,
      processadas: 7,
    },
    {
      nome: 'worker-pedidos-2',
      stream: 'pedidos:criados',
      grupo: 'processamento-pedidos',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:00:00Z',
      pendentes: 3,
      emProcessamento: 1,
      processadas: 7,
    },
    {
      nome: 'mailer-1',
      stream: 'notificacoes:email',
      grupo: 'envio-email',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:01:00Z',
      pendentes: 3,
      emProcessamento: 1,
      processadas: 4,
    },
    {
      nome: 'worker-pedidos-3',
      stream: 'pedidos:criados',
      grupo: 'processamento-pedidos',
      ativo: false,
      ultimaAtividade: '2026-12-03T16:00:00Z',
      pendentes: 3,
      emProcessamento: 0,
      processadas: 7,
    },
    {
      nome: 'mailer-2',
      stream: 'notificacoes:email',
      grupo: 'envio-email',
      ativo: false,
      ultimaAtividade: '2026-12-03T15:00:00Z',
      pendentes: 3,
      emProcessamento: 0,
      processadas: 4,
    },
    {
      nome: 'worker-pag-1',
      stream: 'pagamentos:confirmados',
      grupo: 'baixa-pagamentos',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:01:00Z',
      pendentes: 2,
      emProcessamento: 2,
      processadas: 6,
    },
    {
      nome: 'worker-pag-2',
      stream: 'pagamentos:confirmados',
      grupo: 'baixa-pagamentos',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:00:00Z',
      pendentes: 2,
      emProcessamento: 0,
      processadas: 6,
    },
    {
      nome: 'auditor-1',
      stream: 'pedidos:criados',
      grupo: 'auditoria',
      ativo: true,
      ultimaAtividade: '2026-12-03T18:01:00Z',
      pendentes: 1,
      emProcessamento: 0,
      processadas: 12,
    },
  ],
  sobrecarregado: 'worker-pedidos-1',
  totais: { pendentes: 9, emProcessamento: 6, processadas: 29 },
}

describe('StreamMonitor', () => {
  it('should render', () => {
    expect(render(<StreamMonitor />)).toBeTruthy()
  })

  it('should render totals 9 pendentes, 6 em processamento, 19 processadas e 34 no total', () => {
    const { getByTestId } = render(<StreamMonitor />)
    const totais = getByTestId('stream-monitor-totais')

    expect(totais.textContent).toContain('9')
    expect(totais.textContent).toContain('6')
    expect(totais.textContent).toContain('19')
    expect(totais.textContent).toContain('34')
  })

  it('should list consumers ordered by pending messages descending', () => {
    const { getAllByTestId } = render(<StreamMonitor />)
    const botoes = getAllByTestId(/consumidor-/)

    expect(botoes.map((botao) => botao.getAttribute('data-testid'))).toEqual([
      'consumidor-worker-pedidos-1',
      'consumidor-mailer-1',
      'consumidor-worker-pedidos-2',
      'consumidor-mailer-2',
      'consumidor-worker-pedidos-3',
      'consumidor-worker-pag-1',
      'consumidor-worker-pag-2',
      'consumidor-auditor-1',
    ])
  })

  it('should flag worker-pedidos-1 as the overloaded consumer', () => {
    const { getByTestId, getByText } = render(<StreamMonitor />)

    expect(getByText('Carga alta')).toBeInTheDocument()
    expect(getByTestId('stream-monitor-alerta-carga').textContent).toContain(
      'worker-pedidos-1',
    )
  })

  it('should filter consumers by consumer name', () => {
    const { getByTestId, queryByTestId } = render(<StreamMonitor />)

    fireEvent.change(getByTestId('stream-monitor-busca'), {
      target: { value: 'mailer' },
    })

    expect(queryByTestId('consumidor-mailer-1')).toBeInTheDocument()
    expect(queryByTestId('consumidor-mailer-2')).toBeInTheDocument()
    expect(queryByTestId('consumidor-worker-pedidos-1')).not.toBeInTheDocument()
  })

  it('should expand a consumer and show its messages and the group pending queue', () => {
    const { getByTestId, queryByTestId } = render(<StreamMonitor />)

    fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

    expect(queryByTestId('mensagem-1764719880000-0')).toBeInTheDocument()
    expect(queryByTestId('mensagem-1764719940000-0')).toBeInTheDocument()
    // Fila de pendentes do grupo processamento-pedidos.
    expect(queryByTestId('mensagem-1764720120000-0')).toBeInTheDocument()
  })

  it('should explain that pending messages are the group queue', () => {
    const { getByText } = render(<StreamMonitor />)

    expect(
      getByText(/fila do grupo do consumidor/, { exact: false }),
    ).toBeInTheDocument()
  })

  describe('dados reais da API (POST streams/monitor/get)', () => {
    const apiData = mapMonitorResponseToData(respostaApi)

    it('should render the API rows in the backend order with the API totals', () => {
      const { getAllByTestId, getByTestId } = render(
        <StreamMonitor apiData={apiData} />,
      )
      const botoes = getAllByTestId(/consumidor-/)
      const totais = getByTestId('stream-monitor-totais')

      expect(botoes.map((botao) => botao.getAttribute('data-testid'))).toEqual([
        'consumidor-worker-pedidos-1',
        'consumidor-worker-pedidos-2',
        'consumidor-mailer-1',
        'consumidor-worker-pedidos-3',
        'consumidor-mailer-2',
        'consumidor-worker-pag-1',
        'consumidor-worker-pag-2',
        'consumidor-auditor-1',
      ])
      // Totais da API (por grupo distinto): 9 pendentes, 6 em
      // processamento, 29 processadas e 44 no total. A diferença para o
      // mock (19 processadas) é o contador lógico de `auditoria`.
      expect(totais.textContent).toContain('9')
      expect(totais.textContent).toContain('6')
      expect(totais.textContent).toContain('29')
      expect(totais.textContent).toContain('44')
    })

    it('should flag worker-pedidos-1 as the overloaded consumer from the API', () => {
      const { getByTestId, getByText } = render(
        <StreamMonitor apiData={apiData} />,
      )

      expect(getByText('Carga alta')).toBeInTheDocument()
      expect(getByTestId('stream-monitor-alerta-carga').textContent).toContain(
        'worker-pedidos-1',
      )
    })

    it('should show the on-demand detail note when no detail loader is provided', () => {
      const { getByTestId, queryByTestId } = render(
        <StreamMonitor apiData={apiData} />,
      )

      fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

      expect(
        getByTestId('stream-monitor-detalhe-sob-demanda'),
      ).toBeInTheDocument()
      expect(queryByTestId('mensagem-1764719880000-0')).not.toBeInTheDocument()
    })

    describe('detalhe real sob demanda (pending-messages/get e entries/get)', () => {
      const chaveWorker1 = chaveDetalheMonitor(
        'pedidos:criados',
        'processamento-pedidos',
        'worker-pedidos-1',
      )
      // PEL de worker-pedidos-1 (1 entrada) e as 2 entradas recentes da
      // stream pedidos:criados, uma delas na PEL.
      const detalheWorker1: StreamMonitorDetalheEstado = {
        carregando: false,
        erro: '',
        dados: {
          pendentes: [
            {
              id: '1764719880000-0',
              consumidor: 'worker-pedidos-1',
              ociosoMs: 22442,
              entregas: 2,
              criadoEm: '2025-12-02T23:58:00.000Z',
            },
          ],
          recentes: [
            {
              id: '1764719880000-0',
              payload: { pedido: '123' },
              criadoEm: '2025-12-02T23:58:00.000Z',
              emProcessamento: true,
            },
            {
              id: '1764720120000-0',
              payload: { pedido: '125' },
              criadoEm: '2025-12-03T00:02:00.000Z',
              emProcessamento: false,
            },
          ],
        },
      }

      it('should request the detail once when expanding a row without a loaded detail', () => {
        const onCarregarDetalhe = jest.fn()
        const { getByTestId } = render(
          <StreamMonitor
            apiData={apiData}
            detalhes={{}}
            onCarregarDetalhe={onCarregarDetalhe}
          />,
        )

        fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

        expect(onCarregarDetalhe).toHaveBeenCalledTimes(1)
        expect(onCarregarDetalhe).toHaveBeenCalledWith(
          expect.objectContaining({
            stream: 'pedidos:criados',
            contagens: expect.objectContaining({ emProcessamento: 2 }),
          }),
        )
        expect(
          getByTestId('stream-monitor-detalhe-carregando'),
        ).toBeInTheDocument()
      })

      it('should render the real PEL entry and the recent stream entries', () => {
        const onCarregarDetalhe = jest.fn()
        const { getByTestId, getByText } = render(
          <StreamMonitor
            apiData={apiData}
            detalhes={{ [chaveWorker1]: detalheWorker1 }}
            onCarregarDetalhe={onCarregarDetalhe}
          />,
        )

        fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

        // O detalhe já estava carregado: não busca de novo.
        expect(onCarregarDetalhe).not.toHaveBeenCalled()
        // A fila do grupo aparece só como contagem (3), sem lista
        // inventada — os endpoints não a devolvem por mensagem.
        expect(
          getByText(/Fila de pendentes do grupo processamento-pedidos:/),
        ).toBeInTheDocument()
        // PEL de worker-pedidos-1: ID, ocioso e entregas reais.
        const pendente = getByTestId('detalhe-pendente-1764719880000-0')
        expect(pendente.textContent).toContain('Ociosa há 22,4 s')
        expect(pendente.textContent).toContain('Entregas: 2')
        // Recentes: payload real e selo só na entrada que está na PEL.
        const recenteNaPel = getByTestId('detalhe-recente-1764719880000-0')
        expect(recenteNaPel.textContent).toContain('pedido: 123')
        expect(recenteNaPel.textContent).toContain('Em processamento')
        const recenteForaDaPel = getByTestId(
          'detalhe-recente-1764720120000-0',
        )
        expect(recenteForaDaPel.textContent).toContain('pedido: 125')
        expect(recenteForaDaPel.textContent).not.toContain(
          'Em processamento',
        )
      })

      it('should render the loading state while the detail is being fetched', () => {
        const { getByTestId } = render(
          <StreamMonitor
            apiData={apiData}
            detalhes={{
              [chaveWorker1]: {
                carregando: true,
                erro: '',
                dados: null,
              },
            }}
            onCarregarDetalhe={jest.fn()}
          />,
        )

        fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

        expect(
          getByTestId('stream-monitor-detalhe-carregando'),
        ).toBeInTheDocument()
      })

      it('should render the error state with a retry button', () => {
        const onCarregarDetalhe = jest.fn()
        const { getByTestId } = render(
          <StreamMonitor
            apiData={apiData}
            detalhes={{
              [chaveWorker1]: {
                carregando: false,
                erro: 'oO',
                dados: null,
              },
            }}
            onCarregarDetalhe={onCarregarDetalhe}
          />,
        )

        fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

        expect(getByTestId('stream-monitor-detalhe-erro')).toBeInTheDocument()
        fireEvent.click(
          getByTestId('stream-monitor-detalhe-tentar-novamente'),
        )

        expect(onCarregarDetalhe).toHaveBeenCalledTimes(1)
      })

      it('should render the empty states when the detail has no entries', () => {
        const { getByTestId, getByText } = render(
          <StreamMonitor
            apiData={apiData}
            detalhes={{
              [chaveWorker1]: {
                carregando: false,
                erro: '',
                dados: { pendentes: [], recentes: [] },
              },
            }}
            onCarregarDetalhe={jest.fn()}
          />,
        )

        fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

        expect(
          getByText('Sem mensagens em processamento para este consumidor.'),
        ).toBeInTheDocument()
        expect(
          getByText('Sem mensagens recentes nesta stream.'),
        ).toBeInTheDocument()
      })
    })

    it('should render the empty state when the API returns no consumers', () => {
      const { getByText, queryByTestId } = render(
        <StreamMonitor
          apiData={mapMonitorResponseToData({
            consumidores: [],
            sobrecarregado: null,
            totais: { pendentes: 0, emProcessamento: 0, processadas: 0 },
          })}
        />,
      )

      expect(getByText('Nenhum consumidor encontrado.')).toBeInTheDocument()
      expect(queryByTestId('stream-monitor-alerta-carga')).not.toBeInTheDocument()
    })
  })
})
