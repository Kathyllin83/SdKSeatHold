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

`onError` é opcional. Todos os callbacks são opcionais e retornam `void`; o SDK usa os argumentos recebidos, não o valor retornado pelo callback.

## Classe e métodos

Importe `ReservaAqui` e crie uma instância passando `ReservaAquiConfig`. Com exceção dos quatro métodos HTTP indicados abaixo, os métodos de controle comunicam-se com o mapa pelo `postMessage` do `iframe` e retornam `void`.

### `render(): this`

Sem parâmetros. Localiza o elemento `divId`, cria e insere o `iframe` e registra o listener de mensagens do mapa. A URL do `iframe` recebe o evento, a chave pública e as opções de sessão e apresentação. Retorna a própria instância. Lança `Error` se o elemento não existir.

### `destroy(): void`

Sem parâmetros. Remove o listener de mensagens e o `iframe`. Não chama a API, não libera holds e não encerra a sessão no servidor.

### `setSelectedObjects(labels: string[]): void`

Envia ao mapa as labels que devem ficar selecionadas. O embed processa a seleção e seus holds. Não retorna a seleção processada; acompanhe `onSelectionChanged`, `onHoldCreated` e `onHoldReleased`.

### `holdCreated(holdToken: string, expiresAt: string | null): void`

Envia ao mapa a confirmação de um hold que foi criado fora do SDK. Não chama a API nem cria o hold. `expiresAt` deve ser uma data ISO 8601 ou `null`.

### `releaseHold(): void`

Pede ao mapa para liberar o hold da seleção atual. A conclusão é informada por `onHoldReleased`. Não retorna uma resposta HTTP.

### `updateHoldToken(holdToken: string, expiresAt?: string | null): void`

Atualiza o token mantido pela instância e envia a alteração ao mapa. Não cria nem renova o token e não chama a API. Se o token mudar e `expiresAt` for omitido ou `null`, a expiração anterior é apagada. A confirmação chega em `onHoldTokenUpdated`. Se a instância já expirou, não atualiza e chama `onError`.

### `requestState(): void`

Solicita ao mapa um retrato da seleção e da sessão atuais. Não retorna o estado diretamente; a resposta chega em `onState(state)`.

### `setPricing(pricing: PricingRule[]): void`

Envia as regras de preço ao mapa. Cada `categoryKey` deve corresponder exatamente à chave da categoria configurada no Builder. Não retorna uma resposta; o mapa associa o tipo escolhido ao `MapObject.ticketType` entregue nos callbacks.

### `ensureValidHoldToken(): Promise<{ holdToken: string; expiresAt: string | null }>`

Valida o token mantido na instância e a expiração, se informada. Não faz uma chamada HTTP, não cria e não renova tokens. Resolve com o token e a expiração. Rejeita com `ReservaAquiApiError` quando não há token (`status: 400`) ou quando ele está vencido (`status: 401`). A falha também aciona `onError`; token vencido também aciona `onHoldTokenExpired`.

### `getBuilder<T = unknown>(): Promise<T>`

Faz `GET /api/render-map/builder`. Envia `X-SeatHold-Event-Id`, `X-SeatHold-Public-Key` e `X-SeatHold-Session-Token`; não envia corpo. O token precisa estar definido e válido na instância. Resolve com o JSON da API, cuja estrutura é `{ "builder": ... }`.

### `getInventory<T = unknown>(): Promise<T>`

Faz `GET /api/render-map/inventory` com os mesmos headers de `getBuilder()` e sem corpo. Resolve com o JSON de disponibilidade, incluindo `unavailable_labels`, `held_by_session_labels`, `session_id`, `session_expires_at`, `availability_mode`, `reservation_duration_minutes`, `window_starts_at` e `window_ends_at`. Não retorna uma lista `items` e este método não aceita `starts_at`.

### `holdByLabel(label: string): Promise<InventoryStatusResponse>`

Faz `POST /api/{label}/hold`, com a label codificada como segmento de URL, os headers de sessão e sem corpo. Resolve com `{ label, status, created }`; `status` é `held` e `created` indica se esta chamada criou o hold. Não atualiza a seleção visual do `iframe`. Este método não envia `starts_at`.

### `releaseByLabel(label: string): Promise<InventoryStatusResponse>`

Faz `POST /api/{label}/release`, com a label codificada como segmento de URL, os headers de sessão e sem corpo. Resolve com `{ label, status }`, normalmente com `status: "free"`. Não atualiza a seleção visual do `iframe`. Este método não envia `starts_at`.

As quatro chamadas HTTP usam `credentials: "include"`. Em respostas HTTP de erro, a Promise rejeita com `ReservaAquiApiError` e o SDK também chama `onError(action, message)`. `getBuilder`, `getInventory`, `holdByLabel` e `releaseByLabel` exigem um hold token válido.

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
- **`onError(action, message)`** — recebe a ação (`string`) e a mensagem (`string`). Não recebe status HTTP nem o payload da resposta.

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

Erro rejeitado pelas Promises HTTP e por `ensureValidHoldToken()`:

- `message: string` — mensagem do erro.
- `status?: number` — status HTTP ou `400`/`401` nas validações locais do token.
- `code?: string` — código quando o JSON recebido contém um campo `code`.
- `payload?: unknown` — corpo JSON original da resposta. O SDK não converte nem normaliza o corpo.

## Compatibilidade

`SeatingChart` e `SeatingChartConfig` continuam exportados como aliases de compatibilidade. Para novas integrações, use `ReservaAqui` e `ReservaAquiConfig`.
