import RealtimeEmitter from './realtime-emitter';
import {defaultClientOptions} from './default-options';
import {deepMerge} from '../util/object.util';

const adapterLoaders = {
    sse: () => import('../adapter/sse.adapter').then((module) => module.default),
    centrifugo: () => import('../adapter/centrifugo.adapter').then((module) => module.default),
    'webhook-polling': () => import('../adapter/webhook-polling.adapter').then((module) => module.default),
};

export default class RealtimeClient {
    constructor(options) {
        this.options = deepMerge(defaultClientOptions, options || {});
        this.emitter = new RealtimeEmitter();

        this.transport = this.options?.transport || 'sse';
        this.state = 'idle';
        this.adapter = null;
    }

    connect() {
        if (this.adapter) {
            return Promise.resolve(this);
        }

        const loader = adapterLoaders[this.transport];
        if (typeof loader !== 'function') {
            const error = new Error(`Unknown realtime transport: ${this.transport}`);
            this._setState('error', error);
            this.emitter.emit('error', error);

            return Promise.reject(error);
        }

        return Promise.resolve()
            .then(() => loader())
            .then((AdapterClass) => {
                this.adapter = new AdapterClass(this.options?.[this.transportKey()] || this.options, {
                    onMessage: (envelope) => this._handleMessage(envelope),
                    onStateChange: (state, detail) => this._setState(state, detail),
                    onError: (error, detail) => this._handleError(error, detail),
                });
            })
            .then(() => this.adapter.connect())
            .then(() => this)
            .catch((error) => {
                this.adapter = null;
                this._setState('error', error);
                this.emitter.emit('error', error);

                return Promise.reject(error);
            });
    }

    disconnect() {
        if (!this.adapter) {
            return;
        }

        this.adapter.disconnect();
        this.adapter = null;
        this._setState('disconnected');
    }

    on(eventName, handler) {
        return this.emitter.on(eventName, handler);
    }

    off(eventName, handler) {
        this.emitter.off(eventName, handler);
    }

    getState() {
        return this.state;
    }

    getOptions() {
        return this.options;
    }

    transportKey() {
        if (this.transport === 'webhook-polling') {
            return 'webhookPolling';
        }

        return this.transport;
    }

    _handleMessage(envelope) {
        const normalized = Object.assign({
            type: 'message',
            channel: null,
            data: null,
            transport: this.transport,
            receivedAt: new Date().toISOString(),
        }, envelope || {});

        this.emitter.emit('message', normalized);
        this.emitter.emit(normalized.type, normalized);
    }

    _setState(state, detail) {
        this.state = state;
        this.emitter.emit('state', {
            state,
            detail: detail || null,
            transport: this.transport,
            timestamp: new Date().toISOString(),
        });
    }

    _handleError(error, detail) {
        this.emitter.emit('error', {
            error,
            detail: detail || null,
            transport: this.transport,
            timestamp: new Date().toISOString(),
        });
    }
}
