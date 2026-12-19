# @reserva-aqui/sdk

SDK para embedar o mapa de assentos Reserva Aqui em qualquer página web.

```bash
npm install @reserva-aqui/sdk
```

Via CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/@reserva-aqui/sdk/dist/reserva-aqui.umd.js"></script>
```

---

## Guia de integração

### Pré-requisitos — o que você precisa ter em mãos

| Dado | O que é | Exemplo |
|---|---|---|
| `workspaceKey` | Chave pública do workspace | `pub_abc123` |
| `event` | **ID numérico** do evento na tabela `events` | `"42"` |

O SDK já aponta para o servidor oficial `https://engine.reservaqui.io`; não é necessário configurar URL base na integração.

> **Atenção:** `event` deve ser o ID numérico (`42`), não um slug (`"meu-show"`) nem um UUID. Se passar errado, o backend rejeita todas as requisições com 4xx.

---

### Passo 1 — Renderizar o mapa

```html
<div id="seat-map"></div>

<script type="module">
import { SeatingChart } from '@reserva-aqui/sdk';

const chart = new SeatingChart({
  divId:        'seat-map',
  workspaceKey: 'pub_abc123',
  event:        'ID_DO_EVENTO',
  simplified:   true,           // false usa a apresentação normal

  // objects: [{ label, categoryKey, categoryLabel }] — tudo que ainda está disponível
  onReady(eventId, objects) {
    console.log('Mapa pronto', eventId, objects);
  },

  // items: [{ label: 'C-14', categoryKey: '1', categoryLabel: 'Fila C', ticketType: { id: 'meia', label: 'Meia', price: 60, currency: 'BRL' } }]
  onSelectionChanged(items) {
    console.log('Seleção atual:', items);
  },

  onError(action, message) {
    console.error('Erro Reserva Aqui:', action, message);
  },
}).render();
</script>
```

---

### Passo 2 — Fornecer o hold token

A sessão pertence ao integrador. Passe o token e, se souber, a validade dele na configuração:

```js
let chart;
function createChart() {
  const savedSession = JSON.parse(sessionStorage.getItem('reserva-aqui-session') || 'null');
  chart = new SeatingChart({
    divId: 'seat-map',
    workspaceKey: 'pub_abc123',
    event: '42',
    holdToken: savedSession?.holdToken,
    holdTokenExpiresAt: savedSession?.expiresAt,
    onHoldTokenCreated(holdToken, expiresAt) {
      sessionStorage.setItem('reserva-aqui-session', JSON.stringify({ holdToken, expiresAt }));
    },
    onHoldTokenExpired(expiredToken, expiresAt) {
      console.log('Token expirado', { expiredToken, expiresAt });
      sessionStorage.removeItem('reserva-aqui-session');
      // O mapa mostra a mensagem para o cliente atualizar a página.
      // No reload, sem o token vencido, o embed cria uma sessão nova.
    },
  }).render();
}
createChart();
```

Se quiser restaurar uma sessão em uma recarga normal da página, o integrador pode passar seu token salvo em `holdToken` e `holdTokenExpiresAt`. A recriação feita após expiração deve omitir esses dois valores.

O SDK e o embed não persistem nem renovam a sessão existente. Se a validade for conhecida, o SDK emite `onHoldTokenExpired` ao expirar. Se não for conhecida, o evento é emitido quando a API rejeitar o token. O embed limpa a seleção e mostra ao cliente que deve atualizar a página. No callback, o integrador deve apagar o token expirado da sessão persistida. Assim, ao atualizar a página, o mapa inicia sem o token antigo e o embed cria uma sessão nova. Se o token vencido continuar salvo e for repassado, a sessão expirará novamente.

O integrador também pode chamar `chart.createHoldToken()` ou `chart.refreshHoldToken()` explicitamente para pedir um token à API. Essas chamadas nunca são feitas automaticamente pelo SDK.

---

### Passo 3 — Fazer hold por label

```js
// label é o campo "label" do inventário (ex: "A-1", "Mesa 3")
// NÃO é o objectId do builder
const result = await chart.holdByLabel('A-1');
// result: { label: 'A-1', status: 'held', created: true }
```

Para liberar:

```js
await chart.releaseByLabel('A-1');
```

> **Como obter o label correto?** Chame `getInventory()` e use o campo `label` de cada item:

```js
const inventory = await chart.getInventory();
// inventory.items[n].label  ← use este valor no holdByLabel()
```

---

### Passo 4 — Receber o evento de hold criado

Quando o mapa interno cria um hold, o SDK dispara `onHoldCreated`:

```js
const chart = new SeatingChart({
  // ...
  onHoldCreated(holdToken, expiresAt, items) {
    // items também trazem ticketType quando multipricing está ativo
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ holdToken, items }),
    });
  },
}).render();
```

---

### Fluxo completo em código

```js
import { SeatingChart } from '@reserva-aqui/sdk';

const chart = new SeatingChart({
  divId:        'seat-map',
  workspaceKey: 'pub_abc123',
  event:        '42',

  onReady: () => console.log('Mapa pronto'),
  onError: (action, msg) => console.error(action, msg),
}).render();

// Quando o usuário clicar em "Reservar":
async function reservar(label) {
  try {
    await chart.ensureValidHoldToken();        // 1. valida token fornecido pelo integrador
    const result = await chart.holdByLabel(label); // 2. faz o hold
    console.log('Hold criado:', result);
  } catch (err) {
    console.error('Falha no hold:', err.status, err.code, err.message);
  }
}
```

---

## Headers enviados automaticamente

O SDK injeta esses headers em **todas** as requisições protegidas:

| Header | Valor |
|---|---|
| `X-SeatHold-Event-Id` | `config.event` (ID numérico) |
| `X-SeatHold-Public-Key` | `config.workspaceKey` |
| `X-SeatHold-Session-Token` | token fornecido pelo integrador |

Todas as requisições também enviam `credentials: 'include'` para suportar cookies CSRF em ambientes browser.

---

## Erros comuns e o que fazer

| Status | Código | Causa | Solução |
|---|---|---|---|
| 4xx | — | `event` não é numérico | Usar o ID numérico do evento, não slug |
| 401/403 | `invalid_or_expired_session_token` | Token expirou ou é inválido | Tratar `onHoldTokenExpired`, destruir o chart e criar uma instância nova sem o token vencido |
| 404 | — | Label errado no path | Confirmar que o label vem de `getInventory()`, não do objectId do builder |
| 419 | — | Cookie CSRF ausente | SDK já envia `credentials: 'include'` desde a v0.1.17 |
| 4xx | `workspace_key_required` | Header público ausente | Verificar que `workspaceKey` está correto |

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

`onHoldTokenCreated` ocorre quando o embed inicia uma sessão para um chart criado sem token ou após uma chamada explícita a `createHoldToken()`. `onHoldTokenUpdated` ocorre após chamada explícita a `refreshHoldToken()`:

```js
const chart = new SeatingChart({
  // ...
  onHoldTokenCreated(holdToken, expiresAt) {
    // Token criado no início de um chart sem token, ou após createHoldToken().
    salvarNoBackend(holdToken, expiresAt);
  },
  onHoldTokenUpdated(holdToken, expiresAt) {
    // Token retornado após uma chamada explícita a refreshHoldToken().
    salvarNoBackend(holdToken, expiresAt);
  },
  onHoldTokenExpired(holdToken, expiresAt) {
    // O mapa foi limpo e aguarda um token novo do integrador.
    avisarSessaoExpirada({ holdToken, expiresAt });
  },
}).render();
```

Após `onHoldTokenExpired`, descarte o chart e crie outro sem o token vencido. O embed inicia uma sessão nova para essa instância. Não chame `updateHoldToken()` para recuperar um chart expirado.

---

## Referência rápida de métodos

```js
chart.render()                         // monta o iframe
chart.destroy()                        // remove o iframe e listeners

await chart.createHoldToken()          // cria o token usado pela sessão/hold
await chart.refreshHoldToken()         // força renovação imediata
await chart.ensureValidHoldToken()     // valida o token; não cria nem renova

await chart.getBuilder()               // GET /api/render-map/builder
await chart.getInventory()             // GET /api/render-map/inventory
await chart.holdByLabel('A-1')         // POST /api/A-1/hold
await chart.releaseByLabel('A-1')      // POST /api/A-1/release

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
  environment?: 'production' | 'sandbox';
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
  onHoldCreated?: (holdToken, expiresAt, items: MapObject[]) => void;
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

type HoldTokenResponse = {
  holdToken: string;
  expiresAt: string;
};
```
