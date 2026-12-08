import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import axios, { AxiosError } from 'axios'

import { apiService } from 'uiSrc/services'
import { ApiEndpoints } from 'uiSrc/constants'
import { getUrl, isStatusSuccessful, getApiErrorMessage } from 'uiSrc/utils'
import { AppDispatch, RootState } from '../store'
import { addErrorNotification } from '../app/notifications'
import {
  StreamMonitorApiData,
  StreamMonitorApiRequest,
  StreamMonitorApiResponse,
  mapMonitorResponseToData,
} from 'uiSrc/pages/browser/modules/stream-monitor'

export interface StateStreamMonitor {
  loading: boolean
  error: string
  data: StreamMonitorApiData | null
  lastRefreshTime: number | null
}

export const initialState: StateStreamMonitor = {
  loading: false,
  error: '',
  data: null,
  lastRefreshTime: null,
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
  },
})

// Actions generated from the slice
export const {
  setStreamMonitorInitialState,
  loadStreamMonitor,
  loadStreamMonitorSuccess,
  loadStreamMonitorFailure,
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
