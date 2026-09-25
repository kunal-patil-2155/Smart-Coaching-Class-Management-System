import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { courseService, yearService, semesterService } from '../services/academicService.js';
import { attendanceService } from '../services/attendanceService.js';
import { feeService, paymentService, testService, resultService } from '../services/extraServices.js';
import { settingsService } from '../services/settingsService.js';
import { emptyState, formatCurrency, formatDate } from '../utils.js';
import { showToast } from '../components/toast.js';

const Reports = {
    async render() {
        return `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Reports</h3>
                    <button class="btn btn-outline" id="btn-print" style="display: none;"><i class="fas fa-print"></i> Print / PDF</button>
                </div>
                <div class="filters-bar" style="flex-wrap: wrap; gap: 10px;">
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Report Type</label>
                        <select id="report-type" class="form-control">
                            <option value="students">Students Report</option>
                            <option value="fees">Fees Summary Report</option>
                            <option value="attendance">Attendance Report</option>
                            <option value="tests">Tests & Results Report</option>
                        </select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Course</label>
                        <select id="report-course" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Year</label>
                        <select id="report-year" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Semester</label>
                        <select id="report-sem" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Batch</label>
                        <select id="report-batch" class="form-control"><option value="">All Batches</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Student</label>
                        <select id="report-student" class="form-control"><option value="">All Students</option></select>
                    </div>
                    <div class="form-group" style="display: flex; align-items: flex-end;">
                        <button class="btn btn-primary" id="btn-generate-report">Generate</button>
                    </div>
                </div>
                <div id="report-output" style="margin-top: 20px;">
                    ${emptyState('Select filters and click generate', 'fa-chart-pie')}
                </div>
            </div>
        `;
    },

    async init() {
        const selectCourse = document.getElementById('report-course');
        const selectYear = document.getElementById('report-year');
        const selectSem = document.getElementById('report-sem');
        const selectBatch = document.getElementById('report-batch');
        const selectStudent = document.getElementById('report-student');
        const btnPrint = document.getElementById('btn-print');
        let instSettings = { name: 'Smart Coaching Classes' };

        let allCourses = [], allYears = [], allSems = [], allBatches = [], allStudents = [];

        try {
            [allCourses, allYears, allSems, allBatches, allStudents, instSettings] = await Promise.all([
                courseService.getAll(), yearService.getAll(), semesterService.getAll(),
                batchService.getAll(), studentService.getAll(), settingsService.getInstituteSettings()
            ]);
            if (!instSettings) instSettings = { name: 'Smart Coaching Classes' };

            const populateSelect = (el, items, defaultText = 'All') => {
                el.innerHTML = `<option value="">${defaultText}</option>` + 
                    items.map(i => `<option value="${i.id}">${i.name || i.studentId}</option>`).join('');
            };

            populateSelect(selectCourse, allCourses);
            populateSelect(selectYear, allYears);
            populateSelect(selectSem, allSems);

            const updateFilters = () => {
                const cId = selectCourse.value;
                const yId = selectYear.value;
                const sId = selectSem.value;
                const bId = selectBatch.value;

                let filteredBatches = allBatches;
                if (cId) filteredBatches = filteredBatches.filter(b => b.courseId === cId);
                if (yId) filteredBatches = filteredBatches.filter(b => b.yearId === yId);
                if (sId) filteredBatches = filteredBatches.filter(b => b.semesterId === sId);

                const batchIds = filteredBatches.map(b => b.id);
                
                let filteredStudents = allStudents;
                if (bId) {
                    filteredStudents = filteredStudents.filter(s => s.batchId === bId);
                } else if (cId || yId || sId) {
                    filteredStudents = filteredStudents.filter(s => batchIds.includes(s.batchId));
                }

                if (!bId) {
                    populateSelect(selectBatch, filteredBatches, 'All Batches');
                }

                populateSelect(selectStudent, filteredStudents.map(s => ({id: s.id, name: s.name + ' (' + s.studentId + ')'})), 'All Students');
            };

            updateFilters();

            selectCourse.addEventListener('change', () => { selectBatch.value = ''; selectStudent.value = ''; updateFilters(); });
            selectYear.addEventListener('change', () => { selectBatch.value = ''; selectStudent.value = ''; updateFilters(); });
            selectSem.addEventListener('change', () => { selectBatch.value = ''; selectStudent.value = ''; updateFilters(); });
            selectBatch.addEventListener('change', () => { selectStudent.value = ''; updateFilters(); });

        } catch (err) {
            console.error(err);
        }

        btnPrint.addEventListener('click', () => {
            window.print();
        });

        const generateReportShell = (title, filtersSummary, contentHTML) => {
            const d = new Date();
            const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
            
            const contactParts = [];
            if (instSettings.address) contactParts.push(instSettings.address);
            if (instSettings.phone) contactParts.push(instSettings.phone);
            if (instSettings.email) contactParts.push(instSettings.email);
            const contactStr = contactParts.join(' | ');

            return `
                <div class="report-document">
                    <div class="report-header">
                        <h1 class="inst-name">${instSettings.name || 'Smart Coaching Classes'}</h1>
                        ${contactStr ? `<p class="inst-contact">${contactStr}</p>` : ''}
                        <hr class="report-divider">
                        <h2 class="report-title">${title}</h2>
                        <div class="report-meta">
                            <div class="report-meta-left">
                                ${filtersSummary ? `<p><strong>Filters Applied:</strong><br>${filtersSummary}</p>` : `<p><strong>Filters Applied:</strong> All Records</p>`}
                            </div>
                            <div class="report-meta-right">
                                <p><strong>Generated on:</strong><br>${dateStr}</p>
                            </div>
                        </div>
                    </div>
                    
                    <div class="report-content">
                        ${contentHTML}
                    </div>

                    <div class="report-footer">
                        <p>Generated by ${instSettings.name || 'Smart Coaching Class Management System'}</p>
                        <p class="page-number-placeholder"></p>
                    </div>
                </div>
            `;
        };

        document.getElementById('btn-generate-report').addEventListener('click', async () => {
            const type = document.getElementById('report-type').value;
            const output = document.getElementById('report-output');
            
            const selectedCourseId = selectCourse.value;
            const selectedYearId = selectYear.value;
            const selectedSemId = selectSem.value;
            const selectedBatchId = selectBatch.value;
            const selectedStudentId = selectStudent.value;

            // Generate filter summary text
            const filtersArr = [];
            if (selectedCourseId) filtersArr.push('Course: ' + (allCourses.find(c => c.id === selectedCourseId)?.name || ''));
            if (selectedYearId) filtersArr.push('Year: ' + (allYears.find(y => y.id === selectedYearId)?.name || ''));
            if (selectedSemId) filtersArr.push('Semester: ' + (allSems.find(s => s.id === selectedSemId)?.name || ''));
            if (selectedBatchId) filtersArr.push('Batch: ' + (allBatches.find(b => b.id === selectedBatchId)?.name || ''));
            if (selectedStudentId) filtersArr.push('Student: ' + (allStudents.find(s => s.id === selectedStudentId)?.name || ''));
            const filtersSummary = filtersArr.join('<br>');

            // Filter down the students based on selections
            let targetStudents = allStudents;
            let targetBatches = allBatches;

            if (selectedCourseId) targetBatches = targetBatches.filter(b => b.courseId === selectedCourseId);
            if (selectedYearId) targetBatches = targetBatches.filter(b => b.yearId === selectedYearId);
            if (selectedSemId) targetBatches = targetBatches.filter(b => b.semesterId === selectedSemId);
            if (selectedBatchId) targetBatches = targetBatches.filter(b => b.id === selectedBatchId);
            
            const targetBatchIds = targetBatches.map(b => b.id);

            if (selectedStudentId) {
                targetStudents = targetStudents.filter(s => s.id === selectedStudentId);
            } else {
                targetStudents = targetStudents.filter(s => targetBatchIds.includes(s.batchId));
            }
            const targetStudentIds = targetStudents.map(s => s.id);

            output.innerHTML = `<div class="loader-container"><div class="spinner"></div></div>`;
            btnPrint.style.display = 'none';

            try {
                if (targetStudents.length === 0 && type !== 'tests') {
                    output.innerHTML = generateReportShell('Report', filtersSummary, `<p style="text-align: center; padding: 20px;">No records found for the selected filters.</p>`);
                    btnPrint.style.display = 'inline-block';
                    return;
                }

                if (type === 'students') {
                    const content = `
                        <div class="stats-grid" style="margin-bottom: 20px;">
                            <div class="stat-card"><div class="stat-info"><h3>Total Students</h3><p>${targetStudents.length}</p></div></div>
                        </div>
                        <div class="table-responsive">
                            <table class="table">
                                <thead><tr><th>Name</th><th>ID</th><th>Email</th><th>Batch</th></tr></thead>
                                <tbody>
                                    ${targetStudents.map(s => {
                                        const b = allBatches.find(x => x.id === s.batchId);
                                        return `<tr><td>${s.name}</td><td>${s.studentId}</td><td>${s.email}</td><td>${b ? b.name : '-'}</td></tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    output.innerHTML = generateReportShell('Students Report', filtersSummary, content);
                    btnPrint.style.display = 'inline-block';

                } else if (type === 'fees') {
                    const fees = await feeService.getAll();
                    const payments = await paymentService.getAll();
                    
                    const filteredFees = fees.filter(f => targetStudentIds.includes(f.studentId));
                    const filteredPayments = payments.filter(p => targetStudentIds.includes(p.studentId));
                    
                    let totalExpected = 0;
                    let totalCollected = 0;

                    filteredFees.forEach(f => totalExpected += Number(f.totalAmount));
                    filteredPayments.forEach(p => totalCollected += Number(p.amount));
                    
                    const totalPending = totalExpected - totalCollected;

                    const content = `
                        <div class="stats-grid" style="margin-bottom: 20px;">
                            <div class="stat-card"><div class="stat-info"><h3>Total Expected</h3><p>${formatCurrency(totalExpected)}</p></div></div>
                            <div class="stat-card"><div class="stat-info"><h3>Total Collected</h3><p>${formatCurrency(totalCollected)}</p></div></div>
                            <div class="stat-card"><div class="stat-info"><h3>Total Pending</h3><p>${formatCurrency(totalPending > 0 ? totalPending : 0)}</p></div></div>
                        </div>
                        <div class="table-responsive">
                            <table class="table">
                                <thead><tr><th>Student</th><th>ID</th><th>Total Fee</th><th>Paid</th><th>Pending</th></tr></thead>
                                <tbody>
                                    ${targetStudents.map(s => {
                                        const sFees = filteredFees.filter(f => f.studentId === s.id);
                                        const sPayments = filteredPayments.filter(p => p.studentId === s.id);
                                        const sTotal = sFees.length > 0 ? Number(sFees[0].totalAmount) : 0;
                                        const sPaid = sPayments.reduce((sum, p) => sum + Number(p.amount), 0);
                                        const sPending = sTotal - sPaid;
                                        return `<tr>
                                            <td>${s.name}</td>
                                            <td>${s.studentId}</td>
                                            <td>${formatCurrency(sTotal)}</td>
                                            <td>${formatCurrency(sPaid)}</td>
                                            <td>${formatCurrency(sPending > 0 ? sPending : 0)}</td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    output.innerHTML = generateReportShell('Fees Summary Report', filtersSummary, content);
                    btnPrint.style.display = 'inline-block';

                } else if (type === 'attendance') {
                    const attendance = await attendanceService.getAll();
                    const filteredAtt = attendance.filter(a => targetStudentIds.includes(a.studentId));
                    
                    const totalSessions = filteredAtt.length;
                    const presentCount = filteredAtt.filter(a => String(a.status).toLowerCase() === 'present').length;
                    const pct = totalSessions ? Math.round((presentCount/totalSessions)*100) : 0;

                    const content = `
                        <div class="stats-grid" style="margin-bottom: 20px;">
                            <div class="stat-card"><div class="stat-info"><h3>Total Records</h3><p>${totalSessions}</p></div></div>
                            <div class="stat-card"><div class="stat-info"><h3>Present Count</h3><p>${presentCount}</p></div></div>
                            <div class="stat-card"><div class="stat-info"><h3>Overall %</h3><p>${pct}%</p></div></div>
                        </div>
                        <div class="table-responsive">
                            <table class="table">
                                <thead><tr><th>Student</th><th>ID</th><th>Total Sessions</th><th>Present</th><th>%</th></tr></thead>
                                <tbody>
                                    ${targetStudents.map(s => {
                                        const sAtt = filteredAtt.filter(a => a.studentId === s.id);
                                        const sTotal = sAtt.length;
                                        const sPres = sAtt.filter(a => String(a.status).toLowerCase() === 'present').length;
                                        const sPct = sTotal ? Math.round((sPres/sTotal)*100) : 0;
                                        return `<tr>
                                            <td>${s.name}</td>
                                            <td>${s.studentId}</td>
                                            <td>${sTotal}</td>
                                            <td>${sPres}</td>
                                            <td>${sPct}%</td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    output.innerHTML = generateReportShell('Attendance Report', filtersSummary, content);
                    btnPrint.style.display = 'inline-block';

                } else if (type === 'tests') {
                    const tests = await testService.getAll();
                    const results = await resultService.getAll();

                    const targetTests = tests.filter(t => targetBatchIds.includes(t.batchId));
                    const targetTestIds = targetTests.map(t => t.id);

                    const filteredResults = results.filter(r => targetTestIds.includes(r.testId) && targetStudentIds.includes(r.studentId));

                    if (filteredResults.length === 0) {
                        output.innerHTML = generateReportShell('Tests & Results Report', filtersSummary, `<p style="text-align: center; padding: 20px;">No records found for the selected filters.</p>`);
                        btnPrint.style.display = 'inline-block';
                        return;
                    }

                    const content = `
                        <div class="stats-grid" style="margin-bottom: 20px;">
                            <div class="stat-card"><div class="stat-info"><h3>Tests in Scope</h3><p>${targetTests.length}</p></div></div>
                            <div class="stat-card"><div class="stat-info"><h3>Results Recorded</h3><p>${filteredResults.length}</p></div></div>
                        </div>
                        <div class="table-responsive">
                            <table class="table">
                                <thead><tr><th>Student</th><th>ID</th><th>Test</th><th>Score</th><th>%</th></tr></thead>
                                <tbody>
                                    ${filteredResults.map(r => {
                                        const s = targetStudents.find(x => x.id === r.studentId);
                                        const t = targetTests.find(x => x.id === r.testId);
                                        if (!s || !t) return '';
                                        const pct = ((r.obtainedMarks / r.maxMarks) * 100).toFixed(1);
                                        return `<tr>
                                            <td>${s.name}</td>
                                            <td>${s.studentId}</td>
                                            <td>${t.name}</td>
                                            <td>${r.obtainedMarks} / ${r.maxMarks}</td>
                                            <td>${pct}%</td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    output.innerHTML = generateReportShell('Tests & Results Report', filtersSummary, content);
                    btnPrint.style.display = 'inline-block';
                }
            } catch (err) {
                console.error(err);
                output.innerHTML = `<div class="report-document" style="text-align: center; color: var(--danger-color); padding: 40px;"><h3>Error Generating Report</h3><p>Could not load data from the database.</p></div>`;
            }
        });
    }
};

export default Reports;
