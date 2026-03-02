import {createFibRealtimeTransportLayerRuntime} from './bootstrap/fib-realtime-transport-layer.bootstrap';

const existingRuntime = window.FibRealtimeTransportLayer;
const currentDefaults = window.fibRealtimeTransportLayerDefaults || {};

if (!existingRuntime || !existingRuntime.__fibRealtimeTransportLayerVersion) {
    let runtime = null;
    const ensureRuntime = () => {
        if (!runtime) {
            runtime = createFibRealtimeTransportLayerRuntime(currentDefaults);
        }

        return runtime;
    };

    window.FibRealtimeTransportLayer = {
        createClient(options) {
            return ensureRuntime().createClient(options);
        },

        getClient(clientId = 'default') {
            return ensureRuntime().getClient(clientId);
        },

        destroyClient(clientId = 'default') {
            return ensureRuntime().destroyClient(clientId);
        },

        listClients() {
            return ensureRuntime().listClients();
        },

        defaults() {
            return ensureRuntime().defaults();
        },
    };

    Object.defineProperty(window.FibRealtimeTransportLayer, '__fibRealtimeTransportLayerVersion', {
        configurable: false,
        enumerable: true,
        writable: false,
        value: '1.0.0',
    });

} else if (typeof existingRuntime.createClient === 'function' && currentDefaults?.autoBootstrap) {
    const hasDefaultClient = existingRuntime.getClient && existingRuntime.getClient('default');

    if (!hasDefaultClient) {
        existingRuntime.createClient(currentDefaults);
    }
}
