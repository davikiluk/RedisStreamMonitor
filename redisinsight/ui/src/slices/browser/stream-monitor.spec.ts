import { apiService } from 'uiSrc/services'
import { store } from 'uiSrc/slices/store'
import { stringToBuffer } from 'uiSrc/utils'
import streamMonitorReducer, {
  fetchStreamMonitor,
  fetchStreamMonitorDetails,
  loadMonitorDetails,
  loadMonitorDetailsFailure,
  loadMonitorDetailsSuccess,
  loadStreamMonitor,
  loadStreamMonitorFailure,
  loadStreamMonitorSuccess,
  setStreamMonitorInitialState,
  streamMonitorSelector,
  initialState,
} from './stream-monitor'
import {
  StreamMonitorApiResponse,
  chaveDetalheMonitor,
} from 'uiSrc/pages/browser/modules/stream-monitor'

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
  totais: { pendentes: 7, emProcessamento: 3, processadas: 26 },
}

describe('stream-monitor slice', () => {
  beforeEach(() => {
    store.dispatch(setStreamMonitorInitialState())
    jest.restoreAllMocks()
  })

  it('should return the initial state', () => {
    expect(streamMonitorReducer(undefined, { type: 'unknown' })).toEqual(
      initialState,
    )
  })

  it('loadStreamMonitor should set loading', () => {
    const state = streamMonitorReducer(initialState, loadStreamMonitor())

    expect(state.loading).toBe(true)
    expect(state.error).toBe('')
  })

  it('loadStreamMonitorSuccess should store the mapped data', () => {
    const state = streamMonitorReducer(
      { ...initialState, loading: true },
      loadStreamMonitorSuccess({
        linhas: [],
        totais: { pendentes: 0, emProcessamento: 0, processadas: 0, total: 0 },
        totalStreams: 0,
        totalConsumidores: 0,
        sobrecarregado: null,
      }),
    )

    expect(state.loading).toBe(false)
    expect(state.error).toBe('')
    expect(state.data?.totalConsumidores).toBe(0)
    expect(state.lastRefreshTime).not.toBeNull()
  })

  it('loadStreamMonitorFailure should store the error', () => {
    const state = streamMonitorReducer(
      { ...initialState, loading: true },
      loadStreamMonitorFailure('oO'),
    )

    expect(state.loading).toBe(false)
    expect(state.error).toBe('oO')
  })

  it('fetchStreamMonitor should load the rows from the API and map them', async () => {
    jest
      .spyOn(apiService, 'post')
      .mockResolvedValue({ data: respostaApi, status: 200 } as any)

    await store.dispatch<any>(fetchStreamMonitor())

    const state = streamMonitorSelector(store.getState())
    expect(apiService.post).toHaveBeenCalledWith(
      expect.stringContaining('streams/monitor/get'),
      {},
      expect.anything(),
    )
    expect(state.loading).toBe(false)
    expect(state.error).toBe('')
    expect(state.data?.linhas.map((linha) => linha.consumidor.nome)).toEqual([
      'worker-pedidos-1',
      'worker-pedidos-2',
      'auditor-1',
    ])
    expect(state.data?.sobrecarregado).toBe('worker-pedidos-1')
    expect(state.data?.totais).toEqual({
      pendentes: 7,
      emProcessamento: 3,
      processadas: 26,
      total: 36,
    })
    expect(state.lastRefreshTime).not.toBeNull()
  })

  it('fetchStreamMonitor should send the requested keys', async () => {
    jest
      .spyOn(apiService, 'post')
      .mockResolvedValue({ data: respostaApi, status: 200 } as any)

    await store.dispatch<any>(
      fetchStreamMonitor({ keys: ['pedidos:criados'] }),
    )

    expect(apiService.post).toHaveBeenCalledWith(
      expect.stringContaining('streams/monitor/get'),
      { keys: ['pedidos:criados'] },
      expect.anything(),
    )
  })

  it('fetchStreamMonitor should store the empty state when the API returns no consumers', async () => {
    jest.spyOn(apiService, 'post').mockResolvedValue({
      data: {
        consumidores: [],
        sobrecarregado: null,
        totais: { pendentes: 0, emProcessamento: 0, processadas: 0 },
      },
      status: 200,
    } as any)

    await store.dispatch<any>(fetchStreamMonitor())

    const state = streamMonitorSelector(store.getState())
    expect(state.loading).toBe(false)
    expect(state.error).toBe('')
    expect(state.data?.linhas).toEqual([])
    expect(state.data?.sobrecarregado).toBeNull()
  })

  it('fetchStreamMonitor should store the error when the API fails', async () => {
    jest.spyOn(apiService, 'post').mockRejectedValue(new Error('oO'))

    await store.dispatch<any>(fetchStreamMonitor())

    const state = streamMonitorSelector(store.getState())
    expect(state.loading).toBe(false)
    expect(state.error).not.toBe('')
    expect(state.data).toBeNull()
  })

  describe('detalhe real sob demanda (fetchStreamMonitorDetails)', () => {
    const chaveWorker1 = chaveDetalheMonitor(
      'pedidos:criados',
      'processamento-pedidos',
      'worker-pedidos-1',
    )

    // PEL de worker-pedidos-1 e as 2 entradas recentes da stream
    // pedidos:criados, como os endpoints existentes devolvem (buffers).
    const mockPostDetalhe = (url: string) => {
      if (url.includes('pending-messages/get')) {
        return Promise.resolve({
          data: [
            {
              id: '1764719880000-0',
              consumerName: stringToBuffer('worker-pedidos-1'),
              idle: 22442,
              delivered: 2,
            },
          ],
          status: 200,
        } as any)
      }

      if (url.includes('streams/entries/get')) {
        return Promise.resolve({
          data: {
            total: 2,
            keyName: stringToBuffer('pedidos:criados'),
            lastGeneratedId: '1764720120000-0',
            firstEntry: { id: '1764719880000-0', fields: [] },
            lastEntry: { id: '1764720120000-0', fields: [] },
            entries: [
              {
                id: '1764720120000-0',
                fields: [
                  {
                    name: stringToBuffer('pedido'),
                    value: stringToBuffer('125'),
                  },
                ],
              },
              {
                id: '1764719880000-0',
                fields: [
                  {
                    name: stringToBuffer('pedido'),
                    value: stringToBuffer('123'),
                  },
                ],
              },
            ],
          },
          status: 200,
        } as any)
      }

      return Promise.reject(new Error(`unexpected url ${url}`))
    }

    it('loadMonitorDetails should set loading for the row key', () => {
      const state = streamMonitorReducer(
        initialState,
        loadMonitorDetails(chaveWorker1),
      )

      expect(state.detalhes[chaveWorker1]).toEqual({
        carregando: true,
        erro: '',
        dados: null,
      })
    })

    it('loadMonitorDetailsSuccess should store the mapped detail', () => {
      const state = streamMonitorReducer(
        {
          ...initialState,
          detalhes: {
            [chaveWorker1]: { carregando: true, erro: '', dados: null },
          },
        },
        loadMonitorDetailsSuccess({
          chave: chaveWorker1,
          dados: { pendentes: [], recentes: [] },
        }),
      )

      expect(state.detalhes[chaveWorker1]).toEqual({
        carregando: false,
        erro: '',
        dados: { pendentes: [], recentes: [] },
      })
    })

    it('loadMonitorDetailsFailure should store the error for the row key', () => {
      const state = streamMonitorReducer(
        {
          ...initialState,
          detalhes: {
            [chaveWorker1]: { carregando: true, erro: '', dados: null },
          },
        },
        loadMonitorDetailsFailure({ chave: chaveWorker1, erro: 'oO' }),
      )

      expect(state.detalhes[chaveWorker1]).toEqual({
        carregando: false,
        erro: 'oO',
        dados: null,
      })
    })

    it('fetchStreamMonitorDetails should load the PEL and the recent entries', async () => {
      jest.spyOn(apiService, 'post').mockImplementation(mockPostDetalhe)

      await store.dispatch<any>(
        fetchStreamMonitorDetails({
          stream: 'pedidos:criados',
          grupo: 'processamento-pedidos',
          consumidor: 'worker-pedidos-1',
        }),
      )

      expect(apiService.post).toHaveBeenCalledWith(
        expect.stringContaining('pending-messages/get'),
        expect.objectContaining({ start: '-', end: '+', count: 100 }),
        expect.anything(),
      )
      expect(apiService.post).toHaveBeenCalledWith(
        expect.stringContaining('streams/entries/get'),
        expect.objectContaining({
          start: '-',
          end: '+',
          count: 20,
          sortOrder: 'DESC',
        }),
        expect.anything(),
      )

      const state = streamMonitorSelector(store.getState())
      const detalhe = state.detalhes[chaveWorker1]
      expect(detalhe.carregando).toBe(false)
      expect(detalhe.erro).toBe('')
      // PEL: ID, consumidor, ocioso e entregas reais.
      expect(detalhe.dados?.pendentes).toEqual([
        {
          id: '1764719880000-0',
          consumidor: 'worker-pedidos-1',
          ociosoMs: 22442,
          entregas: 2,
          criadoEm: '2025-12-02T23:58:00.000Z',
        },
      ])
      // Recentes: payload decodificado; só a entrada da PEL é marcada
      // como em processamento.
      expect(detalhe.dados?.recentes).toEqual([
        {
          id: '1764720120000-0',
          payload: { pedido: '125' },
          criadoEm: '2025-12-03T00:02:00.000Z',
          emProcessamento: false,
        },
        {
          id: '1764719880000-0',
          payload: { pedido: '123' },
          criadoEm: '2025-12-02T23:58:00.000Z',
          emProcessamento: true,
        },
      ])
    })

    it('fetchStreamMonitorDetails should store the error for the row key when the API fails', async () => {
      jest.spyOn(apiService, 'post').mockRejectedValue(new Error('oO'))

      await store.dispatch<any>(
        fetchStreamMonitorDetails({
          stream: 'pedidos:criados',
          grupo: 'processamento-pedidos',
          consumidor: 'worker-pedidos-1',
        }),
      )

      const state = streamMonitorSelector(store.getState())
      expect(state.detalhes[chaveWorker1].carregando).toBe(false)
      expect(state.detalhes[chaveWorker1].erro).not.toBe('')
      expect(state.detalhes[chaveWorker1].dados).toBeNull()
    })
  })
})
