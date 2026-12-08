import { apiService } from 'uiSrc/services'
import { store } from 'uiSrc/slices/store'
import streamMonitorReducer, {
  fetchStreamMonitor,
  loadStreamMonitor,
  loadStreamMonitorFailure,
  loadStreamMonitorSuccess,
  setStreamMonitorInitialState,
  streamMonitorSelector,
  initialState,
} from './stream-monitor'
import { StreamMonitorApiResponse } from 'uiSrc/pages/browser/modules/stream-monitor'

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
})
