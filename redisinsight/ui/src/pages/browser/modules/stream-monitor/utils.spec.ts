import {
  DETALHE_PENDENTES_PADRAO,
  DETALHE_RECENTES_PADRAO,
  chaveDetalheMonitor,
  contarGrupo,
  contarLinhaConsumidor,
  contarTodos,
  encontrarConsumidorSobrecarregado,
  encontrarLinhaSobrecarregada,
  extrairCriadoEmDoId,
  filtrarConsumidores,
  filtrarStreams,
  formatarDuracaoMs,
  listarConsumidores,
  mapMonitorResponseToData,
  montarDetalheMonitor,
  ordenarConsumidores,
  percentual,
} from './utils'
import { STREAM_MONITOR_MOCK_STREAMS } from './mock-data'
import { StreamMonitorApiResponse } from './types'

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

  describe('detalhe real sob demanda (pending-messages/get e entries/get)', () => {
    it('chaveDetalheMonitor deve identificar a linha sem ambiguidade', () => {
      expect(
        chaveDetalheMonitor(
          'pedidos:criados',
          'processamento-pedidos',
          'worker-pedidos-1',
        ),
      ).toBe(
        JSON.stringify([
          'pedidos:criados',
          'processamento-pedidos',
          'worker-pedidos-1',
        ]),
      )
      // Mesmo consumidor em outro grupo é outra linha.
      expect(
        chaveDetalheMonitor(
          'pedidos:criados',
          'processamento-pedidos',
          'worker-pedidos-1',
        ),
      ).not.toBe(
        chaveDetalheMonitor(
          'pedidos:criados',
          'auditoria',
          'worker-pedidos-1',
        ),
      )
    })

    it('extrairCriadoEmDoId deve derivar a criação do ID da stream', () => {
      expect(extrairCriadoEmDoId('1764719880000-0')).toBe(
        '2025-12-02T23:58:00.000Z',
      )
      expect(extrairCriadoEmDoId('invalido')).toBeNull()
      expect(extrairCriadoEmDoId('')).toBeNull()
    })

    it('formatarDuracaoMs deve formatar o tempo ocioso da PEL', () => {
      expect(formatarDuracaoMs(850)).toBe('850 ms')
      expect(formatarDuracaoMs(22442)).toBe('22,4 s')
      expect(formatarDuracaoMs(210000)).toBe('3,5 min')
      expect(formatarDuracaoMs(7200000)).toBe('2,0 h')
    })

    it('montarDetalheMonitor deve marcar como em processamento só as recentes que estão na PEL', () => {
      const detalhe = montarDetalheMonitor(
        [
          {
            id: '1764719880000-0',
            consumidor: 'worker-pedidos-1',
            ociosoMs: 22442,
            entregas: 2,
          },
        ],
        [
          {
            id: '1764719880000-0',
            payload: { pedido: '123', valor: 42 },
          },
          {
            id: '1764720120000-0',
            payload: { pedido: '125', valor: 10 },
          },
        ],
      )

      expect(detalhe.pendentes).toEqual([
        {
          id: '1764719880000-0',
          consumidor: 'worker-pedidos-1',
          ociosoMs: 22442,
          entregas: 2,
          criadoEm: '2025-12-02T23:58:00.000Z',
        },
      ])
      expect(detalhe.recentes).toEqual([
        {
          id: '1764719880000-0',
          payload: { pedido: '123', valor: 42 },
          criadoEm: '2025-12-02T23:58:00.000Z',
          emProcessamento: true,
        },
        {
          id: '1764720120000-0',
          payload: { pedido: '125', valor: 10 },
          criadoEm: '2025-12-03T00:02:00.000Z',
          emProcessamento: false,
        },
      ])
    })

    it('montarDetalheMonitor com listas vazias deve devolver detalhe vazio', () => {
      expect(montarDetalheMonitor([], [])).toEqual({
        pendentes: [],
        recentes: [],
      })
    })

    it('os tamanhos padrão do detalhe devem ser 20 recentes e 100 pendentes', () => {
      expect(DETALHE_RECENTES_PADRAO).toBe(20)
      expect(DETALHE_PENDENTES_PADRAO).toBe(100)
    })
  })

  describe('resposta da API real (POST streams/monitor/get)', () => {
    // Mesmas linhas que o backend devolve para o cenário do guia, já
    // ordenadas: processadas por linha é o total derivado do grupo.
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
          // Contador lógico do Redis: inclui as 10 entradas que já
          // existiam quando o grupo foi criado; o mock mostra 2.
          processadas: 12,
        },
      ],
      sobrecarregado: 'worker-pedidos-1',
      totais: { pendentes: 9, emProcessamento: 6, processadas: 29 },
    }

    it('mapMonitorResponseToData deve adaptar as linhas sem recalcular as contagens', () => {
      const dados = mapMonitorResponseToData(respostaApi)

      expect(dados.linhas).toHaveLength(8)
      expect(dados.linhas.map((linha) => linha.consumidor.nome)).toEqual([
        'worker-pedidos-1',
        'worker-pedidos-2',
        'mailer-1',
        'worker-pedidos-3',
        'mailer-2',
        'worker-pag-1',
        'worker-pag-2',
        'auditor-1',
      ])
      expect(dados.linhas[0].contagens).toEqual({
        pendentes: 3,
        emProcessamento: 2,
        processadas: 7,
        total: 12,
      })
      // As mensagens não vêm no agregado: ficam vazias até o detalhe
      // ser buscado sob demanda.
      expect(dados.linhas[0].consumidor.mensagens).toEqual([])
      expect(dados.linhas[0].grupo.naoAtribuidas).toEqual([])
      expect(dados.totais).toEqual({
        pendentes: 9,
        emProcessamento: 6,
        processadas: 29,
        total: 44,
      })
      expect(dados.totalStreams).toBe(3)
      expect(dados.totalConsumidores).toBe(8)
      expect(dados.sobrecarregado).toBe('worker-pedidos-1')
    })

    it('encontrarLinhaSobrecarregada deve resolver o nome marcado para a primeira linha com esse nome', () => {
      const dados = mapMonitorResponseToData(respostaApi)

      expect(
        encontrarLinhaSobrecarregada(dados.linhas, dados.sobrecarregado)
          ?.consumidor.nome,
      ).toBe('worker-pedidos-1')
      expect(
        encontrarLinhaSobrecarregada(dados.linhas, null),
      ).toBeNull()
      expect(
        encontrarLinhaSobrecarregada(dados.linhas, 'consumidor-inexistente'),
      ).toBeNull()
    })

    it('mapMonitorResponseToData com lista vazia deve devolver totais zerados', () => {
      const dados = mapMonitorResponseToData({
        consumidores: [],
        sobrecarregado: null,
        totais: { pendentes: 0, emProcessamento: 0, processadas: 0 },
      })

      expect(dados.linhas).toEqual([])
      expect(dados.totais).toEqual({
        pendentes: 0,
        emProcessamento: 0,
        processadas: 0,
        total: 0,
      })
      expect(dados.totalStreams).toBe(0)
      expect(dados.totalConsumidores).toBe(0)
      expect(dados.sobrecarregado).toBeNull()
    })
  })
})
