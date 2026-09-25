import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { subjectService } from '../services/academicService.js';
import { attendanceService } from '../services/attendanceService.js';
import { emptyState, timestampValue, formatDate } from '../utils.js';

const Dashboard = {
    async render() {
        if (window.currentUserRole === 'admin') {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Overview</h2>
                    <p style="color: var(--text-secondary);">Here's what's happening in your institute today.</p>
                </div>

                <div class="stats-grid" id="dashboard-stats">
                    <!-- Stats injected here -->
                    <div class="loader-container" style="min-height: 120px; grid-column: 1 / -1;"><div class="spinner"></div></div>
                </div>
                
                <div class="form-row" style="gap: var(--space-6);">
                    <div class="card" style="flex: 2;">
                        <div class="card-header">
                            <h3 class="card-title">Recent Announcements</h3>
                        </div>
                        <div id="recent-announcements">
                            <div class="loader-container" style="min-height: 100px;"><div class="spinner"></div></div>
                        </div>
                    </div>
                    
                    <div class="card" style="flex: 1; background: linear-gradient(145deg, var(--primary-color), var(--primary-hover)); color: white; border: none;">
                        <div class="card-header">
                            <h3 class="card-title" style="color: white;">Quick Actions</h3>
                        </div>
                        <div class="action-buttons" style="flex-direction: column; gap: var(--space-3);">
                            <a href="#students" class="btn" style="width: 100%; justify-content: flex-start; background: rgba(255,255,255,0.15); color: white; border: 1px solid rgba(255,255,255,0.2);"><i class="fas fa-user-plus"></i> Add New Student</a>
                            <a href="#attendance" class="btn" style="width: 100%; justify-content: flex-start; background: rgba(255,255,255,0.15); color: white; border: 1px solid rgba(255,255,255,0.2);"><i class="fas fa-clipboard-check"></i> Mark Attendance</a>
                            <a href="#fees" class="btn" style="width: 100%; justify-content: flex-start; background: rgba(255,255,255,0.15); color: white; border: 1px solid rgba(255,255,255,0.2);"><i class="fas fa-rupee-sign"></i> Collect Fee</a>
                            <a href="#timetable" class="btn" style="width: 100%; justify-content: flex-start; background: rgba(255,255,255,0.15); color: white; border: 1px solid rgba(255,255,255,0.2);"><i class="fas fa-calendar-alt"></i> View Timetable</a>
                        </div>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                    <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Welcome back, ${window.currentUserProfile?.name || 'Student'}!</h2>
                    <p style="color: var(--text-secondary);">Here's your academic overview.</p>
                </div>
                
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon" style="background: var(--info-bg); color: var(--info-color);"><i class="fas fa-user-check"></i></div>
                        <div class="stat-info">
                            <h3>Attendance</h3>
                            <p id="dash-att"><i class="fas fa-circle-notch fa-spin" style="font-size: 16px;"></i></p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: var(--warning-bg); color: var(--warning-color);"><i class="fas fa-rupee-sign"></i></div>
                        <div class="stat-info">
                            <h3>Pending Fee</h3>
                            <p id="dash-fee-remaining"><i class="fas fa-circle-notch fa-spin" style="font-size: 16px;"></i></p>
                        </div>
                    </div>
                </div>

                <div class="form-row" style="gap: var(--space-6); margin-top: var(--space-6); align-items: stretch;">
                    <div style="flex: 1; display: flex; flex-direction: column; gap: var(--space-6); min-width: 0;">
                        <div class="card" style="height: 100%;">
                            <div class="card-header">
                                <h3 class="card-title">Today's Timetable</h3>
                                <a href="#timetable" class="btn-icon text-primary" title="View Full Timetable"><i class="fas fa-arrow-right"></i></a>
                            </div>
                            <div id="dash-timetable">
                                <div class="loader-container" style="min-height: 100px;"><div class="spinner"></div></div>
                            </div>
                        </div>
                        
                        <div class="card" style="height: 100%;">
                            <div class="card-header">
                                <h3 class="card-title">Recent Announcements</h3>
                                <a href="#announcements" class="btn-icon text-primary" title="View All Announcements"><i class="fas fa-arrow-right"></i></a>
                            </div>
                            <div id="dash-ann-student">
                                <div class="loader-container" style="min-height: 100px;"><div class="spinner"></div></div>
                            </div>
                        </div>
                    </div>

                    <div style="flex: 1; display: flex; flex-direction: column; gap: var(--space-6); min-width: 0;">
                        <div class="card" style="height: 100%;">
                            <div class="card-header">
                                <h3 class="card-title">Recent Results</h3>
                                <a href="#results" class="btn-icon text-primary" title="View All Results"><i class="fas fa-arrow-right"></i></a>
                            </div>
                            <div id="dash-results">
                                <div class="loader-container" style="min-height: 100px;"><div class="spinner"></div></div>
                            </div>
                        </div>

                        <div class="card" style="height: 100%;">
                            <div class="card-header">
                                <h3 class="card-title">Study Materials</h3>
                                <a href="#materials" class="btn-icon text-primary" title="View All Materials"><i class="fas fa-arrow-right"></i></a>
                            </div>
                            <div id="dash-materials">
                                <div class="loader-container" style="min-height: 100px;"><div class="spinner"></div></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }
    },

    async init() {
        if (window.currentUserRole === 'admin') {
            try {
                // Fetch basic stats
                const [students, batches] = await Promise.all([
                    studentService.getAll(),
                    batchService.getAll()
                ]);

                // Dynamically import extraServices to prevent circular dependencies in router initialization
                const { feeService, paymentService } = await import('../services/extraServices.js');
                const [fees, payments] = await Promise.all([
                    feeService.getAll(),
                    paymentService.getAll()
                ]);

                let totalExpected = 0;
                let totalCollected = 0;
                fees.forEach(f => totalExpected += Number(f.totalAmount));
                payments.forEach(p => totalCollected += Number(p.amount));
                const totalPending = totalExpected - totalCollected;
                
                const statsHTML = `
                    <div class="stat-card">
                        <div class="stat-icon" style="background: var(--info-bg); color: var(--info-color);"><i class="fas fa-user-graduate"></i></div>
                        <div class="stat-info">
                            <h3>Total Students</h3>
                            <p>${students.length}</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: var(--success-bg); color: var(--success-color);"><i class="fas fa-layer-group"></i></div>
                        <div class="stat-info">
                            <h3>Active Batches</h3>
                            <p>${batches.length}</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: var(--warning-bg); color: var(--warning-color);"><i class="fas fa-rupee-sign"></i></div>
                        <div class="stat-info">
                            <h3>Pending Fees</h3>
                            <p>₹ ${totalPending > 0 ? totalPending.toLocaleString('en-IN') : 0}</p>
                        </div>
                    </div>
                `;
                document.getElementById('dashboard-stats').innerHTML = statsHTML;

                const { announcementService } = await import('../services/extraServices.js');
                const anns = await announcementService.getAll();
                anns.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));
                
                if (anns.length === 0) {
                    document.getElementById('recent-announcements').innerHTML = emptyState('No recent announcements', 'fa-bell-slash');
                } else {
                    const topAnns = anns.slice(0, 4); // Get latest 4
                    document.getElementById('recent-announcements').innerHTML = topAnns.map(a => {
                        const isHigh = String(a.priority).toLowerCase() === 'high' || String(a.priority).toLowerCase() === 'urgent';
                        const badgeColor = isHigh ? 'var(--danger-color)' : 'var(--primary-color)';
                        const badgeBg = isHigh ? 'var(--danger-bg)' : 'var(--primary-light)';
                        return `
                        <div style="padding: var(--space-4) 0; border-bottom: 1px solid var(--border-color); display: flex; gap: var(--space-4); align-items: flex-start;">
                            <div style="width: 40px; height: 40px; border-radius: var(--radius-md); background: ${badgeBg}; color: ${badgeColor}; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">
                                <i class="fas ${isHigh ? 'fa-exclamation' : 'fa-bullhorn'}"></i>
                            </div>
                            <div>
                                <h4 style="margin: 0 0 4px 0; font-size: 15px; color: var(--text-primary); font-weight: 600;">${a.title}</h4>
                                <p style="margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.4;">${a.message}</p>
                            </div>
                        </div>
                    `}).join('');
                }
            } catch (err) {
                console.error("Dashboard init error", err);
                const el = document.getElementById('dashboard-stats');
                if (el) el.innerHTML = emptyState('Failed to load dashboard data');
            }
        } else {
            // Initialize Student Dashboard
            const studentId = window.currentUserProfile?.studentDocId;
            const batchId = window.currentUserProfile?.batchId;
            if (!studentId) return;

            // 1. Basic Stats
            try {
                const { feeService, paymentService } = await import('../services/extraServices.js');
                
                const [fees, payments, attendance] = await Promise.all([
                    feeService.getByStudent(studentId),
                    paymentService.getByStudent(studentId),
                    attendanceService.getByStudent(studentId)
                ]);

                const totalFee = fees.length > 0 ? Number(fees[0].totalAmount) : 0;
                const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
                const remaining = totalFee - totalPaid;

                const feeEl = document.getElementById('dash-fee-remaining');
                if (feeEl) feeEl.textContent = '₹ ' + Math.max(0, remaining).toLocaleString('en-IN');
                
                const attEl = document.getElementById('dash-att');
                if (attEl) {
                    if (attendance.length === 0) {
                        attEl.textContent = 'No records';
                    } else {
                        const presentCount = attendance.filter(a => String(a.status).toLowerCase() === 'present').length;
                        const percent = Math.round((presentCount / attendance.length) * 100);
                        attEl.textContent = percent + '%';
                    }
                }
            } catch (e) {
                console.error("Student stats error", e);
                const feeEl = document.getElementById('dash-fee-remaining');
                if (feeEl) feeEl.textContent = 'Error';
                const attEl = document.getElementById('dash-att');
                if (attEl) attEl.textContent = 'Error';
            }

            // 2. Announcements
            try {
                const { announcementService } = await import('../services/extraServices.js');
                const anns = await announcementService.getAll();
                const filteredAnns = anns.filter(a => a.batchId === 'all' || a.batchId === batchId);
                filteredAnns.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));
                
                const container = document.getElementById('dash-ann-student');
                if (container) {
                    if (filteredAnns.length === 0) {
                        container.innerHTML = emptyState('No announcements yet', 'fa-bell-slash');
                    } else {
                        const topAnns = filteredAnns.slice(0, 3);
                        container.innerHTML = topAnns.map(a => {
                            const p = String(a.priority).toLowerCase();
                            let badgeColor = 'var(--primary-color)';
                            let badgeBg = 'var(--primary-light)';
                            let icon = 'fa-info-circle';
                            
                            if (p === 'urgent') {
                                badgeColor = 'var(--danger-color)';
                                badgeBg = 'var(--danger-bg)';
                                icon = 'fa-exclamation-triangle';
                            } else if (p === 'important' || p === 'high') {
                                badgeColor = 'var(--warning-color)';
                                badgeBg = 'var(--warning-bg)';
                                icon = 'fa-exclamation-circle';
                            }

                            return `
                            <div style="padding: var(--space-4) 0; border-bottom: 1px solid var(--border-color); display: flex; gap: var(--space-4); align-items: flex-start;">
                                <div style="width: 40px; height: 40px; border-radius: var(--radius-md); background: ${badgeBg}; color: ${badgeColor}; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">
                                    <i class="fas ${icon}"></i>
                                </div>
                                <div>
                                    <h4 style="margin: 0 0 4px 0; font-size: 15px; color: var(--text-primary); font-weight: 600;">${a.title}</h4>
                                    <p style="margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.4;">${a.message}</p>
                                </div>
                            </div>
                        `}).join('');
                    }
                }
            } catch (e) {
                console.error("Dashboard announcements error", e);
                const el = document.getElementById('dash-ann-student');
                if (el) el.innerHTML = emptyState('Unable to load announcements');
            }

            // 3. Timetable
            try {
                const { timetableService } = await import('../services/extraServices.js');
                const [schedules, subjects] = await Promise.all([
                    timetableService.getByBatch(batchId),
                    subjectService.getAll()
                ]);

                const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                const todayStr = days[new Date().getDay()];
                const todaysClasses = schedules.filter(s => s.day === todayStr);
                todaysClasses.sort((a, b) => a.startTime.localeCompare(b.startTime));

                const container = document.getElementById('dash-timetable');
                if (container) {
                    if (todaysClasses.length === 0) {
                        container.innerHTML = emptyState('No classes scheduled for today', 'fa-calendar-day');
                    } else {
                        container.innerHTML = todaysClasses.map(c => {
                            const subj = subjects.find(s => s.id === c.subjectId);
                            return `
                            <div style="padding: var(--space-3); margin-bottom: var(--space-3); background: var(--surface-hover); border-radius: var(--radius-md); border-left: 4px solid var(--primary-color);">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;">
                                    <strong>${subj ? subj.name : 'Unknown Subject'}</strong>
                                    <span style="font-size: 12px; font-weight: 500; background: var(--bg-color); padding: 2px 8px; border-radius: 12px;">${c.startTime} - ${c.endTime}</span>
                                </div>
                                <div style="font-size: 13px; color: var(--text-secondary);">
                                    <i class="fas fa-map-marker-alt"></i> ${c.room || 'TBA'}
                                </div>
                            </div>
                        `}).join('');
                    }
                }
            } catch (e) {
                console.error("Dashboard timetable error", e);
                const el = document.getElementById('dash-timetable');
                if (el) el.innerHTML = emptyState('Unable to load timetable');
            }

            // 4. Results
            try {
                const { resultService, testService } = await import('../services/extraServices.js');
                const [results, tests, subjects] = await Promise.all([
                    resultService.getByStudent(studentId),
                    testService.getByBatch(batchId),
                    subjectService.getAll()
                ]);

                results.sort((a, b) => {
                    const tA = tests.find(t => t.id === a.testId);
                    const tB = tests.find(t => t.id === b.testId);
                    return timestampValue(tB?.date) - timestampValue(tA?.date);
                });

                const container = document.getElementById('dash-results');
                if (container) {
                    if (results.length === 0) {
                        container.innerHTML = emptyState('No results available yet', 'fa-award');
                    } else {
                        const topResults = results.slice(0, 3);
                        container.innerHTML = topResults.map(r => {
                            const test = tests.find(t => t.id === r.testId);
                            if (!test) return '';
                            const subj = subjects.find(s => s.id === test.subjectId);
                            const pct = ((r.obtainedMarks / r.maxMarks) * 100).toFixed(1);
                            
                            let badgeClass = 'badge-success';
                            if (pct < 40) badgeClass = 'badge-danger';
                            else if (pct < 60) badgeClass = 'badge-warning';

                            return `
                            <div style="padding: var(--space-3); margin-bottom: var(--space-3); border: 1px solid var(--border-color); border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <h4 style="margin: 0 0 4px 0; font-size: 14px;">${test.name}</h4>
                                    <p style="margin: 0; font-size: 12px; color: var(--text-secondary);">${subj ? subj.name : '-'} | ${formatDate(test.date)}</p>
                                </div>
                                <div style="text-align: right;">
                                    <div style="font-weight: 600; font-size: 15px;">${r.obtainedMarks} / ${r.maxMarks}</div>
                                    <span class="badge ${badgeClass}" style="margin-top: 4px;">${pct}%</span>
                                </div>
                            </div>
                        `}).join('');
                    }
                }
            } catch (e) {
                console.error("Dashboard results error", e);
                const el = document.getElementById('dash-results');
                if (el) el.innerHTML = emptyState('Unable to load results');
            }

            // 5. Materials
            try {
                const { materialService } = await import('../services/extraServices.js');
                const [materials, subjects] = await Promise.all([
                    materialService.getByBatch(batchId),
                    subjectService.getAll()
                ]);

                materials.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));

                const container = document.getElementById('dash-materials');
                if (container) {
                    if (materials.length === 0) {
                        container.innerHTML = emptyState('No study materials available yet', 'fa-book');
                    } else {
                        const topMat = materials.slice(0, 3);
                        container.innerHTML = topMat.map(m => {
                            const subj = subjects.find(s => s.id === m.subjectId);
                            return `
                            <div style="padding: var(--space-3); margin-bottom: var(--space-3); border: 1px solid var(--border-color); border-radius: var(--radius-md); display: flex; align-items: center; gap: var(--space-4);">
                                <div style="font-size: 24px; color: var(--danger-color);"><i class="fas fa-file-pdf"></i></div>
                                <div style="flex: 1;">
                                    <h4 style="margin: 0 0 4px 0; font-size: 14px;">${m.title}</h4>
                                    <p style="margin: 0; font-size: 12px; color: var(--text-secondary);">${subj ? subj.name : '-'} ${m.chapter ? '| ' + m.chapter : ''}</p>
                                </div>
                                <a href="${m.url || '#'}" target="${m.url ? '_blank' : '_self'}" class="btn-icon text-primary" ${!m.url ? 'title="File unavailable — storage upload is pending V1.3."' : ''}><i class="fas fa-external-link-alt"></i></a>
                            </div>
                        `}).join('');
                    }
                }
            } catch (e) {
                console.error("Dashboard materials error", e);
                const el = document.getElementById('dash-materials');
                if (el) el.innerHTML = emptyState('Unable to load materials');
            }
        }
    }
};

export default Dashboard;
