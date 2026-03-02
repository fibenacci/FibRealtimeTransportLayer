import RealtimeClient from '../core/realtime-client';
import {defaultClientOptions} from '../core/default-options';
import {deepMerge} from '../util/object.util';

function dispatchDomEvent(eventPrefix, eventName, detail) {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
        return;
    }

    window.dispatchEvent(new CustomEvent(`${eventPrefix}:${eventName}`, {detail}));
}

function bindDomDispatch(client, options) {
    if (!options?.dispatchDomEvents) {
        return;
    }

    const eventPrefix = options?.eventPrefix || 'fib-realtime';

    client.on('message', (payload) => {
        dispatchDomEvent(eventPrefix, 'event', payload);

        if (payload?.type) {
            dispatchDomEvent(eventPrefix, payload.type, payload);
        }
    });

    client.on('state', (payload) => {
        dispatchDomEvent(eventPrefix, 'state', payload);
    });

    client.on('error', (payload) => {
        dispatchDomEvent(eventPrefix, 'error', payload);
    });
}

function toClientOptions(runtimeDefaults, rawOptions) {
    return deepMerge(
        deepMerge(defaultClientOptions, runtimeDefaults || {}),
        rawOptions || {}
    );
}

export function createFibRealtimeTransportLayerRuntime(rawDefaults) {
    const runtimeDefaults = toClientOptions({}, rawDefaults || {});
    const clients = new Map();

    const runtime = {
        __fibRealtimeTransportLayerVersion: '1.0.0',

        createClient(rawOptions) {
            const options = toClientOptions(runtimeDefaults, rawOptions || {});
            const clientId = String(options?.clientId || 'default');

            if (clients.has(clientId)) {
                clients.get(clientId).disconnect();
                clients.delete(clientId);
            }

            const client = new RealtimeClient(options);
            clients.set(clientId, client);
            bindDomDispatch(client, options);

            if (options?.autoConnect !== false) {
                client.connect().catch(() => {
                });
            }

            return client;
        },

        getClient(clientId = 'default') {
            return clients.get(String(clientId)) || null;
        },

        destroyClient(clientId = 'default') {
            const id = String(clientId);
            const client = clients.get(id);
            if (!client) {
                return false;
            }

            client.disconnect();
            clients.delete(id);

            return true;
        },

        listClients() {
            return Array.from(clients.keys());
        },

        defaults() {
            return runtimeDefaults;
        },
    };

    if (runtimeDefaults?.autoBootstrap) {
        runtime.createClient({
            clientId: runtimeDefaults?.clientId || 'default',
        });
    }

    return runtime;
}
