const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function deepMerge(target, source) {
    const output = isObject(target) ? Object.assign({}, target) : {};

    if (!isObject(source)) {
        return output;
    }

    Object.keys(source).forEach((key) => {
        const sourceValue = source[key];
        const targetValue = output[key];

        if (Array.isArray(sourceValue)) {
            output[key] = sourceValue.slice();
            return;
        }

        if (isObject(sourceValue)) {
            output[key] = deepMerge(isObject(targetValue) ? targetValue : {}, sourceValue);
            return;
        }

        output[key] = sourceValue;
    });

    return output;
}

export function parseCsv(value) {
    if (Array.isArray(value)) {
        return value.map((item) => String(item).trim()).filter((item) => item !== '');
    }

    if (typeof value !== 'string' || value.trim() === '') {
        return [];
    }

    return value
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== '');
}
