# @reserva-aqui/sdk

SDK JavaScript para exibir o mapa interativo da Reserva Aqui em um `iframe` e receber os eventos enviados pelo mapa.

## Instalação

```bash
npm install @reserva-aqui/sdk
```

## Inicialização

O elemento indicado por `divId` precisa existir antes de chamar `render()`.

```html
<div id="chart"></div>
```

```js
import { ReservaAqui } from '@reserva-aqui/sdk';

const chart = new ReservaAqui({
  divId: 'chart',
  workspaceKey: 'pub_sua_chave',
  event: '42',
  onError: (action, message) => console.log(action, message),
}).render();
```

Todos os callbacks são opcionais e têm retorno `void`.

## Classe e métodos

Crie a instância com `ReservaAquiConfig`. Os métodos abaixo indicam os argumentos aceitos, a ação observável e o retorno.

### `render(): this`

**Recebe:** nenhum argumento. **Faz:** exibe o mapa no elemento configurado em `divId`. **Retorna:** a própria instância; lança `Error` se o elemento não existir.

### `destroy(): void`

**Recebe:** nenhum argumento. **Faz:** remove o mapa da página. **Retorna:** `void`.

### `setSelectedObjects(labels: string[]): void`

**Recebe:** uma lista de labels públicas. **Faz:** define quais objetos ficam selecionados no mapa. **Retorna:** `void`; a seleção e os holds resultantes são informados pelos callbacks.

### `holdCreated(holdToken: string, expiresAt: string | null): void`

**Recebe:** o hold token e a expiração ISO 8601, ou `null`. **Faz:** informa ao mapa o hold associado a esses dados. **Retorna:** `void`.

### `releaseHold(): void`

**Recebe:** nenhum argumento. **Faz:** solicita a liberação do hold da seleção atual. **Retorna:** `void`; os objetos liberados são informados por `onHoldReleased`.

### `updateHoldToken(holdToken: string, expiresAt?: string | null): void`

**Recebe:** o hold token e, opcionalmente, sua expiração ISO 8601 ou `null`. **Faz:** atualiza os dados da sessão usados pelo mapa. Se o token mudar sem uma nova expiração, a expiração anterior deixa de valer. **Retorna:** `void`; a atualização é informada por `onHoldTokenUpdated`.

### `requestState(): void`

**Recebe:** nenhum argumento. **Faz:** solicita o estado atual da seleção e da sessão. **Retorna:** `void`; o estado é entregue por `onState(state)`.

### `setPricing(pricing: PricingRule[]): void`

**Recebe:** uma lista de `PricingRule`. **Faz:** define os tipos de ingresso disponíveis por categoria; cada `categoryKey` deve corresponder à chave da categoria no Builder. **Retorna:** `void`; a escolha fica disponível em `MapObject.ticketType`.

### `ensureValidHoldToken(): Promise<{ holdToken: string; expiresAt: string | null }>`

**Recebe:** nenhum argumento. **Faz:** verifica se o hold token atual pode ser usado. **Retorna:** uma `Promise` com `{ holdToken, expiresAt }`; rejeita com `ReservaAquiApiError` se o token estiver ausente ou vencido.

### `getBuilder<T = unknown>(): Promise<T>`

**Recebe:** nenhum argumento. **Faz:** obtém a estrutura publicada do mapa do evento. **Retorna:** uma `Promise` com `{ builder: ... }`. Requer hold token válido na instância.

### `getInventory<T = unknown>(): Promise<T>`

**Recebe:** nenhum argumento. **Faz:** obtém a disponibilidade atual dos objetos para a sessão. **Retorna:** uma `Promise` com `unavailable_labels`, `held_by_session_labels`, `session_id`, `session_expires_at`, `availability_mode`, `reservation_duration_minutes`, `window_starts_at` e `window_ends_at`. Requer hold token válido na instância.

### `holdByLabel(label: string): Promise<InventoryStatusResponse>`

**Recebe:** a label pública do objeto. **Faz:** solicita um hold para esse objeto. **Retorna:** uma `Promise` com `{ label, status, created }`; `status` informa o estado e `created` informa se o hold foi criado. A seleção visual não é alterada.

### `releaseByLabel(label: string): Promise<InventoryStatusResponse>`

**Recebe:** a label pública do objeto. **Faz:** solicita a liberação desse objeto. **Retorna:** uma `Promise` com `{ label, status }`; `status` informa o novo estado. A seleção visual não é alterada.

Métodos que retornam `Promise` podem rejeitar com `ReservaAquiApiError`; nesses casos, `onError(action, message)` também é chamado.

## Configuração: `ReservaAquiConfig`

| Propriedade | Obrigatória | Tipo e comportamento |
|---|---|---|
| `divId` | Sim | `string`. ID do elemento que receberá o `iframe`. |
| `workspaceKey` | Sim | `string`. Chave pública do workspace. |
| `event` | Sim | `string`. ID do evento. |
| `holdToken` | Não | `string`. Token de sessão recebido anteriormente. Se omitido, o mapa inicia uma sessão e informa o token em `onHoldTokenCreated`. |
| `holdTokenExpiresAt` | Não | `string \| null`. Expiração ISO 8601 do token fornecido. |
| `simplified` | Não | `boolean`. Ativa a apresentação simplificada; padrão `false`. |
| `pricing` | Não | `PricingRule[]`. Regras de preço por categoria. |
| `height` | Não | `number \| string`. Altura do `iframe`; padrão `600px`. Número é tratado como pixels. |
| `width` | Não | `number \| string`. Largura do `iframe`; padrão `100%`. Número é tratado como pixels. |
| Callbacks | Não | Todas as propriedades `on...` abaixo são opcionais. |

## Callbacks

Todos os callbacks são opcionais e têm retorno `void`; o SDK ignora qualquer valor retornado.

- **`onReady(eventId, objects)`** — recebe o ID do evento (`string`) e `MapObject[]` quando o mapa fica pronto.
- **`onSelectionChanged(items)`** — recebe `MapObject[]` da seleção visual atual. Não confirma que o processamento dos holds terminou.
- **`onObjectClicked(objectType, object)`** — recebe o tipo do objeto (`string`) e o objeto clicado (`MapObject`).
- **`onCategoryChanged(categoryKey, categoryLabel)`** — recebe a chave e o nome da categoria (`string | null`). Sem categoria ativa, ambos são `null`.
- **`onViewChanged(zoom, position)`** — recebe o zoom (`number`) e a posição `{ x: number; y: number }`.
- **`onHoldCreated(holdToken, expiresAt, items)`** — recebe o token (`string`), expiração (`string | null`) e `MapObject[]` que ficaram em hold.
- **`onHoldReleased(items)`** — recebe os `MapObject[]` liberados.
- **`onState(state)`** — recebe `SessionState` em resposta a `requestState()`.
- **`onHoldTokenCreated(holdToken, expiresAt)`** — recebe o token (`string`) e a expiração (`string`) criados pelo mapa quando a instância começa sem token.
- **`onHoldTokenUpdated(holdToken, expiresAt)`** — recebe os valores confirmados pelo mapa após `updateHoldToken()`; ambos podem ser `null`.
- **`onHoldTokenExpired(holdToken, expiresAt)`** — recebe o token e a expiração que venceram; ambos podem ser `null`. É chamado uma vez por instância expirada.
- **`onError(action, message)`** — recebe a ação (`string`) e a mensagem (`string`) de um erro.

## Tipos recebidos e enviados

### `MapObject`

Representa um objeto selecionável informado pelo mapa:

- `label: string` — label pública do objeto.
- `categoryKey: string | null` — chave da categoria no Builder.
- `categoryLabel: string | null` — nome da categoria.
- `ticketType?: TicketType | null` — tipo de ingresso escolhido, quando `pricing` estiver ativo.

### `SessionState`

- `eventId: string`
- `selectedItems: MapObject[]`
- `holdToken: string | null`
- `expiresAt: string | null`

### Preços

`PricingRule` relaciona uma categoria a seus tipos de ingresso:

- `categoryKey: string` — chave exata da categoria no Builder.
- `ticketTypes: TicketType[]`

Cada `TicketType` exige `id: string` e `label: string`. Os campos opcionais são `color?: string | null`, `price?: number | null` e `currency?: string | null`.

### `InventoryStatusResponse`

- `label: string`
- `status: string` — `held` na criação do hold e `free` no release.
- `created?: boolean` — presente na resposta de `holdByLabel()`; indica se o hold foi criado por esta chamada.

### `ReservaAquiApiError`

Erro rejeitado pelas Promises e por `ensureValidHoldToken()`:

- `message: string` — mensagem do erro.
- `status?: number` — código de status da falha.
- `code?: string` — código quando o JSON recebido contém um campo `code`.
- `payload?: unknown` — dados adicionais da falha, quando disponíveis.

## Compatibilidade

`SeatingChart` e `SeatingChartConfig` continuam exportados como aliases de compatibilidade. Para novas integrações, use `ReservaAqui` e `ReservaAquiConfig`.
