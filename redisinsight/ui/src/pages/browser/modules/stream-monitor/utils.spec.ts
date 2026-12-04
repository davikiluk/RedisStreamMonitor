import { contarGrupo, contarTodos, filtrarStreams, percentual } from './utils'
import { STREAM_MONITOR_MOCK_STREAMS } from './mock-data'

describe('stream-monitor utils', () => {
  it('contarTodos deve somar 9 pendentes, 6 em processamento, 19 processadas e 34 no total', () => {
    expect(contarTodos(STREAM_MONITOR_MOCK_STREAMS)).toEqual({
      pendentes: 9,
      emProcessamento: 6,
      processadas: 19,
      total: 34,
    })
  })

  it('contarGrupo deve somar o grupo processamento-pedidos', () => {
    const grupo = STREAM_MONITOR_MOCK_STREAMS[0].grupos[0]

    expect(grupo.nome).toBe('processamento-pedidos')
    expect(contarGrupo(grupo)).toEqual({
      pendentes: 3,
      emProcessamento: 3,
      processadas: 7,
      total: 13,
    })
  })

  it('filtrarStreams sem termo deve devolver as 3 streams', () => {
    expect(filtrarStreams(STREAM_MONITOR_MOCK_STREAMS, '')).toHaveLength(3)
  })

  it('filtrarStreams por consumidor deve devolver só a stream dele', () => {
    const filtradas = filtrarStreams(STREAM_MONITOR_MOCK_STREAMS, 'mailer')

    expect(filtradas).toHaveLength(1)
    expect(filtradas[0].nome).toBe('notificacoes:email')
    expect(filtradas[0].grupos[0].consumidores).toHaveLength(2)
  })

  it('filtrarStreams por termo inexistente deve devolver lista vazia', () => {
    expect(
      filtrarStreams(STREAM_MONITOR_MOCK_STREAMS, 'stream-inexistente'),
    ).toHaveLength(0)
  })

  it('percentual deve calcular a fatia de pendentes sobre o total', () => {
    expect(percentual(9, 34)).toBe(26.5)
    expect(percentual(0, 0)).toBe(0)
  })
})
