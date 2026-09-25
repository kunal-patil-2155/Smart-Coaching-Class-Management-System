import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate } from '../utils.js';
import { userService } from '../services/userService.js';

const Students = {
    async render() {
        return `
            <div class="dashboard-header" style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: var(--space-6);">
                <div>
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Students</h2>
                    <p style="color: var(--text-secondary);">Manage your student directory and academic assignments.</p>
                </div>
                <button class="btn btn-primary" id="btn-add-student" style="padding: 10px 20px;"><i class="fas fa-user-plus"></i> Add Student</button>
            </div>
            
            <div class="filters-bar" style="margin-bottom: var(--space-6);">
                <div class="form-group" style="flex: 2;">
                    <input type="text" id="search-student" class="form-control" placeholder="Search by name, email, or ID...">
                </div>
                <div class="form-group" style="flex: 1;">
                    <select id="filter-batch" class="form-control">
                        <option value="">All Batches</option>
                    </select>
                </div>
            </div>
            
            <div class="card" style="padding: 0; overflow: hidden;">
                <div class="table-responsive">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Student ID</th>
                                <th>Name & Demographics</th>
                                <th>Contact Info</th>
                                <th>Batch</th>
                                <th>Join Date</th>
                                <th>Status</th>
                                <th style="text-align: right;">Actions</th>
                            </tr>
                        </thead>
                        <tbody id="students-table-body">
                            <tr><td colspan="7" class="text-center" style="padding: var(--space-10);">
                                <div class="loader-container"><div class="spinner"></div></div>
                            </td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    },

    async init() {
        const tbody = document.getElementById('students-table-body');
        const filterBatch = document.getElementById('filter-batch');
        let students = [];
        let batches = [];

        const loadData = async () => {
            try {
                [students, batches] = await Promise.all([
                    studentService.getAll(),
                    batchService.getAll()
                ]);
                
                // Populate batch filter
                const currentFilter = filterBatch.value;
                filterBatch.innerHTML = `<option value="">All Batches</option>` + 
                    batches.map(b => `<option value="${b.id}" ${currentFilter === b.id ? 'selected' : ''}>${b.name}</option>`).join('');
                
                applyFilters();
            } catch (e) {
                tbody.innerHTML = `<tr><td colspan="7">${emptyState('Failed to load data')}</td></tr>`;
            }
        };

        const applyFilters = () => {
            const searchVal = document.getElementById('search-student').value.toLowerCase();
            const batchVal = filterBatch.value;
            
            let filtered = students.filter(s => {
                const matchSearch = (s.name && s.name.toLowerCase().includes(searchVal)) || 
                                    (s.email && s.email.toLowerCase().includes(searchVal)) ||
                                    (s.studentId && s.studentId.toLowerCase().includes(searchVal));
                const matchBatch = batchVal ? s.batchId === batchVal : true;
                return matchSearch && matchBatch;
            });
            renderTable(filtered);
        };

        document.getElementById('search-student').addEventListener('input', applyFilters);
        filterBatch.addEventListener('change', applyFilters);

        const renderTable = (data) => {
            if (data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8">${emptyState('No students found', 'fa-users')}</td></tr>`;
                return;
            }

            tbody.innerHTML = data.map(s => {
                const batch = batches.find(b => b.id === s.batchId);
                
                return `
                <tr>
                    <td>${s.studentId || '-'}</td>
                    <td>
                        <strong><a href="#studentProfile/${s.id}" style="color: var(--primary-color); text-decoration: none;">${s.name || '-'}</a></strong><br>
                        <small class="text-secondary">${s.gender || '-'} | ${s.dob || '-'}</small>
                    </td>
                    <td>
                        ${s.mobile || '-'}<br>
                        <small class="text-secondary">${s.email || '-'}</small>
                    </td>
                    <td>${batch ? batch.name : '-'}</td>
                    <td>${s.joiningDate ? formatDate(s.joiningDate) : '-'}</td>
                    <td><span class="badge ${s.status === 'Active' ? 'badge-success' : 'badge-danger'}">${s.status || 'Active'}</span></td>
                    <td style="text-align: right;">
                        <div class="action-buttons" style="justify-content: flex-end;">
                            <a href="#studentProfile/${s.id}" class="btn-icon" style="color: var(--info-color);" title="View Profile"><i class="fas fa-id-card"></i></a>
                            <button class="btn-icon edit-btn" style="color: var(--primary-color);" data-id="${s.id}" title="Edit"><i class="fas fa-edit"></i></button>
                            ${s.status === 'Active' 
                                ? `<button class="btn-icon delete-btn" style="color: var(--danger-color);" data-id="${s.id}" title="Deactivate"><i class="fas fa-user-slash"></i></button>`
                                : `<button class="btn-icon activate-btn" style="color: var(--success-color);" data-id="${s.id}" title="Reactivate"><i class="fas fa-user-check"></i></button>`
                            }
                            <button class="btn-icon permanent-delete-btn" style="color: var(--danger-color); margin-left: 5px;" data-id="${s.id}" title="Permanent Delete"><i class="fas fa-trash"></i></button>
                        </div>
                    </td>
                </tr>
            `}).join('');

            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const id = e.currentTarget.getAttribute('data-id');
                    const student = students.find(s => s.id === id);
                    if (confirm(`Are you sure you want to deactivate the student record for ${student.name} (${student.studentId || 'No ID'})?\n\nNote: For data integrity, this will safely mark the student as 'Inactive' rather than deleting their historical academic and financial records. Firebase Auth deletion requires server-side Admin SDK access and cannot be performed here.`)) {
                        await studentService.update(id, { status: 'Inactive' });
                        showToast('Student deactivated successfully', 'success');
                        loadData();
                    }
                });
            });

            document.querySelectorAll('.activate-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const id = e.currentTarget.getAttribute('data-id');
                    if (confirm('Are you sure you want to reactivate this student?')) {
                        await studentService.update(id, { status: 'Active' });
                        showToast('Student reactivated successfully', 'success');
                        loadData();
                    }
                });
            });

            document.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const id = e.currentTarget.getAttribute('data-id');
                    const student = students.find(x => x.id === id);
                    openStudentModal(student);
                });
            });

            document.querySelectorAll('.permanent-delete-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const id = e.currentTarget.getAttribute('data-id');
                    const student = students.find(x => x.id === id);
                    if (!student) return;
                    
                    showModal({
                        title: 'Delete Student?',
                        saveText: 'Delete Student',
                        content: `
                            <p>You are about to permanently delete:</p>
                            <p style="margin: 10px 0; padding: 10px; background: var(--bg-color); border-radius: 4px;">
                                <strong>${student.name}</strong><br>
                                Student ID: ${student.studentId || 'No ID'}
                            </p>
                            <p style="color: var(--danger-color); margin-top: 15px; font-weight: bold;">
                                <i class="fas fa-exclamation-triangle"></i> Warning:
                            </p>
                            <p style="color: var(--danger-color); font-size: 13px;">
                                This action will remove the student's coaching-class profile and application identity link.
                                Note: This does not delete the underlying Firebase Authentication account.
                            </p>
                        `,
                        onSave: async () => {
                            try {
                                await studentService.deleteStudentAndIdentity(student.id);
                                showToast('Student profile deleted successfully.', 'success');
                                loadData();
                                return true;
                            } catch (err) {
                                console.error('Delete failed:', err);
                                showToast('Failed to delete student.', 'error');
                                return false;
                            }
                        }
                    });
                });
            });
        };

        const openStudentModal = (student = null) => {
            const batchOptions = batches.map(b => `<option value="${b.id}" ${student && student.batchId === b.id ? 'selected' : ''}>${b.name}</option>`).join('');
            
            showModal({
                title: student ? 'Edit Student' : 'Add New Student',
                content: `
                    <form id="add-student-form">
                        <div class="form-row">
                            <div class="form-group">
                                <label>Student ID</label>
                                <input type="text" id="stu-id" class="form-control" value="${student?.studentId || ''}">
                            </div>
                            <div class="form-group">
                                <label>Status</label>
                                <select id="stu-status" class="form-control">
                                    <option value="Active" ${student?.status === 'Active' ? 'selected' : ''}>Active</option>
                                    <option value="Inactive" ${student?.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Full Name *</label>
                            <input type="text" id="stu-name" class="form-control" required value="${student?.name || ''}">
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Student Login Email *</label>
                                <input type="email" id="stu-email" class="form-control" required value="${student?.email || ''}">
                            </div>
                            <div class="form-group">
                                <label>Mobile *</label>
                                <input type="text" id="stu-mobile" class="form-control" required value="${student?.mobile || ''}">
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Gender</label>
                                <select id="stu-gender" class="form-control">
                                    <option value="Male" ${student?.gender === 'Male' ? 'selected' : ''}>Male</option>
                                    <option value="Female" ${student?.gender === 'Female' ? 'selected' : ''}>Female</option>
                                    <option value="Other" ${student?.gender === 'Other' ? 'selected' : ''}>Other</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Date of Birth</label>
                                <input type="date" id="stu-dob" class="form-control" value="${student?.dob || ''}">
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Address</label>
                            <textarea id="stu-address" class="form-control" rows="2">${student?.address || ''}</textarea>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Assign Batch *</label>
                                <select id="stu-batch" class="form-control" required>
                                    <option value="">Select Batch...</option>
                                    ${batchOptions}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Joining Date</label>
                                <input type="date" id="stu-join" class="form-control" value="${student?.joiningDate || new Date().toISOString().split('T')[0]}">
                            </div>
                        </div>
                    </form>
                `,
                onSave: async () => {
                    const data = {
                        studentId: document.getElementById('stu-id').value,
                        name: document.getElementById('stu-name').value,
                        email: document.getElementById('stu-email').value,
                        mobile: document.getElementById('stu-mobile').value,
                        gender: document.getElementById('stu-gender').value,
                        dob: document.getElementById('stu-dob').value,
                        address: document.getElementById('stu-address').value,
                        batchId: document.getElementById('stu-batch').value,
                        joiningDate: document.getElementById('stu-join').value,
                        status: document.getElementById('stu-status').value
                    };
                    
                    if(!data.name || !data.email || !data.batchId || !data.mobile) {
                        showToast('Please fill required fields (Name, Email, Mobile, Batch)', 'error');
                        return false;
                    }

                    // Normalize email
                    data.email = data.email.trim().toLowerCase();

                    if (student) {
                        await studentService.update(student.id, data);
                        showToast('Student updated successfully', 'success');
                    } else {
                        await studentService.create(data);
                        showToast('Student profile created successfully', 'success');
                    }
                    
                    loadData();
                    return true;
                }
            });
        };

        document.getElementById('btn-add-student').addEventListener('click', () => openStudentModal());

        await loadData();
    }
};

export default Students;
