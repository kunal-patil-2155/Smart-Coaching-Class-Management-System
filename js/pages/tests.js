import { testService, resultService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { studentService } from '../services/studentService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate } from '../utils.js';

const Tests = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        if (isAdmin) {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Tests & Exams</h2>
                    <p style="color: var(--text-secondary);">Create and manage academic tests.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Tests</h3>
                        <button class="btn btn-primary" id="btn-add-test"><i class="fas fa-plus"></i> Create Test</button>
                    </div>
                    <div class="table-responsive">
                        <table class="table">
                            <thead>
                                <tr>
                                    <th>Test Name</th>
                                    <th>Batch</th>
                                    <th>Subject</th>
                                    <th>Date</th>
                                    <th>Max Marks</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="tests-body">
                                <tr><td colspan="6" class="text-center"><div class="spinner"></div></td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">My Tests</h2>
                    <p style="color: var(--text-secondary);">View upcoming and past tests.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Scheduled Tests</h3>
                    </div>
                    <div id="student-tests-area" style="padding: var(--space-4);">
                        <div class="loader-container"><div class="spinner"></div></div>
                    </div>
                </div>
            `;
        }
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';

        if (!isAdmin) {
            const area = document.getElementById('student-tests-area');
            const studentId = window.currentUserProfile?.studentDocId;
            const batchId = window.currentUserProfile?.batchId;

            if (!batchId) {
                area.innerHTML = emptyState('Student batch not found', 'fa-file-alt');
                return;
            }

            try {
                const [tests, subjects, results] = await Promise.all([
                    testService.getByBatch(batchId),
                    subjectService.getAll(),
                    resultService.getByStudent(studentId)
                ]);

                if (tests.length === 0) {
                    area.innerHTML = emptyState('No tests available yet', 'fa-file-alt');
                    return;
                }

                tests.sort((a, b) => new Date(b.date) - new Date(a.date));

                area.innerHTML = `
                    <div style="display: flex; flex-direction: column; gap: var(--space-4);">
                        ${tests.map(t => {
                            const subject = subjects.find(s => s.id === t.subjectId);
                            const result = results.find(r => r.testId === t.id);
                            
                            let statusBadge = '';
                            let resultDisplay = '';
                            let borderClass = 'var(--border-color)';

                            if (result) {
                                const pct = ((result.obtainedMarks / t.maxMarks) * 100).toFixed(1);
                                let pctClass = 'badge-success';
                                borderClass = 'var(--success-color)';
                                if (pct < 40) { pctClass = 'badge-danger'; borderClass = 'var(--danger-color)'; }
                                else if (pct < 60) { pctClass = 'badge-warning'; borderClass = 'var(--warning-color)'; }
                                
                                statusBadge = `<span class="badge badge-success">Evaluated</span>`;
                                resultDisplay = `
                                    <div style="text-align: right;">
                                        <div style="font-weight: 700; font-size: 18px;">${result.obtainedMarks} <span style="font-size: 14px; color: var(--text-secondary); font-weight: normal;">/ ${t.maxMarks}</span></div>
                                        <span class="badge ${pctClass}" style="font-size: 12px; margin-top: 4px;">${pct}%</span>
                                    </div>
                                `;
                            } else {
                                const testDate = new Date(t.date);
                                const today = new Date();
                                testDate.setHours(0,0,0,0);
                                today.setHours(0,0,0,0);
                                
                                if (testDate > today) {
                                    statusBadge = `<span class="badge badge-primary">Upcoming</span>`;
                                    borderClass = 'var(--primary-color)';
                                } else {
                                    statusBadge = `<span class="badge badge-warning">Pending Evaluation</span>`;
                                }
                                
                                resultDisplay = `
                                    <div style="text-align: right; color: var(--text-secondary);">
                                        <div style="font-size: 14px;">Max Marks</div>
                                        <div style="font-weight: 600; font-size: 16px;">${t.maxMarks}</div>
                                    </div>
                                `;
                            }

                            return `
                            <div style="padding: var(--space-4); border: 1px solid var(--border-color); border-radius: var(--radius-md); border-left: 4px solid ${borderClass}; background: var(--surface-color); display: flex; justify-content: space-between; align-items: center; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 10px;">
                                <div>
                                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                                        <h4 style="margin: 0; font-size: 16px;">${t.name}</h4>
                                        ${statusBadge}
                                    </div>
                                    <p style="margin: 0; font-size: 13px; color: var(--text-secondary);">
                                        <i class="fas fa-book" style="width: 16px;"></i> ${subject ? subject.name : '-'} &nbsp;|&nbsp; 
                                        <i class="fas fa-calendar" style="width: 16px;"></i> ${formatDate(t.date)}
                                    </p>
                                </div>
                                ${resultDisplay}
                            </div>
                            `;
                        }).join('')}
                    </div>
                `;

            } catch (err) {
                console.error(err);
                area.innerHTML = emptyState('Unable to load tests', 'fa-exclamation-triangle');
            }
            return;
        }

        // Admin Implementation
        const tbody = document.getElementById('tests-body');
        let batches = [];
        let subjects = [];

        const loadData = async () => {
            try {
                [batches, subjects] = await Promise.all([batchService.getAll(), subjectService.getAll()]);
                const tests = await testService.getAll();

                if (tests.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="6" class="text-center">${emptyState('No tests available yet')}</td></tr>`;
                    return;
                }

                tests.sort((a, b) => new Date(b.date) - new Date(a.date));

                tbody.innerHTML = tests.map(t => {
                    const batch = batches.find(b => b.id === t.batchId);
                    const subject = subjects.find(s => s.id === t.subjectId);
                    
                    return `
                    <tr>
                        <td><strong>${t.name}</strong></td>
                        <td>${batch ? batch.name : '-'}</td>
                        <td>${subject ? subject.name : '-'}</td>
                        <td>${formatDate(t.date)}</td>
                        <td>${t.maxMarks}</td>
                        <td>
                            <div class="action-buttons">
                                <button class="btn btn-outline btn-sm btn-marks" data-id="${t.id}" data-batch="${t.batchId}" data-max="${t.maxMarks}">Enter Marks</button>
                                <button class="btn-icon text-danger btn-del" data-id="${t.id}"><i class="fas fa-trash"></i></button>
                            </div>
                        </td>
                    </tr>
                    `;
                }).join('');

                document.querySelectorAll('.btn-del').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        if (confirm('Delete test? Associated results will also be deleted.')) {
                            const testId = e.currentTarget.getAttribute('data-id');
                            const existingResults = await resultService.getByTest(testId);
                            for (const result of existingResults) {
                                await resultService.delete(result.id);
                            }
                            await testService.delete(testId);
                            loadData();
                        }
                    });
                });

                document.querySelectorAll('.btn-marks').forEach(btn => {
                    btn.addEventListener('click', (e) => openMarksModal(
                        e.currentTarget.getAttribute('data-id'), 
                        e.currentTarget.getAttribute('data-batch'),
                        Number(e.currentTarget.getAttribute('data-max'))
                    ));
                });

            } catch (err) {
                console.error(err);
                tbody.innerHTML = `<tr><td colspan="6" class="text-center">Error loading tests</td></tr>`;
            }
        };

        const openMarksModal = async (testId, batchId, maxMarks) => {
            try {
                const students = await studentService.getByBatch(batchId);
                const existingResults = await resultService.getByTest(testId);
                
                const resMap = {};
                existingResults.forEach(r => resMap[r.studentId] = r);

                let formHTML = students.map(s => `
                    <div class="form-row align-items-center" style="margin-bottom: 10px; border-bottom: 1px solid var(--border-color); padding-bottom: 5px;">
                        <div style="flex: 2;">${s.name}</div>
                        <div style="flex: 1;">
                            <input type="number" class="form-control mark-input" data-student="${s.id}" data-result="${resMap[s.id]?.id || ''}" value="${resMap[s.id]?.obtainedMarks || ''}" max="${maxMarks}" min="0" placeholder="Marks">
                        </div>
                    </div>
                `).join('');

                if(students.length === 0) formHTML = emptyState('No students in this batch');

                showModal({
                    title: 'Enter Marks (Max: ' + maxMarks + ')',
                    content: `<div style="max-height: 60vh; overflow-y: auto;">${formHTML}</div>`,
                    onSave: async () => {
                        const inputs = document.querySelectorAll('.mark-input');
                        let hasError = false;
                        
                        const updates = [];
                        inputs.forEach(inp => {
                            const val = inp.value;
                            if (val !== '') {
                                const num = Number(val);
                                if (num < 0 || num > maxMarks) hasError = true;
                                updates.push({
                                    studentId: inp.getAttribute('data-student'),
                                    resultId: inp.getAttribute('data-result'),
                                    obtainedMarks: num,
                                    testId, maxMarks
                                });
                            }
                        });

                        if (hasError) {
                            showToast('Marks cannot be negative or greater than max marks', 'error');
                            return false;
                        }

                        try {
                            for (let u of updates) {
                                if (u.resultId) {
                                    await resultService.update(u.resultId, { obtainedMarks: u.obtainedMarks });
                                } else {
                                    await resultService.create({ 
                                        testId: u.testId, 
                                        studentId: u.studentId, 
                                        obtainedMarks: u.obtainedMarks, 
                                        maxMarks: u.maxMarks 
                                    });
                                }
                            }
                            showToast('Marks saved successfully', 'success');
                            return true;
                        } catch (e) {
                            console.error(e);
                            showToast('Failed to save marks', 'error');
                            return false;
                        }
                    }
                });
            } catch (err) {
                console.error(err);
                showToast('Failed to load students for marking', 'error');
            }
        };

        document.getElementById('btn-add-test').addEventListener('click', () => {
            showModal({
                title: 'Create New Test',
                content: `
                    <div class="form-group">
                        <label>Test Name</label>
                        <input type="text" id="t-name" class="form-control" required placeholder="e.g. Unit Test 1">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Batch</label>
                            <select id="t-batch" class="form-control" required>
                                ${batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Subject</label>
                            <select id="t-subj" class="form-control" required>
                                ${subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Date</label>
                            <input type="date" id="t-date" class="form-control" required>
                        </div>
                        <div class="form-group">
                            <label>Max Marks</label>
                            <input type="number" id="t-max" class="form-control" required min="1" value="100">
                        </div>
                    </div>
                `,
                onSave: async () => {
                    const name = document.getElementById('t-name').value;
                    const batchId = document.getElementById('t-batch').value;
                    const subjectId = document.getElementById('t-subj').value;
                    const date = document.getElementById('t-date').value;
                    const maxMarks = Number(document.getElementById('t-max').value);

                    if (!name || !batchId || !subjectId || !date || !maxMarks) {
                        showToast('Please fill all fields', 'error');
                        return false;
                    }

                    try {
                        await testService.create({ name, batchId, subjectId, date, maxMarks });
                        showToast('Test created successfully', 'success');
                        loadData();
                        return true;
                    } catch (e) {
                        console.error(e);
                        showToast('Failed to create test', 'error');
                        return false;
                    }
                }
            });
        });

        await loadData();
    }
};

export default Tests;
