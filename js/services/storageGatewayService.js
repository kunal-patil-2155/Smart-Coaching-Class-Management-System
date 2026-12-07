/**
 * Smart Class Hub — Storage Gateway Client Adapter (Phase 19.2)
 *
 * Reusable, zero-dependency browser client for the Cloudflare Worker Storage Gateway.
 * Uses native fetch, AbortController, and Firebase Authentication ID tokens.
 *
 * Security invariants:
 * - Never hardcodes production URLs or Supabase credentials.
 * - Never stores Firebase ID tokens in localStorage or sessionStorage.
 * - Never logs tokens or sensitive headers.
 * - Fails closed when Gateway configuration or authentication is missing.
 */

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_TIMEOUT_MS = 30000;

export const ALLOWED_MATERIAL_MIME_TYPES = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
    'image/webp',
]);

export const ALLOWED_PHOTO_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
]);

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export class StorageGatewayError extends Error {
    /**
     * @param {string} message Safe human-readable error message (no secrets/tokens)
     * @param {string} code Machine-readable error code
     * @param {number} [status=0] HTTP status code (0 for client/network errors)
     */
    constructor(message, code = 'GATEWAY_ERROR', status = 0) {
        super(message);
        this.name = 'StorageGatewayError';
        this.code = code;
        this.status = status;
    }
}

function normalizeMimeType(mime) {
    if (!mime || typeof mime !== 'string') return '';
    return mime.split(';')[0].trim().toLowerCase();
}

function getFileSize(file) {
    if (!file) return 0;
    if (typeof file.size === 'number') return file.size;
    if (typeof file.byteLength === 'number') return file.byteLength;
    return 0;
}

function getFileType(file, explicitContentType) {
    return normalizeMimeType(explicitContentType || file?.type || '');
}

function isLocalHostname(hostname) {
    return (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '[::1]'
    );
}

/**
 * Validate Gateway base URL against environment safety rules.
 *
 * @param {string} baseUrl
 * @param {string} environment
 * @returns {string} Normalized base URL without trailing slash
 */
export function validateGatewayBaseUrl(baseUrl, environment = 'production') {
    if (!baseUrl || typeof baseUrl !== 'string' || !baseUrl.trim()) {
        throw new StorageGatewayError(
            'Storage Gateway base URL is not configured.',
            'GATEWAY_NOT_CONFIGURED',
            0
        );
    }

    let parsed;
    try {
        parsed = new URL(baseUrl.trim());
    } catch {
        throw new StorageGatewayError(
            'Storage Gateway base URL is invalid.',
            'GATEWAY_INVALID_CONFIG',
            0
        );
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new StorageGatewayError(
            'Storage Gateway base URL must use http or https.',
            'GATEWAY_INVALID_CONFIG',
            0
        );
    }

    const envLower = (environment || 'production').toLowerCase();
    const isProdOrStaging = envLower === 'production' || envLower === 'staging';

    if (isProdOrStaging) {
        if (parsed.protocol !== 'https:') {
            throw new StorageGatewayError(
                `Storage Gateway base URL must use HTTPS in ${envLower}.`,
                'GATEWAY_INSECURE_CONFIG',
                0
            );
        }
        if (isLocalHostname(parsed.hostname)) {
            throw new StorageGatewayError(
                `Localhost Gateway URL is not permitted in ${envLower}.`,
                'GATEWAY_INVALID_CONFIG',
                0
            );
        }
    }

    return parsed.toString().replace(/\/+$/, '');
}

/**
 * Determine if a URL/path belongs to legacy Firebase Storage.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isLegacyFirebaseStorageUrl(url) {
    if (typeof url !== 'string') return false;
    return (
        url.includes('firebasestorage.googleapis.com') ||
        url.includes('firebasestorage.app') ||
        url.startsWith('gs://')
    );
}

/**
 * Determine if a URL/path is a Gateway-managed relative or absolute resource path.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isGatewayResourcePath(url) {
    if (typeof url !== 'string') return false;
    return /^\/?(files|students\/[^/]+\/photo)/.test(url);
}

export class StorageGatewayService {
    /**
     * @param {object} [options]
     * @param {string} [options.baseUrl]
     * @param {string} [options.environment]
     * @param {object} [options.auth] Firebase Auth instance
     * @param {Function} [options.getIdToken] Optional async () => string override
     * @param {Function} [options.fetchImpl] Optional fetch override
     * @param {number} [options.timeoutMs]
     */
    constructor(options = {}) {
        this._config = {
            baseUrl: null,
            environment: null,
            auth: null,
            getIdToken: null,
            fetchImpl: null,
            timeoutMs: DEFAULT_TIMEOUT_MS,
        };
        this._inFlightReads = new Map();
        this._inFlightMutations = new Set();

        if (options && Object.keys(options).length > 0) {
            this.configure(options);
        }
    }

    /**
     * Update adapter configuration.
     *
     * @param {object} options
     */
    configure(options = {}) {
        if ('baseUrl' in options) this._config.baseUrl = options.baseUrl;
        if ('environment' in options && options.environment) this._config.environment = options.environment;
        if ('auth' in options) this._config.auth = options.auth;
        if ('getIdToken' in options) this._config.getIdToken = options.getIdToken;
        if ('fetchImpl' in options) this._config.fetchImpl = options.fetchImpl;
        if ('timeoutMs' in options && typeof options.timeoutMs === 'number') {
            this._config.timeoutMs = options.timeoutMs;
        }
    }

    /**
     * Resolve effective Gateway base URL and environment from explicit config or global runtime config.
     *
     * @returns {{ baseUrl: string, environment: string }}
     */
    _resolveEndpointConfig() {
        const globalCfg =
            (typeof globalThis !== 'undefined' && (globalThis.__SCH_GATEWAY_CONFIG__ || globalThis.GATEWAY_CONFIG)) ||
            {};

        const environment = this._config.environment || globalCfg.environment || 'production';
        const rawBaseUrl = this._config.baseUrl ?? globalCfg.baseUrl ?? null;
        const baseUrl = validateGatewayBaseUrl(rawBaseUrl, environment);
        return { baseUrl, environment };
    }

    /**
     * Obtain a fresh Firebase ID token for the currently authenticated user.
     * Never persists tokens to localStorage/sessionStorage or logs them.
     *
     * @param {boolean} [forceRefresh=false]
     * @returns {Promise<string>}
     */
    async _getBearerToken(forceRefresh = false) {
        if (typeof this._config.getIdToken === 'function') {
            let token;
            try {
                token = await this._config.getIdToken(forceRefresh);
            } catch {
                throw new StorageGatewayError(
                    'Failed to retrieve authentication token.',
                    'TOKEN_RETRIEVAL_FAILED',
                    401
                );
            }
            if (!token || typeof token !== 'string' || !token.trim()) {
                throw new StorageGatewayError(
                    'Authentication token is empty or unavailable.',
                    'UNAUTHENTICATED',
                    401
                );
            }
            return token.trim();
        }

        let authInstance = this._config.auth;
        if (!authInstance && typeof globalThis !== 'undefined' && globalThis.__SCH_FIREBASE_AUTH__) {
            authInstance = globalThis.__SCH_FIREBASE_AUTH__;
        }
        if (!authInstance) {
            try {
                const firebaseModule = await import('../firebase.js');
                authInstance = firebaseModule?.auth || null;
            } catch {
                authInstance = null;
            }
        }

        const currentUser = authInstance?.currentUser;
        if (!currentUser || typeof currentUser.getIdToken !== 'function') {
            throw new StorageGatewayError(
                'User must be signed in to access Storage Gateway.',
                'UNAUTHENTICATED',
                401
            );
        }

        let token;
        try {
            token = await currentUser.getIdToken(forceRefresh);
        } catch {
            throw new StorageGatewayError(
                'Failed to retrieve Firebase ID token.',
                'TOKEN_RETRIEVAL_FAILED',
                401
            );
        }

        if (!token || typeof token !== 'string' || !token.trim()) {
            throw new StorageGatewayError(
                'Authentication token is empty or unavailable.',
                'TOKEN_RETRIEVAL_FAILED',
                401
            );
        }

        return token.trim();
    }

    _getFetch() {
        const fn = this._config.fetchImpl || (typeof fetch === 'function' ? fetch : null);
        if (!fn) {
            throw new StorageGatewayError(
                'Fetch API is not available in this runtime.',
                'FETCH_UNAVAILABLE',
                0
            );
        }
        return fn;
    }

    _validateId(id, label) {
        if (!id || typeof id !== 'string' || !SAFE_ID_REGEX.test(id)) {
            throw new StorageGatewayError(
                `Invalid ${label}: must be 1-64 alphanumeric, dash, or underscore characters.`,
                'INVALID_IDENTIFIER',
                400
            );
        }
    }

    _validateUploadFile(file, allowedMimes, explicitContentType) {
        if (!file) {
            throw new StorageGatewayError('No file provided for upload.', 'MISSING_FILE', 400);
        }

        const size = getFileSize(file);
        if (size <= 0) {
            throw new StorageGatewayError('Upload file cannot be empty.', 'EMPTY_FILE', 400);
        }
        if (size > MAX_UPLOAD_SIZE_BYTES) {
            throw new StorageGatewayError(
                `File size (${size} bytes) exceeds the 5 MB limit.`,
                'PAYLOAD_TOO_LARGE',
                413
            );
        }

        const contentType = getFileType(file, explicitContentType);
        if (!contentType || !allowedMimes.has(contentType)) {
            throw new StorageGatewayError(
                `Unsupported file type '${contentType || 'unknown'}'.`,
                'UNSUPPORTED_MEDIA_TYPE',
                415
            );
        }

        return { size, contentType };
    }

    /**
     * Execute an authenticated HTTP request with timeout & cancellation support.
     *
     * @param {string} path
     * @param {object} requestInit
     * @param {object} [options]
     * @returns {Promise<Response>}
     */
    async _request(path, requestInit = {}, options = {}) {
        const { baseUrl } = this._resolveEndpointConfig();
        const token = await this._getBearerToken(Boolean(options.forceTokenRefresh));
        const fetchFn = this._getFetch();
        const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : this._config.timeoutMs;

        const controller = new AbortController();
        let timedOut = false;
        let callerAborted = false;

        const onCallerAbort = () => {
            callerAborted = true;
            controller.abort();
        };

        if (options.signal) {
            if (options.signal.aborted) {
                throw new StorageGatewayError('Request was cancelled.', 'REQUEST_CANCELLED', 0);
            }
            options.signal.addEventListener('abort', onCallerAbort, { once: true });
        }

        const timerId =
            timeoutMs > 0
                ? setTimeout(() => {
                      timedOut = true;
                      controller.abort();
                  }, timeoutMs)
                : null;

        const headers = new Headers(requestInit.headers || {});
        headers.set('Authorization', `Bearer ${token}`);

        let response;
        try {
            response = await fetchFn(`${baseUrl}${path}`, {
                ...requestInit,
                headers,
                signal: controller.signal,
            });
        } catch (err) {
            if (callerAborted || err?.name === 'AbortError') {
                if (timedOut) {
                    throw new StorageGatewayError(
                        'Storage Gateway request timed out.',
                        'GATEWAY_TIMEOUT',
                        504
                    );
                }
                throw new StorageGatewayError('Request was cancelled.', 'REQUEST_CANCELLED', 0);
            }
            throw new StorageGatewayError(
                'Network error while communicating with Storage Gateway.',
                'NETWORK_ERROR',
                0
            );
        } finally {
            if (timerId !== null) clearTimeout(timerId);
            if (options.signal) {
                options.signal.removeEventListener('abort', onCallerAbort);
            }
        }

        if (!response.ok && response.status !== 304) {
            await this._throwHttpError(response);
        }

        return response;
    }

    async _throwHttpError(response) {
        let parsed = null;
        try {
            const text = await response.text();
            if (text) {
                parsed = JSON.parse(text);
            }
        } catch {
            parsed = null;
        }

        const status = response.status;
        const defaultCodeMap = {
            400: 'BAD_REQUEST',
            401: 'UNAUTHORIZED',
            403: 'FORBIDDEN',
            404: 'NOT_FOUND',
            405: 'METHOD_NOT_ALLOWED',
            409: 'CONFLICT',
            413: 'PAYLOAD_TOO_LARGE',
            415: 'UNSUPPORTED_MEDIA_TYPE',
            429: 'RATE_LIMITED',
            500: 'SERVER_ERROR',
            503: 'SERVICE_UNAVAILABLE',
        };

        const code = (parsed && typeof parsed.code === 'string' && parsed.code) || defaultCodeMap[status] || 'GATEWAY_ERROR';
        const message =
            (parsed && typeof parsed.message === 'string' && parsed.message) ||
            (parsed && typeof parsed.error === 'string' && parsed.error) ||
            `Storage Gateway request failed with HTTP ${status}.`;

        throw new StorageGatewayError(message, code, status);
    }

    // ==========================================================================
    // Material Endpoints: POST /files, GET /files/:id, DELETE /files/:id
    // ==========================================================================

    /**
     * Upload a study material binary to POST /files.
     *
     * @param {File|Blob|Uint8Array|ArrayBuffer} file
     * @param {object} [metadata]
     * @param {string} [metadata.fileName]
     * @param {string} [metadata.batchId]
     * @param {string} [metadata.materialId]
     * @param {string} [metadata.contentType]
     * @param {string} [metadata.expectedSha256]
     * @param {object} [options]
     * @returns {Promise<object>}
     */
    async uploadMaterial(file, metadata = {}, options = {}) {
        const { size, contentType } = this._validateUploadFile(
            file,
            ALLOWED_MATERIAL_MIME_TYPES,
            metadata.contentType
        );

        const fileName = (metadata.fileName || file.name || 'material.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
        const dedupeKey = `POST:/files:${metadata.materialId || fileName}:${size}`;

        if (this._inFlightMutations.has(dedupeKey)) {
            throw new StorageGatewayError(
                'An identical upload is already in progress.',
                'DUPLICATE_REQUEST',
                409
            );
        }

        const headers = {
            'Content-Type': contentType,
            'Content-Length': size.toString(),
            'X-File-Name': fileName,
        };
        if (metadata.batchId) headers['X-Batch-Id'] = String(metadata.batchId);
        if (metadata.materialId) {
            this._validateId(metadata.materialId, 'materialId');
            headers['X-Material-Id'] = metadata.materialId;
        }
        if (metadata.expectedSha256) headers['X-Expected-Sha256'] = String(metadata.expectedSha256);

        this._inFlightMutations.add(dedupeKey);
        try {
            const response = await this._request(
                '/files',
                {
                    method: 'POST',
                    headers,
                    body: file,
                },
                options
            );
            return await response.json();
        } finally {
            this._inFlightMutations.delete(dedupeKey);
        }
    }

    /**
     * Download a study material binary from GET /files/:fileId.
     * Deduplicates concurrent identical reads when no custom AbortSignal is passed.
     *
     * @param {string} fileId
     * @param {object} [options]
     * @returns {Promise<{ blob: Blob, contentType: string, etag: string|null, contentDisposition: string|null }>}
     */
    async downloadMaterial(fileId, options = {}) {
        this._validateId(fileId, 'fileId');

        const canDedupe = !options.signal;
        const dedupeKey = `GET:/files/${fileId}`;
        if (canDedupe && this._inFlightReads.has(dedupeKey)) {
            return this._inFlightReads.get(dedupeKey);
        }

        const promise = (async () => {
            try {
                const response = await this._request(
                    `/files/${encodeURIComponent(fileId)}`,
                    { method: 'GET' },
                    options
                );
                const blob = await response.blob();
                return {
                    blob,
                    contentType: response.headers.get('Content-Type') || 'application/octet-stream',
                    etag: response.headers.get('ETag'),
                    contentDisposition: response.headers.get('Content-Disposition'),
                };
            } finally {
                if (canDedupe) {
                    this._inFlightReads.delete(dedupeKey);
                }
            }
        })();

        if (canDedupe) {
            this._inFlightReads.set(dedupeKey, promise);
        }

        return promise;
    }

    /**
     * Delete a study material via DELETE /files/:fileId.
     *
     * @param {string} fileId
     * @param {object} [options]
     * @returns {Promise<object>}
     */
    async deleteMaterial(fileId, options = {}) {
        this._validateId(fileId, 'fileId');
        const dedupeKey = `DELETE:/files/${fileId}`;
        if (this._inFlightMutations.has(dedupeKey)) {
            throw new StorageGatewayError(
                'Deletion of this material is already in progress.',
                'DUPLICATE_REQUEST',
                409
            );
        }

        this._inFlightMutations.add(dedupeKey);
        try {
            const response = await this._request(
                `/files/${encodeURIComponent(fileId)}`,
                { method: 'DELETE' },
                options
            );
            return await response.json();
        } finally {
            this._inFlightMutations.delete(dedupeKey);
        }
    }

    // ==========================================================================
    // Student Profile Photo Endpoints: POST & GET /students/:studentDocId/photo
    // ==========================================================================

    /**
     * Upload or replace a student's profile photo via POST /students/:studentDocId/photo.
     *
     * @param {string} studentDocId
     * @param {File|Blob|Uint8Array|ArrayBuffer} file
     * @param {object} [options]
     * @returns {Promise<object>}
     */
    async uploadStudentPhoto(studentDocId, file, options = {}) {
        this._validateId(studentDocId, 'studentDocId');
        const { size, contentType } = this._validateUploadFile(
            file,
            ALLOWED_PHOTO_MIME_TYPES,
            options.contentType
        );

        const dedupeKey = `POST:/students/${studentDocId}/photo`;
        if (this._inFlightMutations.has(dedupeKey)) {
            throw new StorageGatewayError(
                'A profile photo upload for this student is already in progress.',
                'DUPLICATE_REQUEST',
                409
            );
        }

        this._inFlightMutations.add(dedupeKey);
        try {
            const response = await this._request(
                `/students/${encodeURIComponent(studentDocId)}/photo`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': contentType,
                        'Content-Length': size.toString(),
                    },
                    body: file,
                },
                options
            );
            return await response.json();
        } finally {
            this._inFlightMutations.delete(dedupeKey);
        }
    }

    /**
     * Retrieve a student's profile photo via GET /students/:studentDocId/photo.
     * Supports conditional ETag validation via options.ifNoneMatch.
     *
     * @param {string} studentDocId
     * @param {object} [options]
     * @param {string} [options.ifNoneMatch]
     * @returns {Promise<{ status: number, notModified: boolean, blob: Blob|null, contentType: string|null, etag: string|null }>}
     */
    async getStudentPhoto(studentDocId, options = {}) {
        this._validateId(studentDocId, 'studentDocId');

        const canDedupe = !options.signal;
        const dedupeKey = `GET:/students/${studentDocId}/photo:${options.ifNoneMatch || ''}`;
        if (canDedupe && this._inFlightReads.has(dedupeKey)) {
            return this._inFlightReads.get(dedupeKey);
        }

        const headers = {};
        if (options.ifNoneMatch) {
            headers['If-None-Match'] = options.ifNoneMatch;
        }

        const promise = (async () => {
            try {
                const response = await this._request(
                    `/students/${encodeURIComponent(studentDocId)}/photo`,
                    {
                        method: 'GET',
                        headers,
                    },
                    options
                );

                if (response.status === 304) {
                    return {
                        status: 304,
                        notModified: true,
                        blob: null,
                        contentType: response.headers.get('Content-Type'),
                        etag: response.headers.get('ETag'),
                    };
                }

                const blob = await response.blob();
                return {
                    status: response.status,
                    notModified: false,
                    blob,
                    contentType: response.headers.get('Content-Type') || 'image/jpeg',
                    etag: response.headers.get('ETag'),
                };
            } finally {
                if (canDedupe) {
                    this._inFlightReads.delete(dedupeKey);
                }
            }
        })();

        if (canDedupe) {
            this._inFlightReads.set(dedupeKey, promise);
        }

        return promise;
    }

    /**
     * Delete a student profile photo via DELETE /students/:studentDocId/photo.
     *
     * @param {string} studentDocId
     * @param {object} [options]
     * @returns {Promise<object>}
     */
    async deleteStudentPhoto(studentDocId, options = {}) {
        this._validateId(studentDocId, 'studentDocId');
        const cleanId = studentDocId.trim();
        const dedupeKey = `DELETE:/students/${cleanId}/photo`;

        if (this._inFlightMutations.has(dedupeKey)) {
            throw new StorageGatewayError(
                'A photo deletion for this student is already in progress.',
                'DUPLICATE_REQUEST',
                409
            );
        }

        this._inFlightMutations.add(dedupeKey);
        try {
            const response = await this._request(
                `/students/${encodeURIComponent(cleanId)}/photo`,
                { method: 'DELETE' },
                options
            );
            return await response.json();
        } finally {
            this._inFlightMutations.delete(dedupeKey);
        }
    }
}

export const storageGatewayService = new StorageGatewayService();
export default storageGatewayService;
