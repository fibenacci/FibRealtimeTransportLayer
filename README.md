Achtung!!! AI Oneshot Prototype. Work in Progress

# FibRealtimeTransportLayer

Generischer, clientseitiger Realtime-Layer fuer Shopware Storefront.

Unterstuetzte Transport-Adapter:
- `centrifugo`
- `sse`
- `webhook-polling`

## Architektur auf einen Blick

- Globale Runtime: `window.FibRealtimeTransportLayer`
- Einheiten:
  - `createClient(options)`
  - `getClient(clientId)`
  - `destroyClient(clientId)`
  - `listClients()`
- Events:
  - `message` (alle Nachrichten)
  - `state` (`connecting`, `connected`, `disconnected`, `error`)
  - `error`
  - Optional DOM-Events via `CustomEvent`

Details siehe [concept.md](./concept.md).

## Installation

1. Plugin registrieren/aktivieren
```bash
bin/console plugin:refresh
bin/console plugin:install --activate FibRealtimeTransportLayer
```

2. Storefront Assets bauen
```bash
bin/build-storefront.sh
```

## Opt-in Bootstrap pro Seite/Feature

Der Transport-Layer wird nicht global ueber `layout/meta.html.twig` injiziert.
Du bindest Defaults nur dort ein, wo ein Realtime-Use-Case existiert.

Twig Include:

```twig
{% sw_include '@FibRealtimeTransportLayer/storefront/component/fib-realtime-transport-layer/bootstrap.html.twig' with {
    fibRealtimeTransportLayerOptions: {
        autoBootstrap: true,
        clientId: 'default',
        transport: 'sse',
        dispatchDomEvents: true,
        eventPrefix: 'fib-realtime',
        sse: {
            url: path('frontend.some.stream')
        }
    }
} %}
```

Wenn `autoBootstrap` aktiv ist, wird auf dieser Seite ein Default-Client erstellt.

## Nutzung in eigener Storefront-Logik

```js
const realtime = window.FibRealtimeTransportLayer;

const client = realtime.createClient({
    clientId: 'price-proposal',
    transport: 'sse',
    sse: {
        url: '/api/realtime/price-proposals/stream',
        eventNames: ['price.proposal.updated']
    },
    autoConnect: true,
    dispatchDomEvents: true,
    eventPrefix: 'fib-realtime'
});

client.on('message', (event) => {
    // event.type, event.channel, event.data
});

client.on('state', (state) => {
    // connecting / connected / disconnected / error
});
```

## Centrifugo Hinweise

Der Adapter erwartet ein verfuegbares `window.Centrifuge` SDK.
Das SDK kann projektseitig eingebunden werden (z. B. ueber eigenes Theme-Bundle oder externes Script).

Beispielkonfiguration:

```js
window.FibRealtimeTransportLayer.createClient({
    clientId: 'auction-live',
    transport: 'centrifugo',
    centrifugo: {
        url: 'wss://centrifugo.example/ws',
        tokenEndpoint: '/api/centrifugo/token',
        channels: ['auction.42', 'lot.991']
    },
    autoConnect: true
});
```

## Webhook-Polling Hinweise

Webhooks kommen nicht direkt im Browser an. Fuer Browser-Realtime muss ein Backend die Webhook-Events
in ein abrufbares Polling-Endpoint ueberfuehren. Erwartetes Response-Format:

```json
{
  "cursor": "next-offset-or-token",
  "events": [
    {"type": "inventory.changed", "channel": "product.1", "data": {"stock": 3}}
  ]
}
```

Alternativ werden auch einfache Array-Antworten akzeptiert.

## API Kurzreferenz

### Runtime
- `window.FibRealtimeTransportLayer.createClient(options)`
- `window.FibRealtimeTransportLayer.getClient(clientId = 'default')`
- `window.FibRealtimeTransportLayer.destroyClient(clientId)`
- `window.FibRealtimeTransportLayer.listClients()`

### Client
- `connect()`
- `disconnect()`
- `on(eventName, handler)`
- `off(eventName, handler)`
- `getState()`
- `getOptions()`
