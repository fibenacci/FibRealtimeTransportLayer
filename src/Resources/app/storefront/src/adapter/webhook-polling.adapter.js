function normalizeIncomingEvents(payload) {
    if (Array.isArray(payload)) {
        return {
            cursor: null,
            events: payload,
        };
    }

    if (Array.isArray(payload?.events)) {
        return {
            cursor: payload?.cursor ?? null,
            events: payload.events,
        };
    }

    if (Array.isArray(payload?.data)) {
        return {
            cursor: payload?.cursor ?? null,
            events: payload.data,
        };
    }

    return {
        cursor: payload?.cursor ?? null,
        events: [],
    };
}

function toEnvelope(event, transport) {
    if (event && typeof event === 'object') {
        return {
            type: event?.type || 'message',
            channel: event?.channel || null,
            data: event?.data ?? event,
            raw: event,
            transport,
        };
    }

    return {
        type: 'message',
        channel: null,
        data: event,
        raw: event,
        transport,
    };
}

export default class WebhookPollingAdapter {
    constructor(options, callbacks) {
        this.options = options || {};
        this.callbacks = callbacks || {};

        this.stopped = true;
        this.timer = null;
        this.cursor = this.options?.cursor ?? null;
        this.errorCount = 0;
        this.sequence = 0;
        this.latestAppliedSequence = 0;
    }

    connect() {
        const url = this.options?.url;

        if (!url) {
            return Promise.reject(new Error('Webhook polling URL is missing'));
        }

        this.stopped = false;
        this._emitState('connecting');

        return this._pollNow();
    }

    disconnect() {
        this.stopped = true;

        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = null;
        }

        this._emitState('disconnected');
    }

    _pollNow() {
        if (this.stopped) {
            return Promise.resolve();
        }

        this.sequence += 1;
        const sequence = this.sequence;

        return this._requestEvents()
            .then((payload) => {
                if (this.stopped || sequence < this.latestAppliedSequence) {
                    return;
                }

                this.latestAppliedSequence = sequence;
                this.errorCount = 0;
                this._emitState('connected');

                const normalized = normalizeIncomingEvents(payload);
                if (normalized.cursor !== null && normalized.cursor !== undefined) {
                    this.cursor = normalized.cursor;
                }

                normalized.events.forEach((event) => {
                    this._emitMessage(toEnvelope(event, 'webhook-polling'));
                });

                this._schedule(this._intervalMs());
            })
            .catch((error) => {
                if (this.stopped) {
                    return;
                }

                this.errorCount += 1;
                this._emitState('error', error);
                this._emitError(error);
                this._schedule(this._backoffMs());
            });
    }

    _requestEvents() {
        const method = String(this.options?.method || 'GET').toUpperCase();
        const baseUrl = this.options?.url;
        const headers = Object.assign({}, this.options?.headers || {});
        const requestOptions = {
            method,
            headers,
            cache: 'no-store',
            credentials: this.options?.withCredentials === false ? 'omit' : 'same-origin',
        };

        let requestUrl = baseUrl;

        if (method === 'GET') {
            if (this.cursor !== null && this.cursor !== undefined && this.cursor !== '') {
                const separator = baseUrl.includes('?') ? '&' : '?';
                requestUrl = `${baseUrl}${separator}${encodeURIComponent(this.options?.cursorParam || 'cursor')}=${encodeURIComponent(this.cursor)}`;
            }
        } else {
            headers['Content-Type'] = headers['Content-Type'] || 'application/json';
            requestOptions.body = JSON.stringify({
                cursor: this.cursor,
                payload: this.options?.body ?? null,
            });
        }

        const timeoutMs = Math.max(1000, Number(this.options?.requestTimeoutMs) || 5000);
        const supportsAbort = typeof AbortController !== 'undefined';

        if (!supportsAbort) {
            return fetch(requestUrl, requestOptions).then((response) => {
                if (!response.ok) {
                    throw new Error(`Webhook polling failed with status ${response.status}`);
                }

                return response.json();
            });
        }

        const controller = new AbortController();
        requestOptions.signal = controller.signal;

        const timeoutTimer = window.setTimeout(() => {
            controller.abort();
        }, timeoutMs);

        return fetch(requestUrl, requestOptions)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Webhook polling failed with status ${response.status}`);
                }

                return response.json();
            })
            .finally(() => {
                window.clearTimeout(timeoutTimer);
            });
    }

    _schedule(delayMs) {
        if (this.stopped) {
            return;
        }

        if (this.timer) {
            window.clearTimeout(this.timer);
        }

        this.timer = window.setTimeout(() => {
            this.timer = null;
            this._pollNow();
        }, Math.max(250, Number(delayMs) || 250));
    }

    _intervalMs() {
        return Math.max(500, Number(this.options?.intervalMs) || 3000);
    }

    _backoffMs() {
        const intervalMs = this._intervalMs();
        const maxBackoffMs = Math.max(intervalMs, Number(this.options?.maxBackoffMs) || 60000);
        const factor = Math.min(Math.max(this.errorCount, 1), 6);

        return Math.min(maxBackoffMs, intervalMs * Math.pow(2, factor - 1));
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
