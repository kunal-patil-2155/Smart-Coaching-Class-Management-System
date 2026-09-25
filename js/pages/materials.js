import { materialService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { studentService } from '../services/studentService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate, timestampValue } from '../utils.js';
import { storage } from '../firebase.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';

const Materials = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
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
        const isAdmin = window.currentUserRole === 'admin';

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
                        subjectService.getAll()
                    ]);

                    if (materials.length === 0) {
                        container.innerHTML = emptyState('No study materials available yet', 'fa-book');
                        return;
                    }

                    materials.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));

                    container.innerHTML = `
                        <div style="display: flex; flex-direction: column; gap: var(--space-4);">
                            ${materials.map(m => {
                                const subject = subjects.find(s => s.id === m.subjectId);
                                const isAvailable = !!m.url;
                                return `
                                <div style="padding: var(--space-4); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--surface-color); display: flex; flex-wrap: wrap; gap: var(--space-4); align-items: center; justify-content: space-between; box-shadow: var(--shadow-sm);">
                                    <div style="display: flex; gap: var(--space-4); align-items: flex-start; flex: 1; min-width: 250px;">
                                        <div style="font-size: 32px; color: ${isAvailable ? 'var(--danger-color)' : 'var(--text-secondary)'};">
                                            <i class="fas fa-file-pdf"></i>
                                        </div>
                                        <div>
                                            <h4 style="margin: 0 0 6px 0; font-size: 16px;">${m.title}</h4>
                                            <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 4px;">
                                                <i class="fas fa-book" style="width: 16px;"></i> ${subject ? subject.name : '-'} 
                                                ${m.chapter ? `&nbsp;|&nbsp; ${m.chapter}` : ''}
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-secondary);">
                                                <i class="fas fa-calendar" style="width: 16px;"></i> ${formatDate(m.createdAt?.toDate())}
                                            </div>
                                        </div>
                                    </div>
                                    <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 8px;">
                                        <a href="${isAvailable ? m.url : '#'}" target="${isAvailable ? '_blank' : '_self'}" 
                                           class="btn ${isAvailable ? 'btn-primary' : ''}" 
                                           style="${!isAvailable ? 'background: var(--surface-hover); color: var(--text-secondary); cursor: not-allowed; border: 1px solid var(--border-color); text-decoration: none;' : ''}"
                                           ${!isAvailable ? 'title="File unavailable — storage upload is pending V1.3."' : ''}
                                           ${!isAvailable ? 'onclick="event.preventDefault();"' : ''}>
                                            <i class="fas ${isAvailable ? 'fa-download' : 'fa-ban'}"></i> ${isAvailable ? 'Download' : 'Unavailable'}
                                        </a>
                                        ${!isAvailable ? `<span style="font-size: 11px; color: var(--warning-color); max-width: 150px; text-align: right;">Pending V1.3 Storage Update</span>` : ''}
                                    </div>
                                </div>
                                `;
                            }).join('')}
                        </div>
                    `;
                } catch (e) {
                    console.error(e);
                    container.innerHTML = emptyState('Unable to load materials', 'fa-exclamation-triangle');
                }
            };
            
            await loadData();
            return;
        }

        // Admin Implementation (Preserved exactly)
        const tbody = document.getElementById('mat-body');
        const filterBatch = document.getElementById('filter-batch');
        let batches = [], subjects = [];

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

                tbody.innerHTML = materials.map(m => {
                    const subject = subjects.find(s => s.id === m.subjectId);
                    return `
                    <tr>
                        <td>${formatDate(m.createdAt?.toDate())}</td>
                        <td><strong>${m.title}</strong></td>
                        <td>${subject ? subject.name : '-'}</td>
                        <td>${m.chapter || '-'}</td>
                        <td>
                            <div class="action-buttons">
                                <a href="${m.url || '#'}" target="${m.url ? '_blank' : '_self'}" class="btn-icon text-primary"><i class="fas fa-external-link-alt"></i></a>
                                <button class="btn-icon text-danger btn-del" data-id="${m.id}"><i class="fas fa-trash"></i></button>
                            </div>
                        </td>
                    </tr>
                    `;
                }).join('');

                document.querySelectorAll('.btn-del').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        if (confirm('Delete material?')) {
                            const id = e.currentTarget.getAttribute('data-id');
                            const material = materials.find(m => m.id === id);
                            if (material) {
                                try {
                                    if (material.storagePath) {
                                        const storageRef = ref(storage, material.storagePath);
                                        await deleteObject(storageRef).catch(err => {
                                            console.warn("Storage object missing or error, continuing to delete document", err);
                                        });
                                    }
                                    await materialService.delete(id);
                                    showToast('Material deleted successfully', 'success');
                                    loadData(filterBatch.value);
                                } catch (err) {
                                    console.error(err);
                                    showToast('Error deleting material', 'error');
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
            filterBatch.innerHTML = `<option value="">All Batches</option>` + batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
            filterBatch.addEventListener('change', e => loadData(e.target.value));
        } catch(e) { console.error(e); }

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
                                ${batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Subject</label>
                            <select id="m-subject" class="form-control" required>
                                ${subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Chapter / Topic</label>
                        <input type="text" id="m-chap" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>File Upload *</label>
                        <input type="file" id="m-file" class="form-control" required accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.png">
                        <small class="text-secondary">Max size: 5MB.</small>
                    </div>
                `,
                onSave: async () => {
                    const title = document.getElementById('m-title').value;
                    const batchId = document.getElementById('m-batch').value;
                    const subjectId = document.getElementById('m-subject').value;
                    const chapter = document.getElementById('m-chap').value;
                    const fileInput = document.getElementById('m-file');

                    if (!title || !batchId || !subjectId || !fileInput.files.length) {
                        showToast('Please fill required fields and select a file', 'error');
                        return false;
                    }

                    const file = fileInput.files[0];
                    if (file.size > 5 * 1024 * 1024) {
                        showToast('File size must be less than 5MB', 'error');
                        return false;
                    }

                    const fileName = Date.now() + '_' + file.name;
                    const storageRef = ref(storage, 'materials/' + fileName);
                    
                    showToast('Uploading file...', 'info');
                    try {
                        const snapshot = await uploadBytes(storageRef, file);
                        const downloadUrl = await getDownloadURL(snapshot.ref);

                        await materialService.create({ 
                            title, batchId, subjectId, chapter, 
                            url: downloadUrl,
                            fileName: file.name,
                            storagePath: snapshot.ref.fullPath
                        });
                        
                        showToast('Material added successfully', 'success');
                        loadData(filterBatch.value);
                        return true;
                    } catch (e) {
                        console.error('Upload failed', e);
                        showToast('File upload failed. Ensure Storage is enabled.', 'error');
                        return false; 
                    }
                }
            });
        });

        await loadData(filterBatch.value);
    }
};

export default Materials;
