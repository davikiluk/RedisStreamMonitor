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
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/types.ts` | Tipos: `StreamMessage`, `StreamConsumer`, `StreamConsumerGroup`, `StreamMonitorStream`, `StreamMonitorData`, `StreamStatusCounts`, `StreamConsumerRow`. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/mock-data.ts` | Dados de exemplo (34 mensagens) e `STREAM_MONITOR_MOCK_DATA`. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/utils.ts` | Contagens por nível, lista macro (`listarConsumidores`, `ordenarConsumidores`, `filtrarConsumidores`, `encontrarConsumidorSobrecarregado`), busca e formatação. Funções puras, cobertas por teste. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitor.tsx` | Componente React da interface (rótulos em português). |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/StreamMonitor.spec.tsx` | Teste de renderização, totais, ordenação, selo “Carga alta”, busca e expansão. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/utils.spec.ts` | Teste das contagens, da lista macro, da ordenação e da busca. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/styles.module.scss` | Estilos, seguindo o padrão `styles.module.scss` dos outros módulos, com paleta suave (âmbar, azul e verde) nos modos claro e escuro. |
| `redisinsight/ui/src/pages/browser/modules/stream-monitor/index.ts` | Exportações do módulo. |
| `redisinsight/ui/src/pages/browser/modules/index.ts` | Exporta o `StreamMonitor` junto com `KeyDetails` e `KeyDetailsHeader`. |

Uso:

```tsx
import { StreamMonitor } from 'uiSrc/pages/browser/modules/stream-monitor'

<StreamMonitor />
```

Sem a prop `data`, o componente usa os dados de exemplo. Passe `data`
no formato `StreamMonitorData` para exibir dados reais.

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

1. Buscar as streams do tipo Stream na instância (o Browser já lista as
   chaves por tipo; filtrar por `KeyTypes.Stream`).
2. Para cada stream, rodar `XINFO GROUPS` e, por grupo,
   `XINFO CONSUMERS`.
3. Rodar `XPENDING <stream> <grupo>` para obter as entradas da PEL com
   consumidor, ID e tempo desde a entrega: viram mensagens com status
   `em processamento`.
4. Rodar `XRANGE` para o conteúdo das mensagens e cruzar com a PEL:
   entradas sem consumidor na PEL são `pendente` e vão para
   `naoAtribuidas` do grupo.
5. Processadas: como o Redis não lista as confirmadas, contar
   `entregues - pendentes` por consumidor (a API do RedisInsight já
   expõe o total entregue por grupo em `XINFO GROUPS`) ou registrar as
   confirmações na aplicação consumidora e somar por consumidor.
6. Montar `StreamMonitorData` com o mesmo formato do mock e passar como
   prop: `<StreamMonitor data={dadosReais} />`. Quando o mock deixar de
   ser usado, remover `mock-data.ts` e a importação padrão em
   `StreamMonitor.tsx`.
7. Seguir o padrão de dados do `StreamDetails` existente
   (`redisinsight/ui/src/pages/browser/modules/key-details/components/stream-details/`),
   que já tem as visões de mensagens, grupos e consumidores de uma única
   stream — o Monitor de Streams agrega essa visão por consumidor e
   por stream.

## Testes

```bash
npx jest redisinsight/ui/src/pages/browser/modules/stream-monitor --no-coverage
```

- `utils.spec.ts` verifica os totais do mock (9/6/19/34), a contagem do
  grupo `processamento-pedidos` (3/3/7/13), a lista macro (8 linhas), a
  ordenação por pendentes decrescente, o consumidor sobrecarregado
  (`worker-pedidos-1`, 2 em processamento) e a busca por consumidor.
- `StreamMonitor.spec.tsx` verifica a renderização, os totais exibidos,
  a ordem da lista macro, o selo “Carga alta” e o aviso de sobrecarga,
  a busca por `mailer` (só `mailer-1` e `mailer-2` permanecem) e a
  expansão de `worker-pedidos-1` com as mensagens dele e a fila de
  pendentes do grupo.
