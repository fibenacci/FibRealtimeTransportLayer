import {parseCsv} from '../util/object.util';

function parseSsePayload(rawData) {
    if (typeof rawData !== 'string' || rawData === '') {
        return rawData;
    }

    try {
        return JSON.parse(rawData);
    } catch (_) {
        return rawData;
    }
}

export default class SseAdapter {
    constructor(options, callbacks) {
        this.options = options || {};
        this.callbacks = callbacks || {};
        this.eventSource = null;
        this.closed = false;
        this.boundCustomListeners = [];
    }

    connect() {
        const url = this.options?.url;

        if (!url) {
            return Promise.reject(new Error('SSE URL is missing'));
        }

        this.closed = false;

        return new Promise((resolve) => {
            const supportsEventSource = typeof window !== 'undefined' && typeof window.EventSource !== 'undefined';
            if (!supportsEventSource) {
                throw new Error('EventSource is not supported in this browser');
            }

            const withCredentials = Boolean(this.options?.withCredentials);
            this.eventSource = new window.EventSource(url, {withCredentials});

            this.eventSource.onopen = () => {
                this._emitState('connected');
                resolve();
            };

            this.eventSource.onmessage = (event) => {
                this._emitMessage({
                    type: 'message',
                    channel: null,
                    data: parseSsePayload(event?.data),
                    raw: event,
                    transport: 'sse',
                });
            };

            this.eventSource.onerror = (event) => {
                if (this.closed) {
                    return;
                }

                this._emitState('error', event);
                this._emitError(new Error('SSE connection error'), event);
            };

            parseCsv(this.options?.eventNames).forEach((eventName) => {
                const listener = (event) => {
                    const parsedData = parseSsePayload(event?.data);
                    const payloadType = parsedData?.type || eventName;

                    this._emitMessage({
                        type: payloadType,
                        channel: parsedData?.channel || null,
                        data: parsedData,
                        raw: event,
                        transport: 'sse',
                    });
                };

                this.eventSource.addEventListener(eventName, listener);
                this.boundCustomListeners.push({eventName, listener});
            });

            this._emitState('connecting');
        }).catch((error) => {
            this._emitState('error', error);
            this._emitError(error);
            return Promise.reject(error);
        });
    }

    disconnect() {
        this.closed = true;

        if (this.eventSource) {
            this.boundCustomListeners.forEach(({eventName, listener}) => {
                this.eventSource.removeEventListener(eventName, listener);
            });

            this.eventSource.close();
        }

        this.boundCustomListeners = [];
        this.eventSource = null;
        this._emitState('disconnected');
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
