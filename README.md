# @reserva-aqui/sdk

SDK para embedar o mapa de assentos Reserva Aqui em qualquer página web.

```bash
npm install @reserva-aqui/sdk
```

Via CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/@reserva-aqui/sdk/dist/reserva-aqui.umd.js"></script>
```

Sem bundler, esse arquivo disponibiliza `ReservaAqui.SeatingChart` no navegador. Com npm, importe `SeatingChart` como nos exemplos abaixo.

---

## Guia de integração

### O que você precisa

| Dado | Onde usar |
|---|---|
| `workspaceKey` | Public key em Dashboard > Configurações > Chaves de integração. Pode ser enviada pelo frontend. |
| `event` | ID numérico do evento no dashboard, como a string `"42"`. Não use nome, slug ou UUID. |
| Private key | Só no backend, para confirmar a reserva depois do pagamento. Nunca envie ao navegador. |

O SDK usa `https://engine.reservaqui.io`. Não é necessário configurar uma URL base.

### 1. Instale e renderize o mapa

```bash
npm install @reserva-aqui/sdk
```

Crie o elemento HTML e inicialize o SDK depois que ele existir:

```html
<div id="seat-map"></div>
```

```js
import { SeatingChart } from '@reserva-aqui/sdk';

const chart = new SeatingChart({
  divId: 'seat-map',
  workspaceKey: PUBLIC_KEY,
  event: EVENT_ID,
}).render();
```

`PUBLIC_KEY` e `EVENT_ID` são valores da sua integração. O elemento com o ID `seat-map` deve existir antes de chamar `render()`. O mapa cria sua própria sessão ao iniciar sem `holdToken`.

### 2. Guarde e reutilize a sessão do comprador

O hold token (também chamado de session token pela API) identifica os holds de um comprador. O embed cria o token ao iniciar a primeira sessão e o SDK o entrega a `onHoldTokenCreated`. O SDK não gera, persiste, renova nem troca esse token automaticamente. Para retomar o mesmo carrinho, o integrador guarda token e expiração e os envia na configuração da próxima instância.

Este exemplo guarda a sessão na aba atual. `CART_ID` deve identificar o carrinho, para compradores diferentes não compartilharem o mesmo token:

```js
const storageKey = `reservaqui:session:${EVENT_ID}:${CART_ID}`;
const saved = sessionStorage.getItem(storageKey);
const session = saved ? JSON.parse(saved) : null;

let chart;
let activeHoldToken = session?.holdToken ?? null;
let heldItems = [];

chart = new SeatingChart({
  divId: 'seat-map',
  workspaceKey: PUBLIC_KEY,
  event: EVENT_ID,
  ...(session ? {
    holdToken: session.holdToken,
    holdTokenExpiresAt: session.expiresAt,
  } : {}),

  onHoldTokenCreated(holdToken, expiresAt) {
    activeHoldToken = holdToken;
    sessionStorage.setItem(storageKey, JSON.stringify({ holdToken, expiresAt }));
  },

  onReady() {
    chart.requestState();
  },

  onState(state) {
    activeHoldToken = state.holdToken ?? activeHoldToken;
    heldItems = state.selectedItems;
    updateCart(heldItems); // conecte esta função ao carrinho da sua aplicação
  },

  onSelectionChanged(items) {
    showSelectionPreview(items); // mudança visual; ainda não confirma o hold
  },

  onHoldCreated(holdToken, expiresAt, items) {
    activeHoldToken = holdToken;
    heldItems = items; // seleção que ficou mantida depois da atualização dos holds
    sessionStorage.setItem(storageKey, JSON.stringify({ holdToken, expiresAt }));
    updateCart(heldItems);
  },

  onHoldReleased(items) {
    const releasedLabels = new Set(items.map((item) => item.label));
    heldItems = heldItems.filter((item) => !releasedLabels.has(item.label));
    updateCart(heldItems);
  },

  onHoldTokenExpired() {
    activeHoldToken = null;
    heldItems = [];
    sessionStorage.removeItem(storageKey);
    updateCart(heldItems);
  },

  onError(action, message) {
    console.error('Reserva Aqui:', action, message);
  },
}).render();
```

`updateCart` e `showSelectionPreview` são funções da sua interface. Ao retomar um token salvo, `onReady` seguido de `requestState()` devolve a seleção que já estava em hold. Se não passar token na criação de outra instância, o embed abre uma sessão nova e não retoma os holds anteriores.

Para manter o carrinho só na mesma aba, `sessionStorage` sobrevive a recargas. Se precisar recuperar o carrinho em outra aba, navegador ou dispositivo, seu backend pode guardar o token recebido no callback e devolvê-lo ao mesmo carrinho. É o mapa que emite o token; seu sistema o guarda e o fornece de volta.

Quando `onHoldTokenExpired` ocorrer, apague o token persistido. Para iniciar uma sessão nova sem recarregar a página, chame `destroy()` e crie outra instância omitindo `holdToken` e `holdTokenExpiresAt`. O SDK não renova a sessão.

### 3. Deixe o mapa gerenciar a seleção normal

Ao selecionar lugares no mapa, o embed cria os holds automaticamente. Ao retirar lugares da seleção, ele os libera. Não chame `holdByLabel()` em paralelo com essa seleção: isso cria um segundo fluxo de hold para o mesmo lugar.

- `onSelectionChanged(items)` informa a seleção visual enquanto o mapa processa a operação.
- `onHoldCreated(holdToken, expiresAt, items)` informa que a atualização dos holds terminou. `items` é a seleção que ficou mantida; cada item tem `label`, `categoryKey` e `categoryLabel`.
- `onHoldReleased(items)` informa quais objetos foram liberados para removê-los do carrinho.
- `onReady(eventId, objects)` fornece os objetos disponíveis. Use `object.label` como label pública da API; `getInventory()` não retorna uma propriedade `items`.

### 4. Confirme a compra no seu backend

Depois que o pagamento for aprovado, envie as labels mantidas e o hold token para uma rota do seu backend. Seu backend chama `POST https://engine.reservaqui.io/api/book` com Event ID, Public key, Private key, Session token no header `X-Reservaqui-Session-Token` e JSON `{ "labels": ["C-14", "C-15"] }`. A resposta `204 No Content` confirma a reserva. A private key fica somente no backend. Veja a chamada completa em [Operações privadas na API](https://engine.reservaqui.io/docs#api-admin).

Se a API responder `409`, algum lugar não pode mais ser confirmado. Não marque a reserva como concluída; atualize o carrinho para o comprador escolher novamente.

Quando o comprador sair sem concluir, não precisa chamar release: os holds expiram com a sessão e são liberados automaticamente. Use uma chamada de release apenas se seu fluxo precisar devolver os lugares antes do vencimento.

### 5. Trate falhas das chamadas diretas

`getBuilder()`, `getInventory()`, `holdByLabel()` e `releaseByLabel()` rejeitam a Promise em caso de falha e também chamam `onError(action, message)`. O objeto rejeitado expõe `message`, `status` HTTP e `payload`, que contém o JSON da API. No corpo de erro da API, o código estável está em `payload.error`; `error.code` pode não estar definido para erros HTTP.

```js
try {
  await chart.getInventory();
} catch (error) {
  const domainCode = error.payload?.error ?? error.code;

  if (error.status === 401 && domainCode === 'invalid_or_expired_session_token') {
    sessionStorage.removeItem(storageKey);
    // Avise o comprador. Crie uma instância nova sem o token antigo para nova sessão.
  } else if (error.status === 409) {
    // O lugar está indisponível; atualize o carrinho e peça outra escolha.
  } else {
    console.error(error.message);
  }
}
```

`onError` recebe somente `action` e `message`; use-o para registrar falhas do mapa. Nas chamadas diretas, use `try/catch` para acessar status e payload e para tomar decisões, evitando tratar a mesma falha duas vezes.

### Usar chamadas diretas de hold/release

`chart.holdByLabel(label)` e `chart.releaseByLabel(label)` chamam a API fora da seleção visual do mapa. Use-os somente num fluxo próprio que não use a seleção interativa do embed. Aguarde `onHoldTokenCreated` na primeira abertura ou inicie com token salvo antes de chamar esses métodos. A label vem de `MapObject.label`, recebida por `onReady`, `onSelectionChanged` ou `onHoldCreated` — não use `objectId` do Builder. Estes métodos usam as rotas sem janela de horário e não atualizam o mapa visualmente.

`getInventory()` retorna dados de disponibilidade, por exemplo `unavailable_labels` e `held_by_session_labels`; não retorna `items[n].label`.

> **Eventos TIMED:** `SeatingChart` não expõe `starts_at`. Não use o SDK para carregar uma janela ou criar holds de evento TIMED. A API tem rotas `/timed` que exigem `starts_at` em UTC; uma integração própria precisa enviar esse valor.

---
## Multiprice (opcional)

```js
const chart = new SeatingChart({
  divId: 'seat-map',
  workspaceKey: 'pub_abc123',
  event: 'ID_DO_EVENTO',

  pricing: [
    {
      categoryKey: 'pista', // key da categoria definida no Builder
      ticketTypes: [
        { id: 'inteira', label: 'Inteira', price: 120, currency: 'BRL' },
        { id: 'meia',    label: 'Meia',    price: 60,  currency: 'BRL' },
      ],
    },
  ],
}).render();
```

O `categoryKey` em `pricing` deve ser exatamente a key da categoria definida no Builder. A key identifica a categoria dentro do mapa; o SDK envia essa key ao embed sem convertê-la para ID.

---

## Eventos de ciclo de vida do token

`onHoldTokenCreated` ocorre quando o embed inicia uma sessão para um chart criado sem token. `onHoldTokenUpdated` ocorre quando o integrador passa um token com `updateHoldToken()` e o embed confirma a atualização:

```js
const chart = new SeatingChart({
  // ...
  onHoldTokenCreated(holdToken, expiresAt) {
    // Token criado pelo embed no início de um chart sem token.
    salvarNoBackend(holdToken, expiresAt);
  },
  onHoldTokenUpdated(holdToken, expiresAt) {
    // Token confirmado pelo embed após updateHoldToken().
    salvarNoBackend(holdToken, expiresAt);
  },
  onHoldTokenExpired(holdToken, expiresAt) {
    // O mapa foi limpo. Remova o token persistido para a página poder iniciar uma sessão nova.
    avisarSessaoExpirada({ holdToken, expiresAt });
  },
}).render();
```

Após `onHoldTokenExpired`, descarte o chart e crie outro sem o token vencido. O embed inicia uma sessão nova para essa instância. Não chame `updateHoldToken()` para recuperar um chart expirado.

---

## Referência rápida de métodos

```js
chart.render()                          // monta o iframe
chart.destroy()                        // remove o iframe e listeners

await chart.ensureValidHoldToken()     // valida o token; não cria nem renova
chart.updateHoldToken(token, expiresAt) // sincroniza token fornecido pelo integrador

await chart.getBuilder()               // GET /api/render-map/builder
await chart.getInventory()             // GET /api/render-map/inventory
await chart.holdByLabel('A-1')          // POST /api/A-1/hold; fluxo direto, sem sincronizar o mapa
await chart.releaseByLabel('A-1')       // POST /api/A-1/release; fluxo direto, sem sincronizar o mapa

chart.setSelectedObjects(['A-1', 'A-2']) // seleciona por labels públicos do mapa
chart.holdCreated(token, expiresAt)    // notifica o iframe de um hold externo
chart.releaseHold()                    // libera o hold atual no iframe
chart.updateHoldToken(token, expiresAt) // atualiza token enquanto a sessão atual está ativa
chart.requestState()                   // solicita snapshot do estado atual
chart.setPricing(rules)                // atualiza pricing em tempo real
```

---

## Referência de tipos

```ts
type SeatingChartConfig = {
  divId: string;
  workspaceKey: string;
  event: string;                        // ID do evento
  simplified?: boolean;                 // padrão: false
  environment?: 'production' | 'sandbox'; // declarado no tipo, mas não altera o host usado
  holdToken?: string;
  holdTokenExpiresAt?: string | null;
  pricing?: PricingRule[];
  height?: number | string;             // padrão: 600px
  width?: number | string;              // padrão: 100%
  onReady?: (eventId: string, objects: MapObject[]) => void;
  onSelectionChanged?: (items: MapObject[]) => void;
  onObjectClicked?: (objectType: string, object: MapObject) => void;
  onCategoryChanged?: (categoryKey: string | null, categoryLabel: string | null) => void;
  onViewChanged?: (zoom: number, position: { x: number; y: number }) => void;
  onHoldCreated?: (holdToken: string, expiresAt: string | null, items: MapObject[]) => void;
  onHoldReleased?: (items: MapObject[]) => void;
  onState?: (state: SessionState) => void;
  onHoldTokenCreated?: (holdToken: string, expiresAt: string) => void;
  onHoldTokenUpdated?: (holdToken: string | null, expiresAt: string | null) => void;
  onHoldTokenExpired?: (holdToken: string | null, expiresAt: string | null) => void;
  onError?: (action: string, message: string) => void;
};

type SessionState = {
  eventId: string;
  selectedItems: MapObject[]; // lugares selecionados com label, categoria e pricing quando disponível
  holdToken: string | null;   // token canônico da sessão/hold
  expiresAt: string | null;
};

// Assento, lugar de mesa, mesa ou área (camarote é área)
`onCategoryChanged` recebe a chave e a label da categoria ativa. Ao selecionar “Todos”, ambos os valores são `null`.

```js
onCategoryChanged(categoryKey, categoryLabel) {
  console.log({ categoryKey, categoryLabel });
  // Ex.: { categoryKey: '3', categoryLabel: 'Mesa' }
  // Em “Todos”: { categoryKey: null, categoryLabel: null }
}
```

type MapObject = {
  label: string;              // definido no Builder, único no mapa
  categoryKey: string | null; // chave da categoria definida no Builder
  categoryLabel: string | null;
  ticketType?: TicketType | null; // tipo de ingresso escolhido para este lugar
};

type PricingRule = {
  categoryKey: string;    // key da categoria definida no Builder
  ticketTypes: TicketType[];
};

type TicketType = {
  id: string;
  label: string;
  color?: string | null;
  price?: number | null;
  currency?: string | null;
};

type InventoryStatusResponse = {
  label: string;
  status: 'available' | 'held' | string;
  created?: boolean;
};

```
