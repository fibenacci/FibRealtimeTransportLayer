# FibRealtimeTransportLayer Konzept

## Ziel

`FibRealtimeTransportLayer` stellt im Shopware-Storefront einen generischen, wiederverwendbaren Realtime-Layer bereit.
Der Layer ist bewusst anwendungsneutral und kann von beliebigen Features (Bids, Lagerstatus,
Notifications, Live-Preise, Chat-Indikatoren, etc.) verwendet werden.

## Kernprinzipien

1. Transport entkoppeln
- Fachlogik konsumiert nur normalisierte Events.
- Transport kann pro Use-Case gewechselt werden (`centrifugo`, `sse`, `webhook-polling`).

2. Einheitliches Event-Modell
- Jeder Adapter liefert ein gemeinsames Envelope-Format (`type`, `channel`, `data`, `transport`, `receivedAt`).
- Konsumenten abonnieren Events über eine stabile JS-API, nicht direkt über Transport-Details.

3. Reconnect und Betriebsstabilität
- Adapter kapseln Reconnect-/Polling-Verhalten.
- Fehler und Zustände (`connecting`, `connected`, `disconnected`, `error`) werden einheitlich propagiert.

4. Shopware-konforme Integration
- Plugin liefert Storefront-Bundle + opt-in Twig-Bootstrap fuer page-/feature-spezifische Aktivierung.
- Konfiguration ist rein entwicklerseitig (Twig/JS), ohne Plugin-System-Config.
- Nutzung bleibt weiterhin manuell in Twig/JS moeglich.

## Architektur

- Runtime API: `window.FibRealtimeTransportLayer`
- Core:
  - `RealtimeClient`: Lifecycle + Adapter-Orchestrierung
  - `RealtimeEmitter`: Event-Subscription
- Adapter:
  - `CentrifugoAdapter`: nutzt globales `window.Centrifuge` SDK (wenn vorhanden)
  - `SseAdapter`: nutzt `EventSource`
  - `WebhookPollingAdapter`: pollt generisches JSON-Endpoint (z. B. Webhook-Relay)
- Bootstrap:
  - Erzeugt optional einen Default-Client auf Basis von `window.fibRealtimeTransportLayerDefaults`
  - Exponiert `createClient`, `getClient`, `destroyClient`, `listClients`

## Normiertes Event-Envelope

```json
{
  "type": "price.changed",
  "channel": "product.123",
  "data": {"gross": 129.99},
  "transport": "sse",
  "receivedAt": "2026-03-01T10:00:00.000Z"
}
```

## Betriebsmodi

1. Centrifugo-first
- Für bidirektionale, stark interaktive Flows mit hoher Eventrate.
- Auth über statisches Token oder Token-Endpoint.

2. SSE
- Für serverseitig push-lastige, unidirektionale Streams.
- Geringerer Komplexitätsgrad als WebSocket.

3. Webhook-Polling
- Für Umgebungen, in denen Events per Webhook gesammelt und browserseitig abgeholt werden.
- Gute Brücke zwischen Backend-Webhooks und Frontend-Realtime.

## Sicherheits- und Architekturhinweise

- Browser empfängt keine Webhooks direkt; dafür braucht es ein Backend-Relay oder Event-Store.
- Secrets niemals im Frontend hinterlegen (Centrifugo-JWT serverseitig ausstellen).
- Domainregeln bleiben serverseitig; Realtime im Frontend ist nur Darstellung/Interaktion.

## Typischer Rollout

1. Plugin installieren/aktivieren.
2. Storefront-Bundle bauen.
3. Defaults/Client pro Feature in Twig/JS setzen.
4. Erstes Feature auf `window.FibRealtimeTransportLayer` aufsetzen.
5. Adapter je nach Use-Case wählen und feintunen.
