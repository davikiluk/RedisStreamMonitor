# Monitor de Streams

Nova interface do RedisStreamMonitor para acompanhar mensagens de Redis
Stream numa **visão macro por consumidor**: uma lista única com todos os
consumidores, cada um com as quantidades de mensagens **pendentes** (fila
do grupo), **em processamento** e **processadas**, para identificar de
relance se há algum consumidor sobrecarregado. Ao clicar num consumidor,
a linha expande os detalhes dele.

## Visão macro

A primeira tela não mostra streams e grupos aninhados: mostra só a
relação de consumidores.

- **Lista única:** todos os consumidores de todas as streams e grupos,
  cada linha com nome, stream e grupo, status (ativo/inativo), contagens
  e barra proporcional dos três estados.
- **Ordenação:** pendentes em ordem decrescente, desempate por em
  processamento, depois por processadas e, por fim, pelo nome. Quem está
  no grupo com a maior fila pendente aparece primeiro. Nos dados de
  exemplo, a ordem é: `worker-pedidos-1`, `mailer-1`,
  `worker-pedidos-2`, `mailer-2`, `worker-pedidos-3`, `worker-pag-1`,
  `worker-pag-2`, `auditor-1`.
- **Carga alta:** o consumidor ativo com a maior quantidade de mensagens
  em processamento ganha o selo **“Carga alta”** e um aviso no topo da
  tela nomeia quem está sobrecarregado. Nos dados de exemplo, é o
  `worker-pedidos-1`, com 2 em processamento. Sem nenhum consumidor
  ativo com mensagens em processamento, não há aviso.
- **Detalhes ao clicar:** stream, grupo, status e última atividade do
  consumidor; totais do grupo; a fila de pendentes do grupo
  (`naoAtribuidas`); e as mensagens recentes do consumidor, com ID,
  payload, status e horários de criação, entrega e processamento.
- **Busca:** por consumidor, stream ou grupo.
- **Totais globais:** 9 pendentes, 6 em processamento, 19 processadas,
  34 mensagens, 3 streams e 8 consumidores, no topo da tela.

## Atenção: pendentes são a fila do grupo

Uma mensagem pendente ainda não foi entregue a nenhum consumidor, então
ela pertence ao **grupo**, não a um consumidor. Por isso, o número de
pendentes de cada linha é a fila do grupo daquele consumidor
(`grupo.naoAtribuidas.length`), rotulado como “fila do grupo” na
interface e explicado no rodapé da tela. Somar as pendentes das linhas
contaria a mesma fila várias vezes; os totais globais ficam em
`StreamMonitorData.totais`. As funções `listarConsumidores`,
`contarLinhaConsumidor` e `ordenarConsumidores` (em `utils.ts`)
implementam essa regra.

## Onde fica no código

| Arquivo | Papel |
| --- | --- |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/types.ts` | Tipos: `StreamMessage`, `StreamConsumer`, `StreamConsumerGroup`, `StreamMonitorStream`, `StreamMonitorData`, `StreamStatusCounts`, `StreamConsumerRow`, `StreamMonitorApiData` e os tipos do detalhe real (`StreamMonitorDetalhe`, `StreamMonitorDetalhePendente`, `StreamMonitorDetalheRecente`, `StreamMonitorDetalheEstado`). |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/mock-data.ts` | Dados de exemplo (34 mensagens) e `STREAM_MONITOR_MOCK_DATA`. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/utils.ts` | Contagens por nível, lista macro (`listarConsumidores`, `ordenarConsumidores`, `filtrarConsumidores`, `encontrarConsumidorSobrecarregado`), busca e formatação. Funções puras, cobertas por teste. Também: `chaveDetalheMonitor`, `extrairCriadoEmDoId`, `formatarDuracaoMs` e `montarDetalheMonitor` (detalhe real). |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitor.tsx` | Componente React da interface (rótulos em português). |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitor.spec.tsx` | Teste de renderização, totais, ordenação, selo “Carga alta”, busca, expansão (mock e detalhe real) e estados de carregando/erro/vazio do detalhe. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitorView.tsx` | Container que liga o monitor ao Browser: busca o agregado da stream selecionada e o detalhe sob demanda. Não vai no barril do módulo (o slice já importa o barril; exportá-la por ele criaria ciclo) — importe direto deste arquivo. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitorView.spec.tsx` | Teste do container: busca restrita à chave, carregando, fallback para o mock com aviso e detalhe real ao clicar. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/utils.spec.ts` | Teste das contagens, da lista macro, da ordenação e da busca, e do mapeamento do detalhe real. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/styles.module.scss` | Estilos, seguindo o padrão `styles.module.scss` dos outros módulos, com paleta suave (âmbar, azul e verde) nos modos claro e escuro. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/index.ts` | Exportações do módulo. |
| `redisinsight/ui/src/pages/browser/modules/index.ts` | Exporta o `StreamMonitor` junto com `KeyDetails` e `KeyDetailsHeader`. |
| `redisinsight/ui/src/slices/browser/stream-monitor.ts` | Slice `streamMonitor`: `fetchStreamMonitor` (agregado) e `fetchStreamMonitorDetails` (detalhe sob demanda, ver abaixo). |
| `redisinsight/ui/src/slices/browser/stream-monitor.spec.ts` | Testes do slice (carregando, sucesso, erro, lista vazia, detalhe). |
| `redisinsight/ui/src/slices/interfaces/stream.ts` | `StreamViewType.Monitor`: a aba do monitor. |
| `redisinsight/ui/src/pages/browser/modules/key-details/components/stream-details/stream-tabs/StreamTabs.tsx` | Aba “Monitor” (`browser.stream.tabs.monitor`) ao lado de `Data` e `Groups`. |
| `redisinsight/ui/src/pages/browser/modules/key-details/components/stream-details/stream-details-body/StreamDetailsBody.tsx` | Renderiza o `StreamMonitorView` quando a vista é `Monitor`. |
| `redisinsight/ui/src/pages/browser/modules/key-details/components/stream-details/StreamDetails.tsx` | Esconde o botão de adição na aba Monitor (só leitura). |
| `redisinsight/ui/src/slices/browser/stream.ts` | `refreshStream` recarrega o agregado quando a vista é `Monitor`. |
| `redisinsight/ui/src/constants/keys.ts` | Entrada `Monitor` em `STREAM_ADD_ACTION` (só para completar o `Record`; o botão fica escondido). |
| `redisinsight/ui/src/i18n/locales/en.json` | Rótulo `browser.stream.tabs.monitor` (“Monitor”; os demais idiomas usam o fallback para o inglês). |

## Onde aparece no Browser

O monitor é uma aba dos detalhes de uma stream, seguindo o padrão das
abas existentes (`Stream Data`, `Consumer Groups`):

**Browser → selecione uma chave do tipo Stream → aba “Monitor”.**

Ao abrir a aba, o `StreamMonitorView` busca o agregado restrito à
stream selecionada (`fetchStreamMonitor({ keys: [chave] })`) e exibe a
visão macro por consumidor com os dados reais — mesmas ordenação,
selo “Carga alta”, busca e barras da tela de exemplo. Sem dados reais
(API indisponível ou erro), a aba exibe os dados de exemplo com um
aviso (`stream-monitor-view-erro` / `stream-monitor-view-mock`); o mock
é o fallback, nunca dado real. Atualizar a chave recarrega o agregado
(`refreshStream`); o botão de adição da stream fica escondido nessa
aba, porque o Monitor é só leitura.

Uso:

```tsx
import { StreamMonitor } from 'uiSrc/pages/browser/modules/stream-monitor'

<StreamMonitor />
```

Sem a prop `data`, o componente usa os dados de exemplo. Passe `data`
no formato `StreamMonitorData` para exibir dados reais.

## API real: `POST streams/monitor/get`

A ligação à API real está implementada no endpoint agregado
`POST streams/monitor/get` (`ApiEndpoints.STREAMS_MONITOR_GET`), no
módulo `redisinsight/api/src/modules/browser/stream/`:

| Arquivo | Papel |
| --- | --- |
| `controllers/stream-monitor.controller.ts` | `StreamMonitorController`: expõe `POST /monitor/get` no padrão das rotas vizinhas (`Browser: Streams`, `BrowserSerializeInterceptor`, `ValidationPipe`). |
| `services/stream-monitor.service.ts` | `StreamMonitorService`: monta as linhas, deriva as contagens por grupo, ordena e marca o sobrecarregado. Funções puras (`compararLinhas`, `ordenarLinhas`, `encontrarSobrecarregado`) testáveis. |
| `services/stream-monitor.service.spec.ts` | Testes do serviço com o cenário do guia (ver abaixo). |
| `dto/get.stream-monitor.dto.ts` | `GetStreamMonitorDto`, `StreamMonitorConsumerRowDto`, `StreamMonitorTotalsDto`, `GetStreamMonitorResponse`. |
| `redisinsight/ui/src/slices/browser/stream-monitor.ts` | Slice `streamMonitor` + thunk `fetchStreamMonitor`: busca o agregado via `apiService`, adapta com `mapMonitorResponseToData` e grava linhas, sobrecarregado e totais no estado. Também o thunk `fetchStreamMonitorDetails` (detalhe sob demanda, ver “Detalhe ao clicar”). |
| `redisinsight/ui/src/slices/browser/stream-monitor.spec.ts` | Testes do slice (carregando, sucesso, erro, lista vazia, detalhe). |

Requisição:

```json
{
  "keys": ["pedidos:criados"],
  "maxEntries": 100
}
```

- `keys` (opcional): restringe as streams monitoradas. Sem ele, o
  serviço lista todas as chaves do tipo Stream (`SCAN TYPE stream`).
- `maxEntries` (opcional, padrão 100): tamanho da página (`COUNT`) do
  `XRANGE` usado para contar as nunca entregues quando o servidor não
  informa `entries-read`/`lag`. É tamanho de página, não teto da lista.

Resposta:

```json
{
  "consumidores": [
    {
      "nome": "worker-pedidos-1",
      "stream": "pedidos:criados",
      "grupo": "processamento-pedidos",
      "ativo": true,
      "ultimaAtividade": "2026-12-03T18:01:00Z",
      "pendentes": 3,
      "emProcessamento": 2,
      "processadas": 7
    }
  ],
  "sobrecarregado": "worker-pedidos-1",
  "totais": { "pendentes": 9, "emProcessamento": 6, "processadas": 29 }
}
```

- `consumidores`: uma linha por consumidor, **já ordenada** (pendentes
  desc, em processamento desc, processadas desc, nome asc). Um
  consumidor em dois grupos aparece duas vezes. Um grupo sem
  consumidores não gera linha, mas a fila dele continua nos totais.
- `sobrecarregado`: nome do único consumidor sobrecarregado ou `null`.
  Não há piso mínimo: um ativo com só 1 em processamento é marcado se
  for o maior. Inativos nunca recebem o selo.
- `totais`: somados uma vez por grupo distinto (stream + grupo), nunca
  somando as linhas.

### De onde vem cada campo

| Campo da linha | Fonte real |
| --- | --- |
| `nome` | `XINFO CONSUMERS` (name). |
| `stream`, `grupo` | Chave da stream e `XINFO GROUPS` (name). |
| `emProcessamento` | `XINFO CONSUMERS` (pending): a PEL do próprio consumidor. |
| `pendentes` | Fila do grupo: `lag` de `XINFO GROUPS` (Redis ≥ 7.0) ou, sem ele, contagem via `XRANGE` das entradas com ID maior que `lastDeliveredId`. O mesmo valor se repete em todas as linhas do grupo e **não se soma**. |
| `processadas` | **Derivada por grupo**: `entries-read − PEL` (Redis ≥ 7.0) ou, sem ele, `total da stream (XLEN) − PEL − nunca entregues`. O valor do grupo se repete em todas as linhas do grupo. |
| `ativo`, `ultimaAtividade` | Derivados de `XINFO CONSUMERS` (idle): `ultimaAtividade = agora − idle`; `ativo = idle < 1h` (limite de produto, ver `StreamMonitorService`). |

Passos do serviço (nenhum escreve no Redis): listar as streams;
`XINFO STREAM` (total); `XINFO GROUPS` (grupos e `lastDeliveredId`);
por grupo, `XINFO CONSUMERS` + `XPENDING` (resumo) em pipeline;
derivar por grupo; montar as linhas; ordenar e marcar o sobrecarregado.

### Atenção: `processadas` de um grupo criado no meio da stream

`entries-read` é um contador *lógico*: o número de entradas que o
grupo “deveria ter lido” para chegar ao seu `lastDeliveredId`. Para um
grupo criado em `0`, é exatamente o número de entradas entregues. Para
um grupo criado no meio da stream, ele inclui também as entradas que
já existiam quando o grupo foi criado e que o grupo nunca viu — o
Redis não registra o ID de criação do grupo, então o total exato do
universo do grupo não é derivável dos dados do Redis.

Exemplo com os dados do guia: o grupo `auditoria` foi criado quando a
stream `pedidos:criados` já tinha 10 entradas, e depois leu 2 das 3
entradas finais. O mock mostra 2 processadas (só o que o grupo viu);
a API real devolve **12** (10 anteriores à criação + 2 entregues − 0
na PEL). Com os dados do guia, os totais da API são **9/6/29** (e não
9/6/19 como no mock); a única diferença são essas 10 entradas de
`auditoria`. O consumidor sobrecarregado não muda: continua
`worker-pedidos-1`. A ordem da lista pode mudar um pouco em relação ao
mock, porque nas linhas da API as `processadas` são o total do grupo
(empatando consumidores do mesmo grupo no desempate).

### Detalhe ao clicar (sob demanda)

O agregado devolve **contagens, não payloads**. Ao clicar num
consumidor com dados reais, o componente chama `onCarregarDetalhe` uma
vez e o `StreamMonitorView` busca o detalhe com o thunk
`fetchStreamMonitorDetails` (slice `uiSrc/slices/browser/stream-monitor`),
em paralelo, nos dois endpoints existentes do módulo de streams — sem
tocar no slice de stream, para não interferir nas abas de dados/grupos
da mesma chave:

- `POST streams/consumer-groups/consumers/pending-messages/get`
  (`ApiEndpoints.STREAMS_CONSUMERS_MESSAGES_GET`): a PEL do consumidor
  — ID, consumidor, `idle` (ms desde a última entrega) e `delivered`
  (quantas vezes foi entregue). Não devolve payload. O corpo é
  `{ keyName, groupName, consumerName, start: '-', end: '+', count: 100 }`.
- `POST streams/entries/get` (`ApiEndpoints.STREAMS_ENTRIES_GET`):
  as 20 entradas mais recentes da stream (`sortOrder: DESC`) — ID e
  campos do payload. A criação de cada entrada é derivada do próprio ID
  (`<ms>-<seq>`, ver `extrairCriadoEmDoId`).

O detalhe mostra, com estados de carregando, erro (com botão “Tentar
novamente”) e vazio:

- **Fila de pendentes do grupo: só a contagem.** A fila de pendentes do
  grupo (mensagens nunca entregues a nenhum consumidor) não tem
  listagem por mensagem nestes endpoints — o Redis só expõe a contagem
  dela (`XPENDING`/`XINFO GROUPS`), que já está em
  `contagens.pendentes` da linha. O detalhe exibe essa contagem com a
  explicação, sem inventar uma lista.
- **Em processamento — PEL do consumidor:** cada entrada com ID, selo
  “Em processamento”, criação (do ID), tempo ocioso formatado
  (`formatarDuracaoMs`) e número de entregas. Vazio: “Sem mensagens em
  processamento para este consumidor.”
- **Mensagens recentes da stream:** cada entrada com ID, payload
  (campos `nome: valor`) e criação (do ID). Só as entradas cujo ID está
  na PEL do consumidor ganham o selo “Em processamento”; para as demais,
  estes dois endpoints não dizem se já foram confirmadas com XACK ou se
  ainda não foram entregues — a tela diz isso, em vez de classificar.
  Vazio: “Sem mensagens recentes nesta stream.”

Os detalhes ficam no estado do slice (`state.detalhes`, indexado pela
chave de `chaveDetalheMonitor(stream, grupo, consumidor)`), então cada
linha é buscada no máximo uma vez por abertura — reexpandir reusa o
dado carregado, e o erro de uma linha não afeta as outras nem a lista.
Sem `onCarregarDetalhe` (uso avulso do componente fora do Browser), o
detalhe real mostra a nota de “detalhe sob demanda” anterior.

Para testar contra um Redis real, reproduza os dados do guia, abra a
stream `pedidos:criados` no Browser e clique na aba “Monitor”: expanda
`worker-pedidos-1` e confira a PEL (2 entradas: os IDs das mensagens
entregues a ele e ainda sem XACK, com `idle` e `delivered` do
`XPENDING`) e as entradas recentes com os payloads do `XRANGE`. O
critério de pronto: nenhum ID, payload, tempo ou status exibido é
inventado — tudo o que aparece veio de um dos dois endpoints (ou é
derivado do ID, ou é a contagem da fila do grupo, já vinda do
agregado).

### Regenerar o apiClient

Os tipos da UI (`StreamMonitorApiRow`, `StreamMonitorApiResponse`,
em `types.ts`) espelham os DTOs do backend porque o `api-client`
gerado não fica no repositório. Depois que a API estiver rodando, rode
`npm run generate:api-client` na raiz e confirme o novo método tipado
(`streams/monitor/get`) no `apiClient` gerado; aí os tipos locais podem
ser substituídos pelos gerados.

## Status das mensagens

| Status | Significado | Como identificar no Redis |
| --- | --- | --- |
| Pendente | Na stream, ainda não entregue a nenhum consumidor. | Está em `XRANGE`/`XREAD` e não aparece em `XPENDING` de nenhum grupo. |
| Em processamento | Entregue a um consumidor, aguardando ACK. | Está na PEL (Pending Entries List) do grupo: `XPENDING`. |
| Processada | Confirmada com `XACK`. | Foi entregue e confirmada; não está mais na PEL. |

Atenção: o Redis não guarda um histórico de mensagens confirmadas. A
quantidade de processadas é derivada: mensagens entregues menos mensagens
ainda na PEL, ou contada pela aplicação que confirma (`XACK`) e registra
a confirmação. Veja “Como ligar os dados reais” abaixo.

## Comandos Redis usados em produção

| Comando | Para que serve |
| --- | --- |
| `XINFO STREAM <stream>` | Tamanho da stream, primeiro/último ID, grupos existentes. |
| `XINFO GROUPS <stream>` | Grupos de consumidores, último ID entregue e quantidade de pendentes por grupo. |
| `XINFO CONSUMERS <stream> <grupo>` | Consumidores do grupo, mensagens pendentes e tempo de inatividade de cada um. |
| `XPENDING <stream> <grupo>` | Resumo da PEL e, com faixa de IDs, as entradas pendentes por consumidor. |
| `XREADGROUP GROUP <grupo> <consumidor> COUNT <n> STREAMS <stream> >` | Ler (entregar) novas mensagens para um consumidor. |
| `XACK <stream> <grupo> <id> [id ...]` | Confirmar o processamento de uma mensagem (tira da PEL). |
| `XRANGE <stream> - + [COUNT <n>]` | Ler o conteúdo (payload) das mensagens da stream. |

## Dados de exemplo

Os dados de `mock-data.ts` reproduzem o protótipo do Muse e somam
exatamente:

- **3 streams:** `pedidos:criados`, `pagamentos:confirmados`,
  `notificacoes:email`
- **4 grupos:** `processamento-pedidos`, `auditoria`,
  `baixa-pagamentos`, `envio-email`
- **8 consumidores:** `worker-pedidos-1`, `worker-pedidos-2`,
  `worker-pedidos-3` (inativo), `auditor-1`, `worker-pag-1`,
  `worker-pag-2`, `mailer-1`, `mailer-2` (inativo)
- **34 mensagens:** 9 pendentes, 6 em processamento, 19 processadas

Distribuição por stream:

| Stream | Pendentes | Em processamento | Processadas | Total |
| --- | --- | --- | --- | --- |
| `pedidos:criados` | 4 | 3 | 9 | 16 |
| `pagamentos:confirmados` | 2 | 2 | 6 | 10 |
| `notificacoes:email` | 3 | 1 | 4 | 8 |
| **Total** | **9** | **6** | **19** | **34** |

As mensagens pendentes ficam em `naoAtribuidas` de cada grupo (a “fila de
pendentes” da interface). As mensagens em processamento e processadas ficam
em `mensagens` de cada consumidor, com `entregueEm` e, quando processada,
`processadoEm` preenchidos.

## Como ligar os dados reais

O endpoint agregado já faz a ligação (ver “API real” acima). Para
exibir os dados reais na tela, basta buscar o agregado e passar o
resultado adaptado ao componente:

```tsx
import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchStreamMonitor, streamMonitorSelector } from 'uiSrc/slices/browser/stream-monitor'
import { StreamMonitor } from 'uiSrc/pages/browser/modules/stream-monitor'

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

O mock (`mock-data.ts`) fica como fallback e como fixture dos testes;
não é removido. O componente é renderizado no Browser como a aba
“Monitor” dos detalhes de uma stream (ver “Onde aparece no Browser”).

### Testar com um Redis real (dados do guia)

Reproduza os dados do guia rápido numa instância Redis real (o guia
tem o script copiável de 5 passos: `XGROUP CREATE`, 31 `XADD`,
`XREADGROUP` e `XACK`), depois chame o endpoint:

```bash
curl -X POST http://localhost:5540/api/instances/<instanceId>/streams/monitor/get \
  -H 'Content-Type: application/json' \
  -d '{"keys":["pedidos:criados","pagamentos:confirmados","notificacoes:email"]}'
```

Resultado esperado com os dados do guia:

| Grupo | Pendentes | Em processamento | Processadas |
| --- | --- | --- | --- |
| `processamento-pedidos` | 3 | 3 | 7 |
| `auditoria` | 1 | 0 | 12 (contador lógico; o mock mostra 2) |
| `baixa-pagamentos` | 2 | 2 | 6 |
| `envio-email` | 3 | 1 | 4 |
| **Totais** | **9** | **6** | **29** |

E confira na mão, por grupo: `XINFO STREAM` (total), `XPENDING
<stream> <grupo>` (PEL) e `lastDeliveredId` de `XINFO GROUPS`. O
critério de pronto: a lista abre ordenada por pendentes desc, os
totais batem com a contagem manual por grupo e atualizar a tela não
muda nenhuma pendente.

## O que falta

- **Merge do PR nº 1** na `main` e **sincronização do fork** com o
  upstream — decisões pendentes do Davi, fora deste passo.
- **Regenerar o apiClient** (`npm run generate:api-client`) com a API
  rodando, para o método tipado de `streams/monitor/get`.

## Testes

```bash
npx jest redisinsight/ui/src/pages/browser/modules/stream-monitor --no-coverage
npx jest redisinsight/api/src/modules/browser/stream/services/stream-monitor.service.spec.ts --no-coverage
npx jest redisinsight/ui/src/slices/browser/stream-monitor.spec.ts --no-coverage
npx jest redisinsight/ui/src/pages/browser/modules/key-details/components/stream-details --no-coverage
```

- `utils.spec.ts` verifica os totais do mock (9/6/19/34), a contagem do
  grupo `processamento-pedidos` (3/3/7/13), a lista macro (8 linhas), a
  ordenação por pendentes decrescente, o consumidor sobrecarregado
  (`worker-pedidos-1`, 2 em processamento) e a busca por consumidor.
  Também verifica `mapMonitorResponseToData` com a resposta da API
  (totais 9/6/29, `auditor-1` com 12 processadas pelo contador lógico)
  e a lista vazia.
- `StreamMonitor.spec.tsx` verifica a renderização, os totais exibidos,
  a ordem da lista macro, o selo “Carga alta” e o aviso de sobrecarga,
  a busca por `mailer` (só `mailer-1` e `mailer-2` permanecem) e a
  expansão de `worker-pedidos-1` com as mensagens dele e a fila de
  pendentes do grupo. Com `apiData`, verifica as linhas na ordem do
  backend, os totais da API (9/6/29/44), o selo “Carga alta” vindo da
  API, a nota de detalhe sob demanda (quando não há `onCarregarDetalhe`),
  o estado vazio e o detalhe real: o clique chama `onCarregarDetalhe`
  uma vez, o estado de carregando, a PEL e as entradas recentes com
  payload (selo “Em processamento” só na entrada que está na PEL), o
  erro com botão de nova tentativa e os estados vazios.
- `StreamMonitorView.spec.tsx` verifica o container: a busca do agregado
  restrita à chave selecionada (`keys: ['pedidos:criados']`), o estado de
  carregando, o fallback para o mock com aviso quando a API falha e o
  detalhe real ao clicar, vindo de `pending-messages/get` e
  `entries/get`.
- `stream-monitor.service.spec.ts` (API) verifica o cenário do guia
  nos dois caminhos de derivação (com `entries-read`/`lag` e com o
  fallback por `XRANGE`): linhas ordenadas, totais 9/6/29,
  sobrecarregado `worker-pedidos-1`, consumidores inativos sem selo,
  listagem de todas as streams sem `keys`, lista vazia, chave
  inexistente, chave que não é stream, erro de tipo e erro interno.
  Também verifica a ordenação e a regra de sobrecarga sem piso: máximo
  0 → ninguém; máximo 1 → o consumidor é marcado; empate no topo →
  vence o desempate da ordenação.
- `stream-monitor.spec.ts` (slice da UI) verifica os redutores
  (carregando, sucesso, erro) e o thunk `fetchStreamMonitor`:
  busca o agregado, mapeia a resposta, envia `keys` quando pedidas,
  estado vazio e erro da API. Verifica também `fetchStreamMonitorDetails`:
  chama `pending-messages/get` e `entries/get`, mapeia a PEL (ID,
  consumidor, ocioso, entregas) e as recentes (payload decodificado,
  `emProcessamento` só na PEL) e guarda o erro por linha quando a API
  falha.
- Os testes de `key-details/components/stream-details` cobrem as abas e
  o corpo dos detalhes da stream, incluindo a nova aba “Monitor”.
