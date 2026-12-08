import React from 'react'
import { fireEvent, render } from 'uiSrc/utils/test-utils'
import { StreamMonitor } from './StreamMonitor'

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
})
