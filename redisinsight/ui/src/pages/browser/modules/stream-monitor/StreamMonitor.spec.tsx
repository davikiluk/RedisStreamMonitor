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

  it('should filter streams by consumer name', () => {
    const { getByTestId, queryByTestId } = render(<StreamMonitor />)

    fireEvent.change(getByTestId('stream-monitor-busca'), {
      target: { value: 'mailer' },
    })

    expect(queryByTestId('stream-notificacoes:email')).toBeInTheDocument()
    expect(queryByTestId('stream-pedidos:criados')).not.toBeInTheDocument()
  })

  it('should expand a consumer and show its messages', () => {
    const { getByTestId, queryByTestId } = render(<StreamMonitor />)

    fireEvent.click(getByTestId('consumidor-worker-pedidos-1'))

    expect(queryByTestId('mensagem-1764719880000-0')).toBeInTheDocument()
    expect(queryByTestId('mensagem-1764719940000-0')).toBeInTheDocument()
  })

  it('should show the pending queue of a group', () => {
    const { queryByTestId } = render(<StreamMonitor />)

    expect(queryByTestId('mensagem-1764720120000-0')).toBeInTheDocument()
  })
})
