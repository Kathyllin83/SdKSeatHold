# @reserva-aqui/sdk

SDK para embedar o mapa de assentos Reserva Aqui em qualquer página web.

```bash
npm install @reserva-aqui/sdk
```

Via CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/@reserva-aqui/sdk/dist/reserva-aqui.umd.js"></script>
```

Sem bundler, o arquivo UMD disponibiliza a classe como `ReservaAqui.ReservaAqui`; `ReservaAqui.SeatingChart` continua disponível como alias de compatibilidade. Com npm, importe `ReservaAqui` como nos exemplos abaixo.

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
import { ReservaAqui } from '@reserva-aqui/sdk';

const chart = new ReservaAqui({
  divId: 'seat-map',
  workspaceKey: PUBLIC_KEY,
  event: EVENT_ID,
}).render();
```

`PUBLIC_KEY` e `EVENT_ID` são valores da sua integração. O elemento com o ID `seat-map` deve existir antes de chamar `render()`. O mapa cria sua própria sessão ao iniciar sem `holdToken`.

### 2. Sessão do comprador: hold token

O hold token (chamado de session token pela API) identifica a sessão e os lugares mantidos por ela. A opção `holdToken` é opcional:

- Na primeira abertura, omita `holdToken`. O mapa cria a sessão e entrega o token e a validade pelo callback opcional `onHoldTokenCreated`.
- Para continuar a mesma sessão depois de recriar o mapa, passe o token recebido em `holdToken` e sua validade em `holdTokenExpiresAt`.
- Se o token expirar, `onHoldTokenExpired` avisa. Descarte esse valor; para iniciar uma sessão nova, crie o mapa sem o token vencido.

O SDK não persiste nem renova o token. Se a integração precisar reutilizar a sessão depois que a instância terminar, ela deve guardar o valor recebido e fornecê-lo novamente. O endpoint `/session-tokens` não precisa ser chamado pelo backend no fluxo padrão do SDK.

### 3. Seleção e holds

No uso normal, o próprio mapa cria holds quando a pessoa seleciona lugares e libera os que ela remove. Não chame `holdByLabel()` em paralelo com essa seleção.

- `onSelectionChanged(items)` informa a seleção visual. Ela não confirma que o hold terminou.
- `onHoldCreated(holdToken, expiresAt, items)` informa que os holds foram processados. `items` é a seleção mantida e inclui as labels públicas dos lugares.
- `onHoldReleased(items)` informa os lugares que foram liberados.
- `onReady(eventId, objects)` informa os objetos disponíveis. Use `object.label` nas operações de API. `getInventory()` retorna dados de disponibilidade e não uma lista `items`.

### 4. Confirmação da venda

Depois da aprovação da compra, seu backend confirma as labels mantidas por `POST /api/book`, usando a private key e o mesmo hold token no header `X-Reservaqui-Session-Token`. A resposta `204 No Content` confirma a reserva; `409` indica que algum lugar não pode ser confirmado. A private key deve ficar somente no backend. Consulte [Operações privadas na API](https://engine.reservaqui.io/docs#api-admin) para headers, body, respostas e erros.

Se a pessoa sair sem concluir, os holds expiram com a sessão e são liberados automaticamente. Não é necessário chamar release ao sair da página.

### 5. Métodos que fazem chamadas diretas

`getBuilder()`, `getInventory()`, `holdByLabel()` e `releaseByLabel()` retornam Promise. Aguarde o callback `onHoldTokenCreated` na primeira abertura antes de usá-los; se a instância recebeu `holdToken`, ela já conhece o token. A seleção normal do mapa já cria os holds. Use os métodos diretos de hold e release somente quando a integração não usar a seleção visual.

Quando uma Promise falha, o SDK a rejeita com `ReservaAquiApiError`, contendo `message`, `status` HTTP e `payload` com o corpo recebido. O código estável da API fica em `payload.error`. `onError(action, message)` também é chamado, mas não contém status nem corpo; use-o para registro geral e trate os detalhes pela Promise.

> **Eventos TIMED:** `ReservaAqui` não recebe `starts_at`. Ele não pode carregar ou criar holds para a janela de um evento TIMED. Para esse caso, use uma integração própria com as rotas `/timed` da API e envie `starts_at` em UTC.
## Multiprice (opcional)

```js
const chart = new ReservaAqui({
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

## Referência de métodos

Todos os métodos abaixo pertencem à instância criada com `new ReservaAqui(config)`. Callbacks e propriedades opcionais não precisam ser informados se a integração não os utilizar.

`SeatingChart` e `SeatingChartConfig` continuam exportados como aliases para manter compatibilidade com integrações existentes. Para código novo, use `ReservaAqui` e `ReservaAquiConfig`.

| Método | O que passar | O que faz | Retorno e observações |
|---|---|---|---|
| `render()` | Nenhum parâmetro. | Insere o iframe no elemento informado por `divId` e inicia a comunicação com o mapa. | Retorna a própria instância. Lança `Error` se o elemento não existir na página. |
| `destroy()` | Nenhum parâmetro. | Remove o iframe e o listener de mensagens. | Não retorna valor nem encerra a sessão ou libera holds. |
| `setSelectedObjects(labels)` | `labels`: lista de labels públicas, como `['A-1', 'A-2']`. | Pede ao mapa que selecione os lugares; o embed processa os holds da seleção. | Não retorna valor. A conclusão é comunicada pelos callbacks. |
| `holdCreated(holdToken, expiresAt)` | Token da sessão e expiração ISO 8601 ou `null`. | Informa ao mapa que um hold foi criado por fora do SDK. Não cria o hold na API. | Não retorna valor. Não combine com a seleção normal do mapa para o mesmo lugar. |
| `releaseHold()` | Nenhum parâmetro. | Pede ao mapa que libere a seleção atual antes do vencimento. | Não retorna valor. Sair da página não exige esta chamada. |
| `updateHoldToken(holdToken, expiresAt?)` | Novo token e expiração ISO 8601, `null` ou omitida. | Atualiza o token na instância atual e sincroniza com o mapa. Não gera nem renova token. | Não retorna valor. Se trocar o token sem passar expiração, a anterior é removida. Se a instância expirou, chama `onError` e não atualiza. |
| `requestState()` | Nenhum parâmetro. | Solicita ao mapa a seleção e a sessão atuais. | Não retorna o estado diretamente; ele chega no callback `onState`. Chame após `onReady`. |
| `setPricing(rules)` | Lista de regras com `categoryKey` e `ticketTypes`. | Envia ou atualiza os preços por categoria. A chave deve ser igual à do Builder. | Não retorna valor. |
| `ensureValidHoldToken()` | Nenhum parâmetro. | Confere se existe token na instância e se a validade informada já passou. Não gera, busca ou renova token. | Promise com `{ holdToken, expiresAt }`. Rejeita se o token estiver ausente ou vencido. |
| `getBuilder<T>()` | Nenhum parâmetro. | Busca os dados publicados do mapa. | Promise com `{ builder: ... }`. Exige token na instância. |
| `getInventory<T>()` | Nenhum parâmetro. | Busca a disponibilidade da sessão. | Promise com `unavailable_labels`, `held_by_session_labels` e outros campos de disponibilidade. Não retorna uma lista `items` e não aceita `starts_at`. |
| `holdByLabel(label)` | `label`: label pública do lugar, igual a `MapObject.label`. | Cria um hold pela API, sem alterar a seleção visual do mapa. | Promise com `label`, `status` e `created` quando aplicável. Use fora da seleção interativa; não suporta evento TIMED. |
| `releaseByLabel(label)` | `label`: label pública do lugar, igual a `MapObject.label`. | Libera pela API, sem alterar a seleção visual do mapa. | Promise com `label` e `status`. Use fora da seleção interativa; não suporta evento TIMED. |

As chamadas que retornam Promise rejeitam com um erro que expõe `message`, `status` HTTP e `payload` com o corpo recebido. O código estável da API fica em `payload.error`. `onError(action, message)` também é chamado, mas recebe somente ação e mensagem.

## Configuração e callbacks

| Configuração | Obrigatória? | Tipo e função |
|---|---|---|
| `divId` | Sim | `string`: ID do elemento HTML onde o iframe será inserido. |
| `workspaceKey` | Sim | `string`: Public key em Dashboard > Configurações > Chaves de integração. |
| `event` | Sim | `string`: ID numérico do evento. |
| `holdToken` | Não | `string`: token recebido anteriormente em `onHoldTokenCreated`; omita para iniciar uma sessão nova. |
| `holdTokenExpiresAt` | Não | `string` ISO 8601 ou `null`: validade do token fornecido. |
| `simplified` | Não | `boolean`, padrão `false`: apresentação simplificada do mapa. |
| `pricing` | Não | `PricingRule[]`: tipos de ingresso associados às chaves de categoria. |
| `height`, `width` | Não | `number` ou `string`; padrões `600px` e `100%`. Números são interpretados como pixels. |

Todos os callbacks são opcionais e são configurados junto com as opções acima.

| Callback | Dados recebidos e quando ocorre |
|---|---|
| `onReady(eventId, objects)` | ID do evento e objetos disponíveis quando o mapa termina de carregar. |
| `onSelectionChanged(items)` | Seleção visual atual. Não confirma que o hold terminou. |
| `onObjectClicked(objectType, object)` | Tipo do objeto clicado e seus dados `MapObject`. |
| `onCategoryChanged(categoryKey, categoryLabel)` | Categoria selecionada; ambos são `null` quando não há categoria ativa. |
| `onViewChanged(zoom, position)` | Nível de zoom e posição `{ x, y }` do mapa. |
| `onHoldCreated(holdToken, expiresAt, items)` | Token, expiração e seleção que ficou mantida depois do processamento do hold. |
| `onHoldReleased(items)` | Objetos que acabaram de ser liberados. |
| `onState(state)` | Retrato devolvido depois de `requestState()`: `eventId`, `selectedItems`, `holdToken` e `expiresAt`. |
| `onHoldTokenCreated(holdToken, expiresAt)` | Token e validade criados pelo embed quando a instância começa sem token. |
| `onHoldTokenUpdated(holdToken, expiresAt)` | Confirmação de uma alteração feita via `updateHoldToken()`. |
| `onHoldTokenExpired(holdToken, expiresAt)` | Avisa uma vez que o token expirou. Descarte-o antes de iniciar uma nova sessão. |
| `onError(action, message)` | Ação e mensagem para erros do mapa e das chamadas diretas. Não inclui status HTTP nem corpo da API. |

`MapObject` contém `label`, `categoryKey`, `categoryLabel` e, quando houver preço por categoria, `ticketType`. `SessionState.selectedItems` é uma lista de `MapObject`. Uma regra de preço contém a chave exata da categoria do Builder e uma lista de tipos de ingresso; cada tipo exige `id` e `label`, enquanto `color`, `price` e `currency` são opcionais.
