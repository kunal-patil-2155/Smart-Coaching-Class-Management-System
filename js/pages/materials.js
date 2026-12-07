import { materialService } from '../services/extraServices.js';
import { settingsService } from '../services/settingsService.js';
import { checkUploadStorageQuota, formatBytes } from '../services/storageQuota.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import {
    storageGatewayService,
    StorageGatewayError,
    MAX_UPLOAD_SIZE_BYTES,
    ALLOWED_MATERIAL_MIME_TYPES,
    isLegacyFirebaseStorageUrl,
    isGatewayResourcePath,
} from '../services/storageGatewayService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate, timestampValue, escapeHTML, sanitizeUrl } from '../utils.js';
import { isOwnerRole } from '../permissions.js';
import { storage } from '../firebase.js';
import { ref, deleteObject } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';

const EXTENSION_MIME_MAP = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};

export function formatMaterialSizeLabel(material) {
    const size = material && typeof material.sizeBytes === 'number' && Number.isFinite(material.sizeBytes) && material.sizeBytes > 0
        ? material.sizeBytes
        : null;
    return size !== null ? formatBytes(size) : 'Size unavailable';
}

export function isValidBatchId(batchId) {
    if (typeof batchId !== 'string') return false;
    const trimmed = batchId.trim();
    return trimmed.length > 0 && trimmed.length <= 50 && /^[a-zA-Z0-9_-]+$/.test(trimmed);
}

/**
 * Determine if a Firestore material record is backed by the Storage Gateway.
 *
 * @param {object} material
 * @returns {boolean}
 */
export function isGatewayMaterial(material) {
    if (!material || typeof material !== 'object') return false;
    if (material.storageProvider === 'gateway') return true;
    if (typeof material.gatewayFileId === 'string' && material.gatewayFileId.trim().length > 0) {
        return true;
    }
    return isGatewayResourcePath(material.url);
}

/**
 * Extract the Gateway fileId from a Gateway-backed material record.
 *
 * @param {object} material
 * @returns {string|null}
 */
export function extractGatewayFileId(material) {
    if (!material || typeof material !== 'object') return null;
    if (typeof material.gatewayFileId === 'string' && material.gatewayFileId.trim()) {
        return material.gatewayFileId.trim();
    }
    if (typeof material.url === 'string') {
        const match = material.url.match(/\/?files\/([^/?#]+)/);
        if (match && match[1]) return match[1];
    }
    return null;
}

/**
 * Resolve effective MIME type from File.type or filename extension fallback.
 *
 * @param {File|Blob} file
 * @returns {string}
 */
export function resolveMaterialMimeType(file) {
    if (!file) return '';
    const direct = typeof file.type === 'string' ? file.type.split(';')[0].trim().toLowerCase() : '';
    if (direct) return direct;
    const name = typeof file.name === 'string' ? file.name : '';
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    return EXTENSION_MIME_MAP[ext] || '';
}

/**
 * Create an injectable Materials Gateway controller for upload, download, delete,
 * and Object URL lifecycle management.
 *
 * @param {object} deps
 * @returns {object}
 */
export function createMaterialsController(deps = {}) {
    const gw = deps.gatewayService || storageGatewayService;
    const matSvc = deps.materialService || materialService;
    const toast = deps.showToast || showToast;
    const legacyDeleteObject =
        deps.deleteLegacyObject ||
        (async (storagePath) => {
            const storageRef = ref(storage, storagePath);
            await deleteObject(storageRef);
        });
    const urlApi = deps.urlApi || (typeof URL !== 'undefined' ? URL : null);

    const activeObjectUrls = new Set();
    const activeObjectUrlTimers = new Map();
    const inFlightDownloads = new Set();
    const inFlightDeletes = new Set();
    let isUploading = false;
    let activeUploadController = null;

    function revokeObjectUrl(objUrl) {
        const timerId = activeObjectUrlTimers.get(objUrl);
        if (timerId !== undefined) {
            clearTimeout(timerId);
            activeObjectUrlTimers.delete(objUrl);
        }
        if (objUrl && urlApi && typeof urlApi.revokeObjectURL === 'function') {
            try {
                urlApi.revokeObjectURL(objUrl);
            } catch {
                // ignore
            }
            activeObjectUrls.delete(objUrl);
        }
    }

    function revokeAllObjectUrls() {
        for (const objUrl of Array.from(activeObjectUrls)) {
            revokeObjectUrl(objUrl);
        }
    }

    function cancelActiveUpload() {
        if (activeUploadController) {
            activeUploadController.abort();
            activeUploadController = null;
        }
    }

    function formatGatewayErrorMessage(err, fallback) {
        if (err instanceof StorageGatewayError || err?.name === 'StorageGatewayError') {
            if (err.code === 'REQUEST_CANCELLED') return 'Operation cancelled.';
            if (err.status === 401 || err.code === 'UNAUTHENTICATED' || err.code === 'TOKEN_RETRIEVAL_FAILED') {
                return 'Your session has expired. Please sign in again.';
            }
            if (err.status === 403) {
                return 'You are not authorized to perform this action.';
            }
            if (err.status === 404) {
                return 'Requested material file was not found.';
            }
            if (err.status === 413 || err.code === 'PAYLOAD_TOO_LARGE') {
                return 'File size must be 5 MB or less.';
            }
            if (err.status === 415 || err.code === 'UNSUPPORTED_MEDIA_TYPE') {
                return 'Unsupported file type. Allowed: PDF, Word, PowerPoint, JPG, PNG, WebP.';
            }
            if (err.code === 'DUPLICATE_REQUEST') {
                return 'An operation for this file is already in progress.';
            }
            if (err.code === 'NETWORK_ERROR' || err.code === 'GATEWAY_TIMEOUT') {
                return 'Network error while contacting storage service. Please try again.';
            }
            if (err.status >= 500) {
                return 'Storage service error. Please try again later.';
            }
        }
        return fallback;
    }

    /**
     * Handle Admin Gateway upload + Firestore metadata creation.
     */
    async function uploadMaterial({ title, batchId, subjectId, chapter, file, role }) {
        if (!isOwnerRole(role)) {
            toast('Only administrators can upload materials', 'error');
            return false;
        }

        if (isUploading) {
            toast('An upload is already in progress', 'info');
            return false;
        }

        if (!title || !batchId || !subjectId || !file) {
            toast('Please fill required fields and select a file', 'error');
            return false;
        }

        const trimmedBatchId = typeof batchId === 'string' ? batchId.trim() : '';
        if (!isValidBatchId(trimmedBatchId)) {
            toast('Invalid batch selected', 'error');
            return false;
        }

        if (file.size <= 0) {
            toast('Selected file is empty', 'error');
            return false;
        }

        if (file.size > MAX_UPLOAD_SIZE_BYTES) {
            toast('File size must be less than 5MB', 'error');
            return false;
        }

        if (typeof matSvc.getAll === 'function') {
            try {
                const [existingMaterials, instSettings] = await Promise.all([
                    matSvc.getAll(),
                    settingsService.getInstituteSettings().catch(() => null),
                ]);
                const quotaCheck = checkUploadStorageQuota(
                    existingMaterials,
                    file.size,
                    Boolean(instSettings?.emergencyStorageMode)
                );
                if (!quotaCheck.allowed) {
                    toast(quotaCheck.message, 'error');
                    return false;
                }
            } catch {
                // Non-blocking if quota pre-check metadata is temporarily unavailable; Gateway enforces strict server-side quota.
            }
        }

        const contentType = resolveMaterialMimeType(file);
        if (!contentType || !ALLOWED_MATERIAL_MIME_TYPES.has(contentType)) {
            toast('Unsupported file type. Allowed: PDF, Word, PowerPoint, JPG, PNG, WebP.', 'error');
            return false;
        }

        isUploading = true;
        activeUploadController = new AbortController();
        toast('Uploading file...', 'info');

        let gatewayResult = null;
        try {
            const allocatedMaterialId =
                typeof matSvc.allocateId === 'function'
                    ? matSvc.allocateId()
                    : (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                        ? `mat-${crypto.randomUUID()}`
                        : `mat-${Date.now()}`);

            gatewayResult = await gw.uploadMaterial(
                file,
                {
                    fileName: file.name,
                    batchId: trimmedBatchId,
                    materialId: allocatedMaterialId,
                    contentType,
                },
                { signal: activeUploadController.signal }
            );

            const resolvedMaterialId = gatewayResult?.materialId || allocatedMaterialId;
            const catalogPayload = {
                title,
                batchId: trimmedBatchId,
                subjectId,
                chapter: chapter || '',
                url: `/files/${resolvedMaterialId}`,
                gatewayFileId: resolvedMaterialId,
                storageProvider: 'gateway',
                fileName: gatewayResult.fileName || file.name,
                contentType: gatewayResult.contentType || contentType,
            };
            if (gatewayResult.storageKey) {
                catalogPayload.storagePath = gatewayResult.storageKey;
            }
            if (typeof gatewayResult.sha256 === 'string' && /^[a-fA-F0-9]{64}$/.test(gatewayResult.sha256)) {
                catalogPayload.sha256 = gatewayResult.sha256;
            }
            if (typeof gatewayResult.sizeBytes === 'number' && gatewayResult.sizeBytes > 0) {
                catalogPayload.sizeBytes = gatewayResult.sizeBytes;
            }

            if (typeof matSvc.createWithId === 'function') {
                await matSvc.createWithId(resolvedMaterialId, catalogPayload);
            } else {
                await matSvc.create(catalogPayload);
            }

            toast('Material added successfully', 'success');
            return true;
        } catch (err) {
            // Roll back orphaned Gateway file if metadata persistence failed after upload succeeded
            if (gatewayResult && gatewayResult.materialId) {
                try {
                    await gw.deleteMaterial(gatewayResult.materialId);
                } catch {
                    // Best-effort rollback
                }
            }
            const msg = formatGatewayErrorMessage(err, 'File upload failed.');
            toast(msg, err?.code === 'REQUEST_CANCELLED' ? 'info' : 'error');
            return false;
        } finally {
            isUploading = false;
            activeUploadController = null;
        }
    }

    /**
     * Handle authenticated Gateway material download with batch isolation and Object URL cleanup.
     */
    async function downloadGatewayMaterial(material, { role, studentBatchId, onOpenUrl } = {}) {
        if (!material || !isGatewayMaterial(material)) {
            toast('Invalid Gateway material record', 'error');
            return null;
        }

        if (!isOwnerRole(role)) {
            if (!studentBatchId || material.batchId !== studentBatchId) {
                toast('Access denied: material belongs to another batch', 'error');
                return null;
            }
        }

        const fileId = extractGatewayFileId(material);
        if (!fileId) {
            toast('Material file reference is missing', 'error');
            return null;
        }

        if (inFlightDownloads.has(fileId)) {
            return null;
        }

        inFlightDownloads.add(fileId);
        try {
            const result = await gw.downloadMaterial(fileId);
            if (!result || !result.blob) {
                toast('Failed to download material file', 'error');
                return null;
            }

            if (!urlApi || typeof urlApi.createObjectURL !== 'function') {
                return result;
            }

            const objectUrl = urlApi.createObjectURL(result.blob);
            activeObjectUrls.add(objectUrl);

            if (typeof onOpenUrl === 'function') {
                onOpenUrl(objectUrl, material.fileName || 'material');
            } else if (typeof document !== 'undefined') {
                const a = document.createElement('a');
                a.href = objectUrl;
                a.download = material.fileName || 'material';
                a.rel = 'noopener noreferrer';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }

            // Revoke temporary object URL after browser initiates download
            const timerId = setTimeout(() => revokeObjectUrl(objectUrl), 60000);
            if (typeof timerId?.unref === 'function') timerId.unref();
            activeObjectUrlTimers.set(objectUrl, timerId);
            return { ...result, objectUrl };
        } catch (err) {
            toast(formatGatewayErrorMessage(err, 'Unable to download material'), 'error');
            return null;
        } finally {
            inFlightDownloads.delete(fileId);
        }
    }

    /**
     * Handle material deletion:
     * - Gateway-backed: deletes Gateway file FIRST; aborts metadata deletion on failure (except 404).
     * - Legacy-backed: preserves legacy Firebase Storage deletion + Firestore metadata deletion.
     */
    async function deleteMaterialRecord(material, { role, expectedBatchId } = {}) {
        if (!isOwnerRole(role)) {
            toast('Only administrators can delete materials', 'error');
            return false;
        }

        if (!material || !material.id) {
            return false;
        }

        if (expectedBatchId && material.batchId !== expectedBatchId) {
            toast('Cannot delete material belonging to another batch filter', 'error');
            return false;
        }

        if (inFlightDeletes.has(material.id)) {
            return false;
        }

        inFlightDeletes.add(material.id);
        let storageDeleted = false;

        try {
            if (isGatewayMaterial(material)) {
                const fileId = extractGatewayFileId(material);
                if (!fileId) {
                    toast('Cannot delete: missing Gateway file identifier', 'error');
                    return false;
                }
                try {
                    await gw.deleteMaterial(fileId);
                    storageDeleted = true;
                } catch (gwErr) {
                    if (gwErr?.status === 404) {
                        // Storage object already absent; safe to remove orphaned metadata
                        storageDeleted = true;
                    } else {
                        toast(
                            formatGatewayErrorMessage(
                                gwErr,
                                'Failed to delete storage file. Material record was preserved.'
                            ),
                            'error'
                        );
                        return false;
                    }
                }
            } else if (material.storagePath) {
                await legacyDeleteObject(material.storagePath).catch((err) => {
                    console.warn('Storage object missing or error, continuing to delete document', err);
                });
                storageDeleted = true;
            }

            try {
                await matSvc.delete(material.id);
            } catch (metaErr) {
                if (storageDeleted && isGatewayMaterial(material)) {
                    toast(
                        'Storage file deleted, but metadata removal failed. Please refresh and retry.',
                        'error'
                    );
                } else {
                    toast('Error deleting material record', 'error');
                }
                return false;
            }

            toast('Material deleted successfully', 'success');
            return true;
        } finally {
            inFlightDeletes.delete(material.id);
        }
    }

    return {
        uploadMaterial,
        downloadGatewayMaterial,
        deleteMaterialRecord,
        cancelActiveUpload,
        revokeObjectUrl,
        revokeAllObjectUrls,
        getActiveObjectUrlCount: () => activeObjectUrls.size,
    };
}

const Materials = {
    async render() {
        const isAdmin = isOwnerRole(window.currentUserRole);
        if (isAdmin) {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Study Materials</h2>
                    <p style="color: var(--text-secondary);">Share educational resources with students.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Study Materials</h3>
                        <button class="btn btn-primary" id="btn-add-mat"><i class="fas fa-upload"></i> Upload Material</button>
                    </div>
                    <div class="filters-bar">
                        <div class="form-group">
                            <select id="filter-batch" class="form-control"><option value="">All Batches</option></select>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Title</th>
                                    <th>Subject</th>
                                    <th>Chapter</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="mat-body">
                                <tr><td colspan="5" class="text-center"><div class="spinner"></div></td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Study Materials</h2>
                    <p style="color: var(--text-secondary);">Access educational resources shared by your institute.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">My Materials</h3>
                    </div>
                    <div id="materials-container" style="padding: var(--space-4);">
                        <div class="loader-container"><div class="spinner"></div></div>
                    </div>
                </div>
            `;
        }
    },

    async init() {
        const isAdmin = isOwnerRole(window.currentUserRole);
        const controller = createMaterialsController();

        const onUnload = () => controller.revokeAllObjectUrls();
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', onUnload, { once: true });
        }

        if (!isAdmin) {
            const container = document.getElementById('materials-container');
            const studentBatchId = window.currentUserProfile?.batchId;

            const loadData = async () => {
                if (!studentBatchId) {
                    container.innerHTML = emptyState('No batch assigned', 'fa-book');
                    return;
                }

                try {
                    const [materials, subjects] = await Promise.all([
                        materialService.getByBatch(studentBatchId),
                        subjectService.getAll(),
                    ]);

                    if (materials.length === 0) {
                        container.innerHTML = emptyState('No study materials available yet', 'fa-book');
                        return;
                    }

                    materials.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));

                    container.innerHTML = `
                        <div style="display: flex; flex-direction: column; gap: var(--space-4);">
                            ${materials
                                .map((m) => {
                                    const subject = subjects.find((s) => s.id === m.subjectId);
                                    const gatewayBacked = isGatewayMaterial(m);
                                    const safeUrl = sanitizeUrl(m.url);
                                    const isLegacyAvailable =
                                        !gatewayBacked && !!m.url && safeUrl !== '#' && (isLegacyFirebaseStorageUrl(m.url) || safeUrl.startsWith('http'));
                                    const isAvailable = gatewayBacked || isLegacyAvailable;
                                    return `
                                <div style="padding: var(--space-4); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--surface-color); display: flex; flex-wrap: wrap; gap: var(--space-4); align-items: center; justify-content: space-between; box-shadow: var(--shadow-sm);">
                                    <div style="display: flex; gap: var(--space-4); align-items: flex-start; flex: 1; min-width: 250px;">
                                        <div style="font-size: 32px; color: ${isAvailable ? 'var(--danger-color)' : 'var(--text-secondary)'};">
                                            <i class="fas fa-file-pdf"></i>
                                        </div>
                                        <div>
                                            <h4 style="margin: 0 0 6px 0; font-size: 16px;">${escapeHTML(m.title)} <span style="font-weight: 400; font-size: 13px; color: var(--text-secondary);">· ${escapeHTML(formatMaterialSizeLabel(m))}</span></h4>
                                            <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 4px;">
                                                <i class="fas fa-book" style="width: 16px;"></i> ${escapeHTML(subject ? subject.name : '-')} 
                                                ${m.chapter ? `&nbsp;|&nbsp; ${escapeHTML(m.chapter)}` : ''}
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-secondary);">
                                                <i class="fas fa-calendar" style="width: 16px;"></i> ${formatDate(m.createdAt?.toDate())}
                                            </div>
                                        </div>
                                    </div>
                                    <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 8px;">
                                        ${
                                            gatewayBacked
                                                ? `<button type="button" class="btn btn-primary btn-gateway-download" data-id="${escapeHTML(m.id)}">
                                                       <i class="fas fa-download"></i> Download
                                                   </button>`
                                                : `<a href="${isLegacyAvailable ? safeUrl : '#'}" target="${isLegacyAvailable ? '_blank' : '_self'}" rel="noopener noreferrer"
                                                       class="btn ${isLegacyAvailable ? 'btn-primary' : ''}" 
                                                       style="${!isLegacyAvailable ? 'background: var(--surface-hover); color: var(--text-secondary); cursor: not-allowed; border: 1px solid var(--border-color); text-decoration: none;' : ''}"
                                                       ${!isLegacyAvailable ? 'title="File unavailable — storage upload is pending V1.3."' : ''}
                                                       ${!isLegacyAvailable ? 'onclick="event.preventDefault();"' : ''}>
                                                        <i class="fas ${isLegacyAvailable ? 'fa-download' : 'fa-ban'}"></i> ${isLegacyAvailable ? 'Download' : 'Unavailable'}
                                                   </a>
                                                   ${!isLegacyAvailable ? `<span style="font-size: 11px; color: var(--warning-color); max-width: 150px; text-align: right;">Pending V1.3 Storage Update</span>` : ''}`
                                        }
                                    </div>
                                </div>
                                `;
                                })
                                .join('')}
                        </div>
                    `;

                    container.querySelectorAll('.btn-gateway-download').forEach((btn) => {
                        btn.addEventListener('click', async (e) => {
                            const targetBtn = e.currentTarget;
                            const id = targetBtn.getAttribute('data-id');
                            const material = materials.find((item) => item.id === id);
                            if (!material) return;

                            const originalHtml = targetBtn.innerHTML;
                            targetBtn.disabled = true;
                            targetBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading...';
                            try {
                                await controller.downloadGatewayMaterial(material, {
                                    role: window.currentUserRole,
                                    studentBatchId,
                                });
                            } finally {
                                targetBtn.disabled = false;
                                targetBtn.innerHTML = originalHtml;
                            }
                        });
                    });
                } catch (e) {
                    console.error(e);
                    container.innerHTML = emptyState('Unable to load materials', 'fa-exclamation-triangle');
                }
            };

            await loadData();
            return;
        }

        // Admin Implementation
        const tbody = document.getElementById('mat-body');
        const filterBatch = document.getElementById('filter-batch');
        let batches = [],
            subjects = [];

        const loadData = async (batchId) => {
            try {
                let materials = [];
                if (batchId) {
                    materials = await materialService.getByBatch(batchId);
                } else {
                    materials = await materialService.getAll();
                }

                if (materials.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5">${emptyState('No materials uploaded yet', 'fa-file-pdf')}</td></tr>`;
                    return;
                }

                materials.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));

                tbody.innerHTML = materials
                    .map((m) => {
                        const subject = subjects.find((s) => s.id === m.subjectId);
                        const gatewayBacked = isGatewayMaterial(m);
                        const safeUrl = sanitizeUrl(m.url);
                        return `
                    <tr>
                        <td>${formatDate(m.createdAt?.toDate())}</td>
                        <td><strong>${escapeHTML(m.title)}</strong> <span style="font-size: 12px; color: var(--text-secondary);">· ${escapeHTML(formatMaterialSizeLabel(m))}</span></td>
                        <td>${escapeHTML(subject ? subject.name : '-')}</td>
                        <td>${escapeHTML(m.chapter || '-')}</td>
                        <td>
                            <div class="action-buttons">
                                ${
                                    gatewayBacked
                                        ? `<button type="button" class="btn-icon text-primary btn-gateway-download" data-id="${escapeHTML(m.id)}" title="Download"><i class="fas fa-download"></i></button>`
                                        : `<a href="${safeUrl}" target="${safeUrl !== '#' ? '_blank' : '_self'}" rel="noopener noreferrer" class="btn-icon text-primary"><i class="fas fa-external-link-alt"></i></a>`
                                }
                                <button class="btn-icon text-danger btn-del" data-id="${escapeHTML(m.id)}"><i class="fas fa-trash"></i></button>
                            </div>
                        </td>
                    </tr>
                    `;
                    })
                    .join('');

                tbody.querySelectorAll('.btn-gateway-download').forEach((btn) => {
                    btn.addEventListener('click', async (e) => {
                        const targetBtn = e.currentTarget;
                        const id = targetBtn.getAttribute('data-id');
                        const material = materials.find((item) => item.id === id);
                        if (!material) return;
                        targetBtn.disabled = true;
                        try {
                            await controller.downloadGatewayMaterial(material, {
                                role: window.currentUserRole,
                            });
                        } finally {
                            targetBtn.disabled = false;
                        }
                    });
                });

                document.querySelectorAll('.btn-del').forEach((btn) => {
                    btn.addEventListener('click', async (e) => {
                        if (confirm('Delete material?')) {
                            const targetBtn = e.currentTarget;
                            const id = targetBtn.getAttribute('data-id');
                            const material = materials.find((m) => m.id === id);
                            if (material) {
                                targetBtn.disabled = true;
                                try {
                                    const deleted = await controller.deleteMaterialRecord(material, {
                                        role: window.currentUserRole,
                                        expectedBatchId: filterBatch.value || null,
                                    });
                                    if (deleted) {
                                        loadData(filterBatch.value);
                                    }
                                } finally {
                                    targetBtn.disabled = false;
                                }
                            }
                        }
                    });
                });
            } catch (err) {
                console.error(err);
                tbody.innerHTML = `<tr><td colspan="5">Error loading materials.</td></tr>`;
            }
        };

        try {
            [batches, subjects] = await Promise.all([batchService.getAll(), subjectService.getAll()]);
            filterBatch.innerHTML =
                `<option value="">All Batches</option>` +
                batches.map((b) => `<option value="${escapeHTML(b.id)}">${escapeHTML(b.name)}</option>`).join('');
            filterBatch.addEventListener('change', (e) => loadData(e.target.value));
        } catch (e) {
            console.error(e);
        }

        document.getElementById('btn-add-mat').addEventListener('click', () => {
            showModal({
                title: 'Upload Study Material',
                content: `
                    <div class="form-group">
                        <label>Title</label>
                        <input type="text" id="m-title" class="form-control" required>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Batch</label>
                            <select id="m-batch" class="form-control" required>
                                ${batches.map((b) => `<option value="${escapeHTML(b.id)}">${escapeHTML(b.name)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Subject</label>
                            <select id="m-subject" class="form-control" required>
                                ${subjects.map((s) => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Chapter / Topic</label>
                        <input type="text" id="m-chap" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>File Upload *</label>
                        <input type="file" id="m-file" class="form-control" required accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp">
                        <small class="text-secondary">Max size: 5MB.</small>
                    </div>
                `,
                onSave: async () => {
                    const title = document.getElementById('m-title').value;
                    const batchId = document.getElementById('m-batch').value;
                    const subjectId = document.getElementById('m-subject').value;
                    const chapter = document.getElementById('m-chap').value;
                    const fileInput = document.getElementById('m-file');
                    const file = fileInput.files[0];

                    const ok = await controller.uploadMaterial({
                        title,
                        batchId,
                        subjectId,
                        chapter,
                        file,
                        role: window.currentUserRole,
                    });

                    if (ok) {
                        loadData(filterBatch.value);
                        return true;
                    }
                    return false;
                },
            });

            // Cancel any in-flight upload if the modal is closed/cancelled
            const modalContainer = document.getElementById('modal-container');
            if (modalContainer) {
                modalContainer.querySelector('.close-btn')?.addEventListener('click', () => {
                    controller.cancelActiveUpload();
                });
                modalContainer.querySelector('.cancel-btn')?.addEventListener('click', () => {
                    controller.cancelActiveUpload();
                });
            }
        });

        await loadData(filterBatch.value);
    },
};

export default Materials;
