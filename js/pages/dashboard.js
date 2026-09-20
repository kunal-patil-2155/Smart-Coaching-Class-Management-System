import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { attendanceService } from '../services/attendanceService.js';
import { emptyState, timestampValue } from '../utils.js';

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
                        const isHigh = String(a.priority).toLowerCase() === 'high';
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
            try {
                const studentId = window.currentUserProfile?.studentDocId;
                if (!studentId) return;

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
                console.error("Student Dashboard init error", e);
            }
        }
    }
};

export default Dashboard;
