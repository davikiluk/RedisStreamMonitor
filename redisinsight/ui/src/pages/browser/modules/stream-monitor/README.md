# Monitor de Streams

Nova interface do RedisStreamMonitor para acompanhar mensagens de Redis
Stream agrupadas por stream, grupo de consumidores e consumidor.

## O que mostra

- Totais de mensagens **pendentes**, **em processamento** e **processadas**,
  com barra proporcional, em cada nível (stream, grupo e consumidor).
- Busca por stream, grupo ou consumidor.
- Lista expansível de mensagens de cada consumidor, com ID, payload, status
  e horários de criação, entrega e processamento.
- Fila de pendentes de cada grupo (`naoAtribuidas`): mensagens na stream
  ainda não entregues a nenhum consumidor.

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
19 processadas). Passe `data` com o mesmo formato para ligar os dados reais.

Documentação completa, comandos Redis e o passo a passo para ligar o mock
à API real: `docs/stream-monitor.md`.
