import { testService, resultService } from '../services/extraServices.js';
import { studentService } from '../services/studentService.js';
import { subjectService } from '../services/academicService.js';
import { batchService } from '../services/batchService.js';
import { emptyState, formatDate } from '../utils.js';
import { showToast } from '../components/toast.js';

const Results = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        if (isAdmin) {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Results</h2>
                    <p style="color: var(--text-secondary);">Record and analyze student test performance.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Manage Results</h3>
                    </div>
                    <div class="filters-bar">
                        <div class="form-group" style="flex: 1;">
                            <label>Select Test</label>
                            <select id="admin-test-select" class="form-control">
                                <option value="">Loading Tests...</option>
                            </select>
                        </div>
                        <div class="form-group" style="display: flex; align-items: flex-end;">
                            <button class="btn btn-primary" id="btn-save-admin-marks" style="display: none;">Save Marks</button>
                        </div>
                    </div>
                    <div id="results-area">
                        ${emptyState('Select a test to view or edit results', 'fa-award')}
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">My Results</h2>
                    <p style="color: var(--text-secondary);">Your academic performance.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Test Results</h3>
                    </div>
                    <div id="results-area" style="padding: 0;">
                        <div class="loader-container" style="padding: var(--space-6);"><div class="spinner"></div></div>
                    </div>
                </div>
            `;
        }
    },

    async init() {
        const area = document.getElementById('results-area');
        const isAdmin = window.currentUserRole === 'admin';

        if (isAdmin) {
            try {
                const tests = await testService.getAll();
                const batches = await batchService.getAll();
                const select = document.getElementById('admin-test-select');
                const btnSave = document.getElementById('btn-save-admin-marks');
                
                tests.sort((a, b) => new Date(b.date) - new Date(a.date));
                
                if (tests.length === 0) {
                    select.innerHTML = '<option value="">No tests available</option>';
                    return;
                }
                
                select.innerHTML = '<option value="">-- Select Test --</option>' + tests.map(t => {
                    const batch = batches.find(b => b.id === t.batchId);
                    return `<option value="${t.id}" data-batch="${t.batchId}" data-max="${t.maxMarks}">
                        ${t.name} (${formatDate(t.date)}) - ${batch ? batch.name : 'Unknown Batch'}
                    </option>`;
                }).join('');

                let currentTestId = null;
                let currentMaxMarks = null;
                let currentResults = [];
                let currentStudents = [];

                select.addEventListener('change', async (e) => {
                    const option = select.options[select.selectedIndex];
                    const testId = option.value;
                    if (!testId) {
                        area.innerHTML = emptyState('Select a test to view or edit results', 'fa-award');
                        btnSave.style.display = 'none';
                        return;
                    }

                    area.innerHTML = `<div class="loader-container"><div class="spinner"></div></div>`;
                    const batchId = option.getAttribute('data-batch');
                    currentMaxMarks = Number(option.getAttribute('data-max'));
                    currentTestId = testId;

                    try {
                        [currentStudents, currentResults] = await Promise.all([
                            studentService.getByBatch(batchId),
                            resultService.getByTest(testId)
                        ]);

                        if (currentStudents.length === 0) {
                            area.innerHTML = emptyState("No students found in this test's batch");
                            btnSave.style.display = 'none';
                            return;
                        }

                        const resMap = {};
                        currentResults.forEach(r => resMap[r.studentId] = r);

                        const html = `
                            <div class="table-responsive">
                                <table class="table">
                                    <thead>
                                        <tr>
                                            <th>Student Name</th>
                                            <th>Marks Obtained</th>
                                            <th>Max Marks</th>
                                            <th>Percentage</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${currentStudents.map(s => {
                                            const r = resMap[s.id];
                                            const obtained = r ? r.obtainedMarks : '';
                                            const pct = r ? ((r.obtainedMarks / currentMaxMarks) * 100).toFixed(1) + '%' : '-';
                                            return `
                                            <tr>
                                                <td>${s.name}</td>
                                                <td>
                                                    <input type="number" class="form-control mark-input" style="width: 100px;" 
                                                        data-student="${s.id}" data-result="${r ? r.id : ''}" 
                                                        value="${obtained}" max="${currentMaxMarks}" min="0">
                                                </td>
                                                <td>${currentMaxMarks}</td>
                                                <td>${pct}</td>
                                            </tr>
                                            `;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `;
                        area.innerHTML = html;
                        btnSave.style.display = 'block';

                    } catch(err) {
                        console.error(err);
                        area.innerHTML = emptyState('Error loading test data');
                        btnSave.style.display = 'none';
                    }
                });

                btnSave.addEventListener('click', async () => {
                    const inputs = document.querySelectorAll('.mark-input');
                    let hasError = false;
                    const updates = [];
                    
                    inputs.forEach(inp => {
                        const val = inp.value;
                        if (val !== '') {
                            const num = Number(val);
                            if (num < 0 || num > currentMaxMarks) hasError = true;
                            updates.push({
                                studentId: inp.getAttribute('data-student'),
                                resultId: inp.getAttribute('data-result'),
                                obtainedMarks: num,
                                testId: currentTestId,
                                maxMarks: currentMaxMarks
                            });
                        }
                    });

                    if (hasError) {
                        showToast('Marks cannot be negative or greater than max marks', 'error');
                        return;
                    }

                    btnSave.disabled = true;
                    btnSave.textContent = 'Saving...';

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
                        showToast('Results saved successfully', 'success');
                        select.dispatchEvent(new Event('change'));
                    } catch (e) {
                        console.error(e);
                        showToast('Failed to save results', 'error');
                    } finally {
                        btnSave.disabled = false;
                        btnSave.textContent = 'Save Marks';
                    }
                });

            } catch (e) {
                console.error(e);
                area.innerHTML = emptyState('Error loading tests');
            }

        } else {
            // Student View
            try {
                let studentDocId = window.currentUserProfile?.studentDocId;
                if (!studentDocId) {
                    area.innerHTML = emptyState('Student profile not found');
                    return;
                }

                const results = await resultService.getByStudent(studentDocId);
                const student = await studentService.getById(studentDocId);
                
                if (results.length === 0) {
                    area.innerHTML = emptyState('No results available yet', 'fa-award');
                    return;
                }

                const [tests, subjects] = await Promise.all([
                    student?.batchId ? testService.getByBatch(student.batchId) : testService.getAll(),
                    subjectService.getAll()
                ]);
                
                results.sort((a,b) => {
                    const tA = tests.find(t=>t.id===a.testId);
                    const tB = tests.find(t=>t.id===b.testId);
                    const dA = tA?.date ? new Date(tA.date).getTime() : 0;
                    const dB = tB?.date ? new Date(tB.date).getTime() : 0;
                    return dB - dA;
                });

                const html = `
                    <div style="display: flex; flex-direction: column; gap: var(--space-4); padding: var(--space-4);">
                        ${results.map(r => {
                            const test = tests.find(t => t.id === r.testId);
                            if(!test) return '';
                            const subject = subjects.find(s => s.id === test.subjectId);
                            const pct = ((r.obtainedMarks / r.maxMarks) * 100).toFixed(1);
                            
                            let badgeClass = 'badge-success';
                            let borderClass = 'var(--success-color)';
                            if (pct < 40) { badgeClass = 'badge-danger'; borderClass = 'var(--danger-color)'; }
                            else if (pct < 60) { badgeClass = 'badge-warning'; borderClass = 'var(--warning-color)'; }

                            return `
                            <div style="padding: var(--space-4); border: 1px solid var(--border-color); border-radius: var(--radius-md); border-left: 4px solid ${borderClass}; display: flex; justify-content: space-between; align-items: center; background: var(--surface-color); box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 10px;">
                                <div>
                                    <h4 style="margin: 0 0 8px 0; font-size: 16px;">${test.name}</h4>
                                    <p style="margin: 0; font-size: 13px; color: var(--text-secondary);"><i class="fas fa-book"></i> ${subject ? subject.name : '-'} &nbsp;|&nbsp; <i class="fas fa-calendar"></i> ${formatDate(test.date)}</p>
                                </div>
                                <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end; min-width: 100px;">
                                    <div style="font-weight: 700; font-size: 18px; margin-bottom: 4px;">${r.obtainedMarks} <span style="font-size: 14px; color: var(--text-secondary); font-weight: normal;">/ ${r.maxMarks}</span></div>
                                    <span class="badge ${badgeClass}" style="font-size: 12px; padding: 4px 8px;">${pct}%</span>
                                </div>
                            </div>
                            `;
                        }).join('')}
                    </div>
                `;
                area.innerHTML = html;

            } catch (err) {
                console.error(err);
                area.innerHTML = emptyState('Unable to load results', 'fa-exclamation-triangle');
            }
        }
    }
};

export default Results;
