import { GetStreamEntriesResponse, PendingEntryDto } from 'apiClient'
import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import axios, { AxiosError } from 'axios'

import { apiService } from 'uiSrc/services'
import { ApiEndpoints, SortOrder } from 'uiSrc/constants'
import {
  getUrl,
  isStatusSuccessful,
  getApiErrorMessage,
  bufferToString,
  stringToBuffer,
} from 'uiSrc/utils'
import { AppDispatch, RootState } from '../store'
import { addErrorNotification } from '../app/notifications'
import {
  DETALHE_PENDENTES_PADRAO,
  DETALHE_RECENTES_PADRAO,
  StreamMonitorApiData,
  StreamMonitorApiRequest,
  StreamMonitorApiResponse,
  StreamMonitorDetalhe,
  StreamMonitorDetalheEstado,
  chaveDetalheMonitor,
  mapMonitorResponseToData,
  montarDetalheMonitor,
} from 'uiSrc/pages/browser/modules/stream-monitor'

export interface StateStreamMonitor {
  loading: boolean
  error: string
  data: StreamMonitorApiData | null
  lastRefreshTime: number | null
  /**
   * Detalhes reais por linha, indexados pela chave de
   * `chaveDetalheMonitor(stream, grupo, consumidor)`. Cada entrada é
   * preenchida sob demanda ao expandir a linha com dados reais.
   */
  detalhes: Record<string, StreamMonitorDetalheEstado>
}

export const initialState: StateStreamMonitor = {
  loading: false,
  error: '',
  data: null,
  lastRefreshTime: null,
  detalhes: {},
}

// A slice for the Stream Monitor macro view
const streamMonitorSlice = createSlice({
  name: 'streamMonitor',
  initialState,
  reducers: {
    setStreamMonitorInitialState: () => initialState,
    // load stream monitor rows
    loadStreamMonitor: (state) => {
      state.loading = true
      state.error = ''
    },
    loadStreamMonitorSuccess: (
      state,
      { payload }: PayloadAction<StreamMonitorApiData>,
    ) => {
      state.data = payload
      state.lastRefreshTime = Date.now()
      state.loading = false
      state.error = ''
    },
    loadStreamMonitorFailure: (state, { payload }: PayloadAction<string>) => {
      state.loading = false
      state.error = payload
    },
    // load on-demand details of one consumer row
    loadMonitorDetails: (
      state,
      { payload: chave }: PayloadAction<string>,
    ) => {
      state.detalhes[chave] = {
        carregando: true,
        erro: '',
        dados: state.detalhes[chave]?.dados ?? null,
      }
    },
    loadMonitorDetailsSuccess: (
      state,
      {
        payload: { chave, dados },
      }: PayloadAction<{ chave: string; dados: StreamMonitorDetalhe }>,
    ) => {
      state.detalhes[chave] = { carregando: false, erro: '', dados }
    },
    loadMonitorDetailsFailure: (
      state,
      {
        payload: { chave, erro },
      }: PayloadAction<{ chave: string; erro: string }>,
    ) => {
      state.detalhes[chave] = {
        carregando: false,
        erro,
        dados: state.detalhes[chave]?.dados ?? null,
      }
    },
  },
})

// Actions generated from the slice
export const {
  setStreamMonitorInitialState,
  loadStreamMonitor,
  loadStreamMonitorSuccess,
  loadStreamMonitorFailure,
  loadMonitorDetails,
  loadMonitorDetailsSuccess,
  loadMonitorDetailsFailure,
} = streamMonitorSlice.actions

// A selector
export const streamMonitorSelector = (state: RootState) =>
  state.browser.streamMonitor

// The reducer
export default streamMonitorSlice.reducer

// Asynchronous thunk action
export function fetchStreamMonitor(
  request: StreamMonitorApiRequest = {},
  onSuccess?: (data: StreamMonitorApiData) => void,
  onFailed?: () => void,
) {
  return async (dispatch: AppDispatch, stateInit: () => RootState) => {
    dispatch(loadStreamMonitor())

    try {
      const state = stateInit()
      const { encoding } = state.app.info
      const { data, status } = await apiService.post<StreamMonitorApiResponse>(
        getUrl(
          state.connections.instances.connectedInstance?.id,
          ApiEndpoints.STREAMS_MONITOR_GET,
        ),
        request,
        { params: { encoding } },
      )

      if (isStatusSuccessful(status)) {
        const mappedData = mapMonitorResponseToData(data)
        dispatch(loadStreamMonitorSuccess(mappedData))
        onSuccess?.(mappedData)
      }
    } catch (_err) {
      if (!axios.isCancel(_err)) {
        const error = _err as AxiosError
        const errorMessage = getApiErrorMessage(error)
        dispatch(addErrorNotification(error))
        dispatch(loadStreamMonitorFailure(errorMessage))
        onFailed?.()
      }
    }
  }
}

export interface FetchStreamMonitorDetailsRequest {
  stream: string
  grupo: string
  consumidor: string
  /** Quantas entradas recentes da stream buscar (padrão 20). */
  count?: number
  /** Quantas entradas da PEL do consumidor buscar (padrão 100). */
  pendingCount?: number
}

// Asynchronous thunk action
//
// Busca sob demanda o detalhe real de um consumidor, nos dois endpoints
// existentes do módulo de streams — sem tocar no slice de stream, para
// não interferir na aba de dados/grupos da mesma chave:
//
// - `POST streams/consumer-groups/consumers/pending-messages/get`: a PEL
//   do consumidor (ID, consumidor, idle em ms e entregas — sem payload).
// - `POST streams/entries/get` (DESC): as entradas recentes da stream
//   (ID e campos do payload).
//
// A fila de pendentes do grupo (nunca entregues) não tem listagem por
// mensagem nestes endpoints: só a contagem dela existe, e ela já está
// na linha do agregado (`contagens.pendentes`). Por isso o detalhe não
// inventa essa lista — ver `StreamMonitorDetalhe` em `types.ts`.
export function fetchStreamMonitorDetails(
  request: FetchStreamMonitorDetailsRequest,
  onSuccess?: (data: StreamMonitorDetalhe) => void,
  onFailed?: () => void,
) {
  return async (dispatch: AppDispatch, stateInit: () => RootState) => {
    const {
      stream,
      grupo,
      consumidor,
      count = DETALHE_RECENTES_PADRAO,
      pendingCount = DETALHE_PENDENTES_PADRAO,
    } = request
    const chave = chaveDetalheMonitor(stream, grupo, consumidor)
    dispatch(loadMonitorDetails(chave))

    try {
      const state = stateInit()
      const { encoding } = state.app.info
      const instanceId = state.connections.instances.connectedInstance?.id
      const keyName = state.browser.keys?.selectedKey?.data?.name
      const groupName = stringToBuffer(grupo)
      const consumerName = stringToBuffer(consumidor)

      const [pendentes, recentes] = await Promise.all([
        apiService.post<PendingEntryDto[]>(
          getUrl(instanceId, ApiEndpoints.STREAMS_CONSUMERS_MESSAGES_GET),
          {
            keyName,
            groupName,
            consumerName,
            start: '-',
            end: '+',
            count: pendingCount,
          },
          { params: { encoding } },
        ),
        apiService.post<GetStreamEntriesResponse>(
          getUrl(instanceId, ApiEndpoints.STREAMS_ENTRIES_GET),
          {
            keyName,
            start: '-',
            end: '+',
            count,
            sortOrder: SortOrder.DESC,
          },
          { params: { encoding } },
        ),
      ])

      if (
        isStatusSuccessful(pendentes.status) &&
        isStatusSuccessful(recentes.status)
      ) {
        const dados = montarDetalheMonitor(
          pendentes.data.map((entrada) => ({
            id: entrada.id,
            consumidor: bufferToString(entrada.consumerName),
            ociosoMs: entrada.idle,
            entregas: entrada.delivered,
          })),
          (recentes.data.entries ?? []).map((entrada) => ({
            id: entrada.id,
            payload: (entrada.fields ?? []).reduce(
              (payload, campo) => ({
                ...payload,
                [bufferToString(campo.name)]: bufferToString(campo.value),
              }),
              {} as Record<string, string>,
            ),
          })),
        )
        dispatch(loadMonitorDetailsSuccess({ chave, dados }))
        onSuccess?.(dados)
      }
    } catch (_err) {
      if (!axios.isCancel(_err)) {
        const error = _err as AxiosError
        const errorMessage = getApiErrorMessage(error)
        dispatch(addErrorNotification(error))
        dispatch(loadMonitorDetailsFailure({ chave, erro: errorMessage }))
        onFailed?.()
      }
    }
  }
}
