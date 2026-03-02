export default class RealtimeEmitter {
    constructor() {
        this.listeners = new Map();
    }

    on(eventName, handler) {
        if (typeof handler !== 'function' || typeof eventName !== 'string' || eventName === '') {
            return () => {};
        }

        const bucket = this.listeners.get(eventName) || new Set();
        bucket.add(handler);
        this.listeners.set(eventName, bucket);

        return () => this.off(eventName, handler);
    }

    off(eventName, handler) {
        const bucket = this.listeners.get(eventName);
        if (!bucket) {
            return;
        }

        bucket.delete(handler);

        if (bucket.size === 0) {
            this.listeners.delete(eventName);
        }
    }

    emit(eventName, payload) {
        const bucket = this.listeners.get(eventName);
        if (!bucket || bucket.size === 0) {
            return;
        }

        bucket.forEach((handler) => {
            try {
                handler(payload);
            } catch (_) {
            }
        });
    }
}
