import {parseCsv} from '../util/object.util';

function normalizePublication(channel, publication) {
    const data = publication?.data ?? publication;

    return {
        type: data?.type || 'publication',
        channel,
        data,
        raw: publication,
        transport: 'centrifugo',
    };
}

export default class CentrifugoAdapter {
    constructor(options, callbacks) {
        this.options = options || {};
        this.callbacks = callbacks || {};

        this.centrifuge = null;
        this.subscriptions = [];
    }

    connect() {
        const url = this.options?.url;
        if (!url) {
            return Promise.reject(new Error('Centrifugo URL is missing'));
        }

        if (!window?.Centrifuge) {
            return Promise.reject(new Error('window.Centrifuge SDK is not available'));
        }

        this._emitState('connecting');

        return this._resolveToken().then((token) => {
            const config = Object.assign({}, this.options?.config || {});
            if (token) {
                config.token = token;
            }

            this.centrifuge = new window.Centrifuge(url, config);

            this.centrifuge.on('connecting', (ctx) => {
                this._emitState('connecting', ctx);
            });

            this.centrifuge.on('connected', (ctx) => {
                this._emitState('connected', ctx);
            });

            this.centrifuge.on('disconnected', (ctx) => {
                this._emitState('disconnected', ctx);
            });

            this.centrifuge.on('error', (ctx) => {
                const error = new Error(ctx?.message || 'Centrifugo error');
                this._emitState('error', ctx);
                this._emitError(error, ctx);
            });

            parseCsv(this.options?.channels).forEach((channel) => {
                const subscriptionConfig = Object.assign({}, this.options?.subscriptionConfig || {});
                const subscription = this.centrifuge.newSubscription(channel, subscriptionConfig);

                subscription.on('subscribing', (ctx) => {
                    this._emitState('subscribing', {channel, detail: ctx});
                });

                subscription.on('subscribed', (ctx) => {
                    this._emitState('subscribed', {channel, detail: ctx});
                });

                subscription.on('publication', (ctx) => {
                    this._emitMessage(normalizePublication(channel, ctx));
                });

                subscription.on('error', (ctx) => {
                    const error = new Error(ctx?.message || `Centrifugo subscription error (${channel})`);
                    this._emitError(error, ctx);
                });

                subscription.subscribe();
                this.subscriptions.push(subscription);
            });

            this.centrifuge.connect();
        }).catch((error) => {
            this._emitState('error', error);
            this._emitError(error);
            return Promise.reject(error);
        });
    }

    disconnect() {
        this.subscriptions.forEach((subscription) => {
            try {
                subscription.unsubscribe();
            } catch (_) {
            }
        });

        this.subscriptions = [];

        if (this.centrifuge) {
            try {
                this.centrifuge.disconnect();
            } catch (_) {
            }
        }

        this.centrifuge = null;
        this._emitState('disconnected');
    }

    _resolveToken() {
        if (this.options?.token) {
            return Promise.resolve(this.options.token);
        }

        const tokenEndpoint = this.options?.tokenEndpoint;
        if (!tokenEndpoint) {
            return Promise.resolve('');
        }

        const requestOptions = Object.assign({
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {
                'X-Requested-With': 'XMLHttpRequest',
            },
        }, this.options?.tokenRequestOptions || {});

        return fetch(tokenEndpoint, requestOptions)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Failed to load Centrifugo token (${response.status})`);
                }

                return response.json();
            })
            .then((payload) => {
                if (!payload?.token) {
                    throw new Error('Centrifugo token response does not contain token');
                }

                return String(payload.token);
            });
    }

    _emitMessage(envelope) {
        if (typeof this.callbacks?.onMessage === 'function') {
            this.callbacks.onMessage(envelope);
        }
    }

    _emitState(state, detail) {
        if (typeof this.callbacks?.onStateChange === 'function') {
            this.callbacks.onStateChange(state, detail);
        }
    }

    _emitError(error, detail) {
        if (typeof this.callbacks?.onError === 'function') {
            this.callbacks.onError(error, detail);
        }
    }
}
