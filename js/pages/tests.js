import { testService, resultService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { studentService } from '../services/studentService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate } from '../utils.js';

const Tests = {
    async render() {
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
                            <tr><td colspan="6" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    },

    async init() {
        const tbody = document.getElementById('tests-body');
        let batches = [];
        let subjects = [];

        const loadData = async () => {
            try {
                [batches, subjects] = await Promise.all([batchService.getAll(), subjectService.getAll()]);
                const tests = await testService.getAll();
                
                if (tests.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="6">${emptyState('No tests created')}</td></tr>`;
                    return;
                }

                // sort by date desc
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

                        // Save results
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
                        showToast('Marks saved', 'success');
                        return true;
                    }
                });

            } catch (e) {
                console.error(e);
            }
        };

        document.getElementById('btn-add-test').addEventListener('click', () => {
            showModal({
                title: 'Create Test',
                content: `
                    <div class="form-group">
                        <label>Test Name</label>
                        <input type="text" id="t-name" class="form-control" required>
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
                            <select id="t-subject" class="form-control" required>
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
                            <input type="number" id="t-max" class="form-control" required min="1">
                        </div>
                    </div>
                `,
                onSave: async () => {
                    const name = document.getElementById('t-name').value;
                    const batchId = document.getElementById('t-batch').value;
                    const subjectId = document.getElementById('t-subject').value;
                    const date = document.getElementById('t-date').value;
                    const maxMarks = Number(document.getElementById('t-max').value);

                    if (!name || !batchId || !subjectId || !date || !maxMarks || maxMarks <= 0) {
                        showToast('Invalid test details', 'error');
                        return false;
                    }

                    await testService.create({ name, batchId, subjectId, date, maxMarks });
                    showToast('Test created', 'success');
                    loadData();
                    return true;
                }
            });
        });

        await loadData();
    }
};

export default Tests;
