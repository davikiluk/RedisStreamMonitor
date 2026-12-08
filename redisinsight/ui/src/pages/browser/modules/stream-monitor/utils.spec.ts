import {
  contarGrupo,
  contarLinhaConsumidor,
  contarTodos,
  encontrarConsumidorSobrecarregado,
  filtrarConsumidores,
  filtrarStreams,
  listarConsumidores,
  ordenarConsumidores,
  percentual,
} from './utils'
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

  it('listarConsumidores deve achatar as 3 streams em 8 linhas', () => {
    const linhas = listarConsumidores(STREAM_MONITOR_MOCK_STREAMS)

    expect(linhas).toHaveLength(8)
    expect(linhas.map((linha) => linha.consumidor.nome)).toEqual([
      'worker-pedidos-1',
      'worker-pedidos-2',
      'worker-pedidos-3',
      'auditor-1',
      'worker-pag-1',
      'worker-pag-2',
      'mailer-1',
      'mailer-2',
    ])
  })

  it('contarLinhaConsumidor deve usar a fila do grupo como pendentes', () => {
    const grupo = STREAM_MONITOR_MOCK_STREAMS[0].grupos[0]
    const consumidor = grupo.consumidores[0]

    expect(consumidor.nome).toBe('worker-pedidos-1')
    // 3 pendentes na fila do grupo, 2 em processamento e 3 processadas
    // do próprio consumidor.
    expect(contarLinhaConsumidor(consumidor, grupo)).toEqual({
      pendentes: 3,
      emProcessamento: 2,
      processadas: 3,
      total: 8,
    })
  })

  it('ordenarConsumidores deve ordenar por pendentes desc, com desempate por em processamento', () => {
    const ordenadas = ordenarConsumidores(
      listarConsumidores(STREAM_MONITOR_MOCK_STREAMS),
    )

    expect(ordenadas.map((linha) => linha.consumidor.nome)).toEqual([
      'worker-pedidos-1',
      'mailer-1',
      'worker-pedidos-2',
      'mailer-2',
      'worker-pedidos-3',
      'worker-pag-1',
      'worker-pag-2',
      'auditor-1',
    ])
  })

  it('filtrarConsumidores por consumidor deve devolver só os mailers', () => {
    const filtradas = filtrarConsumidores(
      listarConsumidores(STREAM_MONITOR_MOCK_STREAMS),
      'mailer',
    )

    expect(filtradas.map((linha) => linha.consumidor.nome)).toEqual([
      'mailer-1',
      'mailer-2',
    ])
  })

  it('filtrarConsumidores por stream deve devolver os 4 consumidores dela', () => {
    const filtradas = filtrarConsumidores(
      listarConsumidores(STREAM_MONITOR_MOCK_STREAMS),
      'pedidos:criados',
    )

    expect(filtradas).toHaveLength(4)
    expect(
      filtradas.every((linha) => linha.stream === 'pedidos:criados'),
    ).toBe(true)
  })

  it('filtrarConsumidores por termo inexistente deve devolver lista vazia', () => {
    expect(
      filtrarConsumidores(
        listarConsumidores(STREAM_MONITOR_MOCK_STREAMS),
        'consumidor-inexistente',
      ),
    ).toHaveLength(0)
  })

  it('encontrarConsumidorSobrecarregado deve ser worker-pedidos-1, com 2 em processamento', () => {
    const sobrecarregado = encontrarConsumidorSobrecarregado(
      listarConsumidores(STREAM_MONITOR_MOCK_STREAMS),
    )

    expect(sobrecarregado?.consumidor.nome).toBe('worker-pedidos-1')
    expect(sobrecarregado?.contagens.emProcessamento).toBe(2)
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
