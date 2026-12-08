import React from 'react'
import { fireEvent, render, screen } from 'uiSrc/utils/test-utils'
import { apiService } from 'uiSrc/services'
import { store } from 'uiSrc/slices/store'
import { stringToBuffer } from 'uiSrc/utils'
import {
  selectedKeyDataSelector,
} from 'uiSrc/slices/browser/keys'
import { setStreamMonitorInitialState } from 'uiSrc/slices/browser/stream-monitor'
import { StreamMonitorView } from './StreamMonitorView'
import { StreamMonitorApiResponse } from './types'

// A stream selecionada no Browser é a chave monitorada pela aba.
jest.mock('uiSrc/slices/browser/keys', () => ({
  ...jest.requireActual('uiSrc/slices/browser/keys'),
  selectedKeyDataSelector: jest.fn().mockReturnValue({
    name: stringToBuffer('pedidos:criados'),
  }),
}))

// Resposta do agregado para a stream selecionada, já ordenada.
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
  ],
  sobrecarregado: 'worker-pedidos-1',
  totais: { pendentes: 3, emProcessamento: 3, processadas: 7 },
}

const mockPost = (url: string) => {
  if (url.includes('streams/monitor/get')) {
    return Promise.resolve({ data: respostaApi, status: 200 } as any)
  }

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
        total: 1,
        keyName: stringToBuffer('pedidos:criados'),
        lastGeneratedId: '1764719880000-0',
        firstEntry: { id: '1764719880000-0', fields: [] },
        lastEntry: { id: '1764719880000-0', fields: [] },
        entries: [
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

describe('StreamMonitorView', () => {
  beforeEach(() => {
    store.dispatch(setStreamMonitorInitialState())
    jest.restoreAllMocks()
    ;(selectedKeyDataSelector as jest.Mock).mockReturnValue({
      name: stringToBuffer('pedidos:criados'),
    })
  })

  it('should fetch the monitor aggregate scoped to the selected stream key', async () => {
    jest.spyOn(apiService, 'post').mockImplementation(mockPost)

    render(<StreamMonitorView />, { store })

    expect(apiService.post).toHaveBeenCalledWith(
      expect.stringContaining('streams/monitor/get'),
      { keys: ['pedidos:criados'] },
      expect.anything(),
    )
    expect(
      await screen.findByTestId('consumidor-worker-pedidos-1'),
    ).toBeInTheDocument()
    expect(
      screen.getByTestId('stream-monitor-totais').textContent,
    ).toContain('7')
  })

  it('should show the loading state while the aggregate is being fetched', () => {
    jest
      .spyOn(apiService, 'post')
      .mockImplementation(() => new Promise(() => {}) as any)

    render(<StreamMonitorView />, { store })

    expect(
      screen.getByTestId('stream-monitor-view-carregando'),
    ).toBeInTheDocument()
  })

  it('should fall back to the mock data with a warning when the API fails', async () => {
    jest.spyOn(apiService, 'post').mockRejectedValue(new Error('oO'))

    render(<StreamMonitorView />, { store })

    expect(
      await screen.findByTestId('stream-monitor-view-erro'),
    ).toBeInTheDocument()
    expect(
      screen.getByTestId('stream-monitor-view-mock'),
    ).toBeInTheDocument()
    // Fallback: os dados de exemplo, não os dados reais.
    expect(
      screen.getByTestId('consumidor-worker-pedidos-1'),
    ).toBeInTheDocument()
  })

  it('should load the real detail on click, from the existing endpoints', async () => {
    jest.spyOn(apiService, 'post').mockImplementation(mockPost)

    render(<StreamMonitorView />, { store })

    fireEvent.click(
      await screen.findByTestId('consumidor-worker-pedidos-1'),
    )

    expect(
      await screen.findByTestId('detalhe-pendente-1764719880000-0'),
    ).toBeInTheDocument()
    expect(
      screen.getByTestId('detalhe-recente-1764719880000-0').textContent,
    ).toContain('pedido: 123')
    expect(apiService.post).toHaveBeenCalledWith(
      expect.stringContaining('pending-messages/get'),
      expect.anything(),
      expect.anything(),
    )
    expect(apiService.post).toHaveBeenCalledWith(
      expect.stringContaining('streams/entries/get'),
      expect.anything(),
      expect.anything(),
    )
  })
})
