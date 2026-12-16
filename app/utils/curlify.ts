import type { HttpsFormDataParam, HttpsRequestOptions } from '@nativescript-community/https/request';

function shellEscape(value: any): string {
    if (value === undefined || value === null) return "''";
    const str = String(value);
    // replace single quote by: '"'"' -> safe inside single quoted string in shell
    return `'${str.replace(/'/g, "'\"'\"'")}'`;
}

function buildQueryString(params: Record<string, any> | undefined): string {
    if (!params) return '';
    const parts: string[] = [];
    for (const key of Object.keys(params)) {
        const value = params[key];
        if (value === undefined || value === null) continue;
        if (Array.isArray(value)) {
            for (const item of value) {
                parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`);
            }
        } else if (typeof value === 'object') {
            parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(JSON.stringify(value))}`);
        } else {
            parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
        }
    }
    return parts.length ? `?${parts.join('&')}` : '';
}

function getFilePath(file: { path?: string; nativePath?: string }): string {
    return file.path || file.nativePath || '';
}

function formParamToCurl(part: HttpsFormDataParam): string {
    const name = part.parameterName;
    const data = part.data;
    // File
    if (data && typeof data === 'object' && 'path' in data) {
        let field = `${name}=@${getFilePath(data)}`;
        if (part.fileName) field += `;filename=${part.fileName}`;
        if (part.contentType) field += `;type=${part.contentType}`;
        return `-F ${shellEscape(field)}`;
    }
    // other value
    return `-F ${shellEscape(`${name}=${data}`)}`;
}

export function optionsToCurl(url, options: HttpsRequestOptions & { queryParams?: any }): string {
    const method = (options.method || 'GET').toUpperCase();
    // append params to url if provided
    if (options.queryParams) {
        url = `${url}${buildQueryString(options.queryParams)}`;
    }
    const parts: string[] = ['curl', '-i']; // include response headers for convenience

    // timeout (seconds): curl uses --max-time
    if (options.timeout) parts.push(`--max-time ${Number(options.timeout)}`);

    // method
    if (method && method !== 'GET') parts.push('-X', shellEscape(method));

    // headers
    if (options.headers) {
        for (const key of Object.keys(options.headers)) {
            parts.push('-H', shellEscape(`${key}: ${options.headers[key]}`));
        }
    }

    // body handling
    if (Array.isArray(options.body)) {
        // form-data array
        for (const part of options.body) {
            parts.push(formParamToCurl(part));
        }
    } else if (options.body && typeof options.body === 'object' && 'path' in options.body) {
        // single File
        // default multipart form with "file" field name if none specified
        parts.push('-F', shellEscape(`file=@${getFilePath(options.body)}`));
    } else if (options.body !== undefined) {
        // assume JSON or raw
        let payload: string;
        if (typeof options.body === 'string') {
            payload = options.body;
        } else {
            try {
                payload = JSON.stringify(options.body);
            } catch {
                payload = String(options.body);
            }
        }
        // add content-type header if not present
        if (!options.headers || !Object.keys(options.headers).some((header) => header.toLowerCase() === 'content-type')) {
            parts.push('-H', shellEscape('Content-Type: application/json'));
        }
        parts.push('-d', shellEscape(payload));
    } else if (options.content !== undefined) {
        // native content passed
        parts.push('-d', shellEscape(String(options.content)));
    }

    parts.push(shellEscape(url));
    return parts.join(' ');
}

export function logRequestAsCurl(url: string, options: HttpsRequestOptions & { queryParams?: any }): void {
    try {
        const curl = optionsToCurl(url, options);
        DEV_LOG && console.log(curl);
    } catch (error) {
        console.warn('Failed to build curl string', error);
    }
}
