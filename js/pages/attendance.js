import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { studentService } from '../services/studentService.js';
import { attendanceService } from '../services/attendanceService.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate } from '../utils.js';

const Attendance = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        const title = isAdmin ? 'Manage Attendance' : 'My Attendance';
        const desc = isAdmin ? 'Track and manage student daily attendance.' : 'View your daily attendance records.';
        const headerHTML = `
            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">${isAdmin ? 'Attendance' : 'My Attendance'}</h2>
                <p style="color: var(--text-secondary);">${desc}</p>
            </div>
        `;

        if (!isAdmin) {
            return `
            ${headerHTML}
            <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Attendance Overview</h3>
                    </div>
                    <div class="stats-grid">
                        <div class="stat-card">
                            <div class="stat-icon"><i class="fas fa-calendar-check"></i></div>
                            <div class="stat-info"><h3>Overall Attendance</h3><p id="student-att-percent">Loading...</p></div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-icon"><i class="fas fa-check"></i></div>
                            <div class="stat-info"><h3>Present</h3><p id="student-att-present">Loading...</p></div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-icon"><i class="fas fa-times"></i></div>
                            <div class="stat-info"><h3>Absent</h3><p id="student-att-absent">Loading...</p></div>
                        </div>
                    </div>
                    <div id="student-attendance-area" style="margin-top: 20px;">
                        <div class="loader-container"><div class="spinner"></div></div>
                    </div>
                </div>
            `;
        }

        return `
            ${headerHTML}
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Mark Attendance</h3>
                </div>
                <div class="filters-bar">
                    <div class="form-group">
                        <label>Date</label>
                        <input type="date" id="att-date" class="form-control" value="${new Date().toISOString().split('T')[0]}">
                    </div>
                    <div class="form-group">
                        <label>Batch</label>
                        <select id="att-batch" class="form-control"><option value="">Loading...</option></select>
                    </div>
                    <div class="form-group">
                        <label>Subject</label>
                        <select id="att-subject" class="form-control"><option value="">Loading...</option></select>
                    </div>
                    <div class="form-group" style="display: flex; align-items: flex-end;">
                        <button class="btn btn-primary" id="btn-load-students" style="width: 100%;">Load Students</button>
                    </div>
                </div>
                <div id="attendance-area" style="display: none;">
                    <div class="table-responsive">
                        <table class="table">
                            <thead><tr><th>Student Name</th><th>Status (Present/Absent)</th></tr></thead>
                            <tbody id="att-students-list"></tbody>
                        </table>
                    </div>
                    <div style="margin-top: 20px; text-align: right;">
                        <button class="btn btn-primary" id="btn-save-att">Save Attendance</button>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        if (window.currentUserRole !== 'admin') {
            await this.initStudentView();
            return;
        }

        try {
            const [batches, subjects] = await Promise.all([batchService.getAll(), subjectService.getAll()]);
            document.getElementById('att-batch').innerHTML =
                `<option value="">Select Batch...</option>` + batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
            document.getElementById('att-subject').innerHTML =
                `<option value="">Select Subject...</option>` + subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
        } catch (err) {
            console.error(err);
            showToast('Failed to load attendance setup data', 'error');
            return;
        }

        let currentStudents = [];

        document.getElementById('btn-load-students').addEventListener('click', async () => {
            const date = document.getElementById('att-date').value;
            const batchId = document.getElementById('att-batch').value;
            const subjectId = document.getElementById('att-subject').value;

            if (!date || !batchId || !subjectId) {
                showToast('Please select Date, Batch, and Subject', 'error');
                return;
            }

            const btn = document.getElementById('btn-load-students');
            btn.disabled = true;
            btn.textContent = 'Loading...';

            try {
                currentStudents = await studentService.getByBatch(batchId);
                const existingAtt = await attendanceService.getByDateAndBatch(date, batchId, subjectId);
                const existingMap = {};
                existingAtt.forEach(att => { existingMap[att.studentId] = att.status; });

                const tbody = document.getElementById('att-students-list');
                if (currentStudents.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="2" class="text-center">No students in this batch</td></tr>`;
                } else {
                    tbody.innerHTML = currentStudents.map(s => {
                        const isPresent = String(existingMap[s.id] || '').toLowerCase() !== 'absent';
                        return `
                        <tr>
                            <td>${s.name}</td>
                            <td>
                                <select class="form-control att-status" data-id="${s.id}" style="width: 150px;">
                                    <option value="present" ${isPresent ? 'selected' : ''}>Present</option>
                                    <option value="absent" ${!isPresent ? 'selected' : ''}>Absent</option>
                                </select>
                            </td>
                        </tr>`;
                    }).join('');
                }
                document.getElementById('attendance-area').style.display = 'block';
            } catch (err) {
                console.error(err);
                showToast('Failed to load students', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Load Students';
            }
        });

        document.getElementById('btn-save-att').addEventListener('click', async () => {
            const date = document.getElementById('att-date').value;
            const batchId = document.getElementById('att-batch').value;
            const subjectId = document.getElementById('att-subject').value;
            const selects = document.querySelectorAll('.att-status');
            const attendanceData = Array.from(selects).map(sel => ({
                studentId: sel.getAttribute('data-id'),
                status: sel.value,
                date,
                batchId,
                subjectId
            }));

            if (!attendanceData.length) {
                showToast('No students to save', 'error');
                return;
            }

            const btn = document.getElementById('btn-save-att');
            btn.disabled = true;
            btn.textContent = 'Saving...';
            try {
                const existing = await attendanceService.getByDateAndBatch(date, batchId, subjectId);
                const existingMap = {};
                existing.forEach(e => { existingMap[e.studentId] = e; });

                for (const data of attendanceData) {
                    const record = existingMap[data.studentId];
                    if (record) {
                        if (String(record.status).toLowerCase() !== data.status) {
                            await attendanceService.update(record.id, { status: data.status });
                        }
                    } else {
                        await attendanceService.create(data);
                    }
                }
                showToast('Attendance saved successfully!', 'success');
            } catch (e) {
                console.error(e);
                showToast('Error saving attendance', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save Attendance';
            }
        });
    },

    async initStudentView() {
        const area = document.getElementById('student-attendance-area');
        const studentId = window.currentUserProfile?.studentDocId;
        if (!studentId) {
            area.innerHTML = emptyState('Student profile is not linked to an attendance record.');
            return;
        }

        try {
            const [attendance, subjects] = await Promise.all([
                attendanceService.getByStudent(studentId),
                subjectService.getAll()
            ]);

            const present = attendance.filter(a => String(a.status).toLowerCase() === 'present').length;
            const absent = attendance.filter(a => String(a.status).toLowerCase() === 'absent').length;
            const total = present + absent;
            const percent = total ? Math.round((present / total) * 100) : 0;

            document.getElementById('student-att-percent').textContent = `${percent}%`;
            document.getElementById('student-att-present').textContent = String(present);
            document.getElementById('student-att-absent').textContent = String(absent);

            if (!attendance.length) {
                area.innerHTML = emptyState('No attendance records available yet.', 'fa-clipboard-check');
                return;
            }

            attendance.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
            area.innerHTML = `
                <div class="table-responsive">
                    <table class="table">
                        <thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead>
                        <tbody>
                            ${attendance.map(record => {
                                const subject = subjects.find(s => s.id === record.subjectId);
                                const status = String(record.status || '').toLowerCase();
                                const label = status === 'present' ? 'Present' : 'Absent';
                                const badge = status === 'present' ? 'badge-success' : 'badge-danger';
                                return `<tr><td>${formatDate(record.date)}</td><td>${subject?.name || '-'}</td><td><span class="badge ${badge}">${label}</span></td></tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>`;
        } catch (err) {
            console.error(err);
            area.innerHTML = emptyState('Error loading attendance records.');
        }
    }
};

export default Attendance;
