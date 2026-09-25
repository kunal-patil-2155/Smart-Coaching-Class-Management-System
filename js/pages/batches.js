import { batchService } from '../services/batchService.js';
import { courseService, yearService, semesterService } from '../services/academicService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState } from '../utils.js';

const Batches = {
    async render() {
        return `

            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Batches</h2>
                <p style="color: var(--text-secondary);">Organize students into class groups.</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Batches</h3>
                    <button class="btn btn-primary" id="btn-add-batch"><i class="fas fa-plus"></i> Add Batch</button>
                </div>
                <div class="table-responsive">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Batch Name</th>
                                <th>Course mapping</th>
                                <th>Timing</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="batches-table-body">
                            <tr><td colspan="5" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    },

    async init() {
        const tbody = document.getElementById('batches-table-body');
        let courses = [], years = [], semesters = [];
        let allBatches = [];

        const loadData = async () => {
            try {
                [courses, years, semesters] = await Promise.all([
                    courseService.getAll(), yearService.getAll(), semesterService.getAll()
                ]);
                allBatches = await batchService.getAll();
                
                if (allBatches.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5">${emptyState('No batches found', 'fa-users')}</td></tr>`;
                    return;
                }

                tbody.innerHTML = allBatches.map(b => {
                    const c = courses.find(x => x.id === b.courseId)?.name || '-';
                    const y = years.find(x => x.id === b.yearId)?.name || '-';
                    const s = semesters.find(x => x.id === b.semesterId)?.name || '-';
                    const mapping = `${c} / ${y} / ${s}`;
                    return `
                        <tr>
                            <td><strong>${b.name}</strong></td>
                            <td><small>${mapping}</small></td>
                            <td>${b.timing || '-'}</td>
                            <td><span class="badge ${b.status === 'Active' ? 'badge-success' : 'badge-danger'}">${b.status || 'Active'}</span></td>
                            <td>
                                <button class="btn-icon text-primary btn-edit" data-id="${b.id}"><i class="fas fa-edit"></i></button>
                                <button class="btn-icon text-danger btn-del" data-id="${b.id}"><i class="fas fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');

                document.querySelectorAll('.btn-del').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        if (confirm('Delete batch? Note: This may break references for existing students.')) {
                            await batchService.delete(e.currentTarget.getAttribute('data-id'));
                            loadData();
                        }
                    });
                });

                document.querySelectorAll('.btn-edit').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const batchId = e.currentTarget.getAttribute('data-id');
                        const b = allBatches.find(x => x.id === batchId);
                        if(b) openBatchModal(b);
                    });
                });

            } catch (err) {
                console.error(err);
            }
        };

        const openBatchModal = (batchToEdit = null) => {
            const courseOpts = courses.map(c => `<option value="${c.id}" ${batchToEdit?.courseId === c.id ? 'selected' : ''}>${c.name}</option>`).join('');
            const yearOpts = years.map(y => `<option value="${y.id}" ${batchToEdit?.yearId === y.id ? 'selected' : ''}>${y.name}</option>`).join('');
            const semOpts = semesters.map(s => `<option value="${s.id}" ${batchToEdit?.semesterId === s.id ? 'selected' : ''}>${s.name}</option>`).join('');
            const statusOpts = `
                <option value="Active" ${batchToEdit?.status === 'Active' ? 'selected' : ''}>Active</option>
                <option value="Inactive" ${batchToEdit?.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            `;

            showModal({
                title: batchToEdit ? 'Edit Batch' : 'Add Batch',
                content: `
                    <div class="form-row">
                        <div class="form-group">
                            <label>Batch Name</label>
                            <input type="text" id="batch-name" class="form-control" required placeholder="e.g. Morning Batch" value="${batchToEdit?.name || ''}">
                        </div>
                        <div class="form-group">
                            <label>Timing</label>
                            <input type="text" id="batch-timing" class="form-control" placeholder="e.g. 08:00 AM - 10:00 AM" value="${batchToEdit?.timing || ''}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Course</label>
                            <select id="batch-course" class="form-control">
                                <option value="">Select Course...</option>${courseOpts}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Year</label>
                            <select id="batch-year" class="form-control">
                                <option value="">Select Year...</option>${yearOpts}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Semester</label>
                            <select id="batch-sem" class="form-control">
                                <option value="">Select Semester...</option>${semOpts}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Status</label>
                            <select id="batch-status" class="form-control">
                                ${statusOpts}
                            </select>
                        </div>
                    </div>
                `,
                onSave: async () => {
                    const name = document.getElementById('batch-name').value;
                    const timing = document.getElementById('batch-timing').value;
                    const courseId = document.getElementById('batch-course').value;
                    const yearId = document.getElementById('batch-year').value;
                    const semesterId = document.getElementById('batch-sem').value;
                    const status = document.getElementById('batch-status').value;

                    if (!name) {
                        showToast('Batch name is required', 'error');
                        return false;
                    }

                    const data = { name, timing, courseId, yearId, semesterId, status };

                    try {
                        if (batchToEdit) {
                            await batchService.update(batchToEdit.id, data);
                            showToast('Batch updated successfully', 'success');
                        } else {
                            await batchService.create(data);
                            showToast('Batch created successfully', 'success');
                        }
                        loadData();
                        return true;
                    } catch(e) {
                        console.error(e);
                        showToast('Failed to save batch', 'error');
                        return false;
                    }
                }
            });
        };

        document.getElementById('btn-add-batch').addEventListener('click', () => openBatchModal());

        await loadData();
    }
};

export default Batches;
