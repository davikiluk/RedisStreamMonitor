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
  status e horários de criação, entrega e processamento. Com dados reais,
  o detalhe é buscado sob demanda nos endpoints existentes
  (`pending-messages/get` e `entries/get`) — ver “Detalhe real ao clicar”
  abaixo: a PEL do consumidor e as entradas recentes da stream, com a
  fila do grupo só como contagem.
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

## Onde aparece no Browser

O monitor é uma aba dos detalhes de uma stream, seguindo o padrão das
abas existentes (`Stream Data`, `Consumer Groups`):

**Browser → selecione uma chave do tipo Stream → aba “Monitor”.**

A aba é o valor `Monitor` de `StreamViewType`
(`uiSrc/slices/interfaces/stream.ts`), listado em `StreamTabs` ao lado
de `Data` e `Groups` e renderizado por `StreamDetailsBody` com o
container `StreamMonitorView`. Ao abrir a aba, o container busca o
agregado restrito à stream selecionada
(`fetchStreamMonitor({ keys: [chave] })`); o botão de adição da stream
fica escondido nessa aba (o Monitor é só leitura) e atualizar a chave
(`refreshStream`) recarrega o agregado. Sem dados reais (API
indisponível ou erro), a aba exibe os dados de exemplo com um aviso —
o mock é o fallback, nunca dado real.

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

Com `apiData`, o componente usa as linhas e os totais da API. Atenção:
com os dados reais do guia, os totais são 9/6/29 (e não 9/6/19 como
no mock), porque o contador lógico `entries-read` do grupo `auditoria`
inclui as 10 entradas que já existiam quando o grupo foi criado; ver
`docs/stream-monitor.md`.

### Detalhe real ao clicar (`pending-messages/get` e `entries/get`)

Ao expandir uma linha com dados reais, o componente chama
`onCarregarDetalhe` uma vez; o container `StreamMonitorView` responde
com o thunk `fetchStreamMonitorDetails` (slice
`uiSrc/slices/browser/stream-monitor`), que busca em paralelo, nos
endpoints existentes do módulo de streams:

- `POST streams/consumer-groups/consumers/pending-messages/get` — a PEL
  do consumidor: ID, tempo ocioso (ms desde a última entrega) e quantas
  vezes cada mensagem foi entregue. Não devolve payload.
- `POST streams/entries/get` (ordem decrescente, 20 mais recentes) — as
  entradas recentes da stream: ID e campos do payload. A criação de cada
  entrada é derivada do próprio ID (`<ms>-<seq>`).

O detalhe mostra as duas listas, com estados de carregando, erro (com
botão “Tentar novamente”) e vazio. A fila de pendentes do grupo
(mensagens nunca entregues) aparece só como contagem — os endpoints não
a devolvem mensagem por mensagem, então o detalhe não inventa essa
lista. Da mesma forma, só as entradas recentes que estão na PEL do
consumidor ganham o selo “Em processamento”; para as demais, estes
endpoints não dizem se já foram confirmadas com XACK ou se ainda não
foram entregues. Os detalhes ficam no estado do slice (`detalhes`,
indexado por `chaveDetalheMonitor(stream, grupo, consumidor)`) e cada
linha é buscada no máximo uma vez por abertura — reexpandir reusa o
dado carregado.

Documentação completa, comandos Redis e o passo a passo para ligar o mock
à API real: `docs/stream-monitor.md`.
