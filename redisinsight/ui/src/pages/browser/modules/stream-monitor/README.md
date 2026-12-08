# Monitor de Streams

Nova interface do RedisStreamMonitor para acompanhar mensagens de Redis
Stream numa **visão macro por consumidor**: uma lista única com todos os
consumidores, cada um com pendentes (fila do grupo), em processamento e
processadas, para identificar de relance quem está sobrecarregado.

## O que mostra

- Totais de mensagens **pendentes**, **em processamento** e **processadas**,
  com barra proporcional, no topo da tela.
- Lista única de consumidores, **ordenada pelos pendentes em ordem
  decrescente** (desempate por em processamento, processadas e nome),
  cada linha com stream, grupo, status, contagens e barra proporcional.
- Selo **“Carga alta”** e aviso no topo para o consumidor ativo com a
  maior carga em processamento — nos dados de exemplo, `worker-pedidos-1`,
  com 2 em processamento.
- Busca por consumidor, stream ou grupo.
- Ao clicar num consumidor, os detalhes: stream, grupo, status e última
  atividade, totais do grupo, a fila de pendentes do grupo
  (`naoAtribuidas`) e as mensagens recentes do consumidor, com ID, payload,
  status e horários de criação, entrega e processamento.
- Paleta suave (âmbar, azul e verde) nos modos claro e escuro, seguindo
  as cores do tema EUI.

## Atenção: pendentes são a fila do grupo

Uma mensagem pendente ainda não foi entregue a nenhum consumidor, então
ela pertence ao **grupo**, não a um consumidor. Por isso, o número de
pendentes de cada linha é a fila do grupo daquele consumidor
(`grupo.naoAtribuidas.length`), rotulado como “fila do grupo” na
interface. Somar as pendentes das linhas contaria a mesma fila várias
vezes; os totais globais (9 pendentes, 6 em processamento, 19 processadas,
34 mensagens) ficam no topo da tela e em `StreamMonitorData.totais`.

## Status das mensagens

| Status | Significado |
| --- | --- |
| Pendente | Na stream, ainda não entregue a nenhum consumidor. |
| Em processamento | Entregue a um consumidor, aguardando ACK (PEL / `XPENDING`). |
| Processada | Confirmada com `XACK`. |

## Uso

```tsx
import { StreamMonitor } from 'uiSrc/pages/browser/modules/stream-monitor'

<StreamMonitor />
```

Sem `data`, o componente usa os dados de exemplo de `mock-data.ts`
(3 streams, 8 consumidores, 34 mensagens: 9 pendentes, 6 em processamento,
19 processadas). Passe `data` com o mesmo formato para exibir dados no
formato `StreamMonitorData`.

### Dados reais (`POST streams/monitor/get`)

O endpoint agregado `POST streams/monitor/get` devolve as linhas já
ordenadas, o único sobrecarregado e os totais por grupo distinto (ver
`docs/stream-monitor.md`). Na UI, o thunk `fetchStreamMonitor` (slice
`uiSrc/slices/browser/stream-monitor`) busca o agregado e adapta a
resposta com `mapMonitorResponseToData`:

```tsx
import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchStreamMonitor, streamMonitorSelector } from 'uiSrc/slices/browser/stream-monitor'

const dispatch = useDispatch()
const { data, loading, error } = useSelector(streamMonitorSelector)

useEffect(() => {
  dispatch(fetchStreamMonitor())
}, [dispatch])

if (loading) return <p>Carregando…</p>
if (error) return <p>{error}</p>
if (data) return <StreamMonitor apiData={data} />
return <StreamMonitor /> // fallback: dados de exemplo
```

Com `apiData`, o componente usa as linhas e os totais da API; o
detalhe ao clicar mostra uma nota de “detalhe sob demanda”, porque o
agregado devolve contagens, não payloads — a fila do grupo e as
mensagens recentes continuam nos endpoints existentes
(`pending-messages/get` e `entries/get`). Atenção: com os dados reais
do guia, os totais são 9/6/29 (e não 9/6/19 como no mock), porque o
contador lógico `entries-read` do grupo `auditoria` inclui as 10
entradas que já existiam quando o grupo foi criado; ver
`docs/stream-monitor.md`.

Documentação completa, comandos Redis e o passo a passo para ligar o mock
à API real: `docs/stream-monitor.md`.
