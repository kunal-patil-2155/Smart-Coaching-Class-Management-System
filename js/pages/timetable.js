import { timetableService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState } from '../utils.js';

const Timetable = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        return `

            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Timetable</h2>
                <p style="color: var(--text-secondary);">Schedule and manage class timings.</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Timetable</h3>
                    ${isAdmin ? `<button class="btn btn-primary" id="btn-add-schedule"><i class="fas fa-plus"></i> Add Schedule</button>` : ''}
                </div>
                <div class="filters-bar">
                    <div class="form-group" style="${!isAdmin ? 'display:none;' : ''}">
                        <label>Filter by Batch</label>
                        <select id="filter-batch" class="form-control"><option value="">Loading...</option></select>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Day</th>
                                <th>Subject</th>
                                <th>Time</th>
                                <th>Room</th>
                                ${isAdmin ? `<th>Actions</th>` : ''}
                            </tr>
                        </thead>
                        <tbody id="timetable-body">
                            <tr><td colspan="5" class="text-center">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    },

    async init() {
        const tbody = document.getElementById('timetable-body');
        const filterBatch = document.getElementById('filter-batch');
        const isAdmin = window.currentUserRole === 'admin';
        let batches = [];
        let subjects = [];

        const loadData = async (batchId) => {
            try {
                let schedules = [];
                if (batchId) {
                    schedules = await timetableService.getByBatch(batchId);
                } else if (!isAdmin && window.currentUserProfile?.batchId) {
                    schedules = await timetableService.getByBatch(window.currentUserProfile.batchId);
                } else if (isAdmin) {
                    schedules = await timetableService.getAll();
                }

                if (schedules.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="${isAdmin ? 5 : 4}" class="text-center">No schedule found</td></tr>`;
                    return;
                }

                const daysOrder = { 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6, 'Sunday': 7 };
                schedules.sort((a, b) => {
                    if (daysOrder[a.day] !== daysOrder[b.day]) return daysOrder[a.day] - daysOrder[b.day];
                    return a.startTime.localeCompare(b.startTime);
                });

                tbody.innerHTML = schedules.map(s => {
                    const subject = subjects.find(x => x.id === s.subjectId)?.name || '-';
                    const batch = batches.find(x => x.id === s.batchId)?.name || '-';
                    
                    return `
                        <tr>
                            <td><strong>${s.day}</strong><br><small class="text-secondary">${isAdmin && !batchId ? batch : ''}</small></td>
                            <td>${subject}</td>
                            <td>${s.startTime} - ${s.endTime}</td>
                            <td>${s.room || '-'}</td>
                            ${isAdmin ? `
                            <td>
                                <button class="btn-icon text-primary btn-edit" data-id="${s.id}"><i class="fas fa-edit"></i></button>
                                <button class="btn-icon text-danger btn-del" data-id="${s.id}"><i class="fas fa-trash"></i></button>
                            </td>` : ''}
                        </tr>
                    `;
                }).join('');

                if (isAdmin) {
                    document.querySelectorAll('.btn-del').forEach(btn => {
                        btn.addEventListener('click', async (e) => {
                            if (confirm('Delete this schedule?')) {
                                await timetableService.delete(e.currentTarget.getAttribute('data-id'));
                                loadData(filterBatch.value);
                            }
                        });
                    });

                    document.querySelectorAll('.btn-edit').forEach(btn => {
                        btn.addEventListener('click', (e) => {
                            const id = e.currentTarget.getAttribute('data-id');
                            const s = schedules.find(x => x.id === id);
                            if (s) {
                                openTimetableModal(s);
                            }
                        });
                    });
                }
            } catch (err) {
                console.error(err);
            }
        };

        const openTimetableModal = (scheduleToEdit = null) => {
            showModal({
                title: scheduleToEdit ? 'Edit Schedule' : 'Add Schedule',
                content: `
                    <div class="form-group">
                        <label>Batch</label>
                        <select id="sch-batch" class="form-control" required>
                            <option value="">Select Batch...</option>
                            ${batches.map(b => `<option value="${b.id}" ${scheduleToEdit?.batchId === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Subject</label>
                        <select id="sch-subject" class="form-control" required>
                            <option value="">Select Subject...</option>
                            ${subjects.map(s => `<option value="${s.id}" ${scheduleToEdit?.subjectId === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Day</label>
                            <select id="sch-day" class="form-control" required>
                                ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => `
                                    <option value="${day}" ${scheduleToEdit?.day === day ? 'selected' : ''}>${day}</option>
                                `).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Room (Optional)</label>
                            <input type="text" id="sch-room" class="form-control" value="${scheduleToEdit?.room || ''}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Start Time</label>
                            <input type="time" id="sch-start" class="form-control" required value="${scheduleToEdit?.startTime || ''}">
                        </div>
                        <div class="form-group">
                            <label>End Time</label>
                            <input type="time" id="sch-end" class="form-control" required value="${scheduleToEdit?.endTime || ''}">
                        </div>
                    </div>
                `,
                onSave: async () => {
                    const batchId = document.getElementById('sch-batch').value;
                    const subjectId = document.getElementById('sch-subject').value;
                    const day = document.getElementById('sch-day').value;
                    const room = document.getElementById('sch-room').value;
                    const startTime = document.getElementById('sch-start').value;
                    const endTime = document.getElementById('sch-end').value;

                    if (!batchId || !subjectId || !day || !startTime || !endTime) {
                        showToast('Please fill required fields', 'error');
                        return false;
                    }

                    if (startTime >= endTime) {
                        showToast('Start time must be before end time', 'error');
                        return false;
                    }

                    const data = { batchId, subjectId, day, room, startTime, endTime };

                    try {
                        if (scheduleToEdit) {
                            await timetableService.update(scheduleToEdit.id, data);
                            showToast('Schedule updated', 'success');
                        } else {
                            await timetableService.create(data);
                            showToast('Schedule added', 'success');
                        }
                        loadData(filterBatch.value);
                        return true;
                    } catch (err) {
                        console.error(err);
                        showToast('Error saving schedule', 'error');
                        return false;
                    }
                }
            });
        };

        try {
            [batches, subjects] = await Promise.all([batchService.getAll(), subjectService.getAll()]);
            if (isAdmin) {
                filterBatch.innerHTML = `<option value="">All Batches</option>` + batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
                filterBatch.addEventListener('change', (e) => loadData(e.target.value));
                document.getElementById('btn-add-schedule').addEventListener('click', () => openTimetableModal());
            }
        } catch (err) {
            console.error(err);
        }

        await loadData(isAdmin ? filterBatch.value : null);
    }
};

export default Timetable;
