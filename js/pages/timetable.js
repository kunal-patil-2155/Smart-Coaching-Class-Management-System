import { timetableService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState } from '../utils.js';

const Timetable = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        if (isAdmin) {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Timetable</h2>
                    <p style="color: var(--text-secondary);">Schedule and manage class timings.</p>
                </div>
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">Timetable</h3>
                        <button class="btn btn-primary" id="btn-add-schedule"><i class="fas fa-plus"></i> Add Schedule</button>
                    </div>
                    <div class="filters-bar">
                        <div class="form-group">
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
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="timetable-body">
                                <tr><td colspan="5" class="text-center"><div class="spinner"></div></td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">My Timetable</h2>
                    <p style="color: var(--text-secondary);">Your class schedule.</p>
                </div>
                <div class="card">
                    <div class="card-header" style="display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap;">
                        <h3 class="card-title" id="tt-view-title">Today's Classes</h3>
                        <div style="display: flex; gap: 10px;">
                            <button id="btn-view-today" class="btn btn-primary">Today</button>
                            <button id="btn-view-week" class="btn" style="background: var(--surface-hover); color: var(--text-primary); border: 1px solid var(--border-color);">This Week</button>
                        </div>
                    </div>
                    <div id="timetable-content" style="padding: var(--space-4);">
                        <div class="loader-container"><div class="spinner"></div></div>
                    </div>
                </div>
            `;
        }
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';
        
        if (!isAdmin) {
            const container = document.getElementById('timetable-content');
            const viewTitle = document.getElementById('tt-view-title');
            const btnToday = document.getElementById('btn-view-today');
            const btnWeek = document.getElementById('btn-view-week');

            try {
                const batchId = window.currentUserProfile?.batchId;
                if (!batchId) {
                    container.innerHTML = emptyState('No batch assigned', 'fa-calendar');
                    return;
                }
                const [schedules, subjects] = await Promise.all([
                    timetableService.getByBatch(batchId),
                    subjectService.getAll()
                ]);

                const daysOrder = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                const currentDayName = daysOrder[new Date().getDay()];

                const renderToday = () => {
                    btnToday.className = 'btn btn-primary';
                    btnWeek.className = 'btn';
                    btnWeek.style.background = 'var(--surface-hover)';
                    btnWeek.style.color = 'var(--text-primary)';
                    btnWeek.style.border = '1px solid var(--border-color)';
                    
                    viewTitle.textContent = `Today's Classes (${currentDayName})`;
                    const todaysClasses = schedules.filter(s => s.day === currentDayName).sort((a,b) => a.startTime.localeCompare(b.startTime));

                    if(todaysClasses.length === 0) {
                        container.innerHTML = emptyState('No classes scheduled for today', 'fa-calendar-day');
                        return;
                    }

                    container.innerHTML = todaysClasses.map(c => {
                        const subj = subjects.find(s => s.id === c.subjectId);
                        return `
                        <div style="padding: var(--space-4); margin-bottom: var(--space-4); background: var(--surface-color); border-radius: var(--radius-md); border-left: 4px solid var(--primary-color); box-shadow: var(--shadow-sm); border: 1px solid var(--border-color); border-left: 4px solid var(--primary-color);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                                <strong style="font-size: 16px;">${subj ? subj.name : '-'}</strong>
                                <span style="font-size: 13px; font-weight: 500; background: var(--bg-color); padding: 4px 10px; border-radius: 12px; border: 1px solid var(--border-color);"><i class="fas fa-clock text-secondary"></i> ${c.startTime} - ${c.endTime}</span>
                            </div>
                            <div style="font-size: 14px; color: var(--text-secondary);">
                                <i class="fas fa-map-marker-alt" style="width: 20px;"></i> ${c.room || 'TBA'}
                            </div>
                        </div>
                        `;
                    }).join('');
                };

                const renderWeek = () => {
                    btnWeek.className = 'btn btn-primary';
                    btnWeek.style.background = '';
                    btnWeek.style.color = '';
                    btnWeek.style.border = '';
                    btnToday.className = 'btn';
                    btnToday.style.background = 'var(--surface-hover)';
                    btnToday.style.color = 'var(--text-primary)';
                    btnToday.style.border = '1px solid var(--border-color)';

                    viewTitle.textContent = `This Week's Schedule`;
                    if(schedules.length === 0) {
                        container.innerHTML = emptyState('No classes scheduled for this week', 'fa-calendar-week');
                        return;
                    }

                    const grouped = {};
                    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach(d => grouped[d] = []);
                    
                    schedules.forEach(s => {
                        if(grouped[s.day]) grouped[s.day].push(s);
                    });

                    let html = '';
                    for (const [day, classes] of Object.entries(grouped)) {
                        if(classes.length === 0) continue;
                        classes.sort((a,b) => a.startTime.localeCompare(b.startTime));
                        
                        const isToday = day === currentDayName;
                        
                        html += `
                            <div style="margin-bottom: var(--space-6);">
                                <h4 style="margin-bottom: var(--space-3); color: ${isToday ? 'var(--primary-color)' : 'var(--text-primary)'}; display: flex; align-items: center; gap: 8px;">
                                    ${isToday ? '<i class="fas fa-calendar-day"></i>' : ''} ${day} ${isToday ? '(Today)' : ''}
                                </h4>
                                <div style="display: flex; flex-direction: column; gap: var(--space-3);">
                        `;
                        
                        html += classes.map(c => {
                            const subj = subjects.find(s => s.id === c.subjectId);
                            return `
                                <div style="padding: var(--space-3); background: var(--surface-color); border-radius: var(--radius-md); box-shadow: var(--shadow-sm); border: 1px solid var(--border-color); border-left: 4px solid ${isToday ? 'var(--primary-color)' : 'var(--border-color)'}; display: flex; justify-content: space-between; align-items: center;">
                                    <div>
                                        <strong style="display: block; margin-bottom: 4px;">${subj ? subj.name : '-'}</strong>
                                        <div style="font-size: 12px; color: var(--text-secondary);"><i class="fas fa-map-marker-alt"></i> ${c.room || 'TBA'}</div>
                                    </div>
                                    <div style="font-size: 13px; font-weight: 500; background: var(--bg-color); padding: 4px 10px; border-radius: 12px; border: 1px solid var(--border-color);">
                                        ${c.startTime} - ${c.endTime}
                                    </div>
                                </div>
                            `;
                        }).join('');

                        html += `</div></div>`;
                    }
                    container.innerHTML = html;
                };

                btnToday.addEventListener('click', renderToday);
                btnWeek.addEventListener('click', renderWeek);

                renderToday();

            } catch (err) {
                console.error(err);
                container.innerHTML = emptyState('Unable to load timetable', 'fa-exclamation-triangle');
            }
            return;
        }

        // Admin implementation (Preserved Exactly)
        const tbody = document.getElementById('timetable-body');
        const filterBatch = document.getElementById('filter-batch');
        let batches = [];
        let subjects = [];

        const loadData = async (batchId) => {
            try {
                let schedules = [];
                if (batchId) {
                    schedules = await timetableService.getByBatch(batchId);
                } else {
                    schedules = await timetableService.getAll();
                }

                if (schedules.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5" class="text-center">No schedule found</td></tr>`;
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
                            <td><strong>${s.day}</strong><br><small class="text-secondary">${!batchId ? batch : ''}</small></td>
                            <td>${subject}</td>
                            <td>${s.startTime} - ${s.endTime}</td>
                            <td>${s.room || '-'}</td>
                            <td>
                                <button class="btn-icon text-primary btn-edit" data-id="${s.id}"><i class="fas fa-edit"></i></button>
                                <button class="btn-icon text-danger btn-del" data-id="${s.id}"><i class="fas fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');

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
            } catch (err) {
                console.error(err);
                tbody.innerHTML = `<tr><td colspan="5" class="text-center">Error loading timetable</td></tr>`;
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
            filterBatch.innerHTML = `<option value="">All Batches</option>` + batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
            filterBatch.addEventListener('change', (e) => loadData(e.target.value));
            document.getElementById('btn-add-schedule').addEventListener('click', () => openTimetableModal());
        } catch (err) {
            console.error(err);
        }

        await loadData(filterBatch.value);
    }
};

export default Timetable;
