import { announcementService } from '../services/extraServices.js';
import { batchService } from '../services/batchService.js';
import { studentService } from '../services/studentService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatDate, timestampValue } from '../utils.js';

const Announcements = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        return `
            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Announcements</h2>
                <p style="color: var(--text-secondary);">Broadcast important information to batches.</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Announcements</h3>
                    ${isAdmin ? `<button class="btn btn-primary" id="btn-add-ann"><i class="fas fa-bullhorn"></i> New Announcement</button>` : ''}
                </div>
                <div id="ann-container" style="display: flex; flex-direction: column; gap: 15px;">
                    <div class="loader-container"><div class="spinner"></div></div>
                </div>
            </div>
        `;
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';
        const container = document.getElementById('ann-container');
        let batches = [];
        let studentBatchId = null;

        if (!isAdmin) {
            studentBatchId = window.currentUserProfile?.batchId;
        }

        const loadData = async () => {
            try {
                container.innerHTML = '<div class="loader-container"><div class="spinner"></div></div>';
                let anns = await announcementService.getAll();
                
                if (!isAdmin) {
                    anns = anns.filter(a => a.batchId === 'all' || a.batchId === studentBatchId);
                }

                if (anns.length === 0) {
                    container.innerHTML = emptyState('No announcements yet', 'fa-bell-slash');
                    return;
                }

                anns.sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));

                container.innerHTML = anns.map(a => {
                    const batchName = a.batchId === 'all' ? 'All Batches' : (batches.find(b => b.id === a.batchId)?.name || '-');
                    
                    const p = String(a.priority).toLowerCase();
                    let badgeClass = 'badge-primary'; // fallback to standard theme color
                    let displayPriority = a.priority || 'Normal';
                    let icon = 'fa-info-circle';
                    let borderClass = 'var(--primary-color)';

                    if (p === 'urgent') {
                        badgeClass = 'badge-danger';
                        icon = 'fa-exclamation-triangle';
                        borderClass = 'var(--danger-color)';
                    } else if (p === 'important' || p === 'high') {
                        badgeClass = 'badge-warning';
                        displayPriority = p === 'high' ? 'Important' : a.priority; // Legacy 'high' to 'Important'
                        icon = 'fa-exclamation-circle';
                        borderClass = 'var(--warning-color)';
                    } else {
                        // normal
                        badgeClass = 'badge-info';
                        borderClass = 'var(--info-color)';
                    }
                    
                    return `
                        <div class="card" style="margin-bottom: 0; border-left: 4px solid ${borderClass};">
                            <div class="card-header" style="margin-bottom: 5px; padding: 0; display: flex; justify-content: space-between; align-items: flex-start;">
                                <h4 style="margin: 0; display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 600;">
                                    ${a.title} 
                                    <span class="badge ${badgeClass}" style="font-size: 11px;"><i class="fas ${icon}"></i> ${displayPriority}</span>
                                </h4>
                                ${isAdmin ? `<button class="btn-icon text-danger btn-del" data-id="${a.id}"><i class="fas fa-trash"></i></button>` : ''}
                            </div>
                            <p style="margin: 0; color: var(--text-secondary); font-size: 12px; margin-bottom: 10px;">
                                <i class="fas fa-clock"></i> ${formatDate(a.createdAt?.toDate())} &nbsp;|&nbsp; 
                                <i class="fas fa-users"></i> ${batchName}
                            </p>
                            <p style="margin: 0; line-height: 1.5;">${a.message}</p>
                        </div>
                    `;
                }).join('');

                if (isAdmin) {
                    document.querySelectorAll('.btn-del').forEach(btn => {
                        btn.addEventListener('click', async (e) => {
                            if(confirm('Delete this announcement?')) {
                                await announcementService.delete(e.currentTarget.getAttribute('data-id'));
                                loadData();
                            }
                        });
                    });
                }
            } catch (err) {
                console.error(err);
                container.innerHTML = emptyState('Unable to load announcements', 'fa-exclamation-triangle');
            }
        };

        try {
            batches = await batchService.getAll();
        } catch(e) {}

        if (isAdmin) {
            document.getElementById('btn-add-ann').addEventListener('click', () => {
                showModal({
                    title: 'New Announcement',
                    content: `
                        <div class="form-group">
                            <label>Title</label>
                            <input type="text" id="a-title" class="form-control" required>
                        </div>
                        <div class="form-group">
                            <label>Message</label>
                            <textarea id="a-msg" class="form-control" rows="4" required></textarea>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Target Batch</label>
                                <select id="a-batch" class="form-control" required>
                                    <option value="all">All Batches</option>
                                    ${batches.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Priority</label>
                                <select id="a-priority" class="form-control">
                                    <option value="Normal">Normal</option>
                                    <option value="Important">Important</option>
                                    <option value="Urgent">Urgent</option>
                                </select>
                            </div>
                        </div>
                    `,
                    onSave: async () => {
                        const title = document.getElementById('a-title').value;
                        const message = document.getElementById('a-msg').value;
                        const batchId = document.getElementById('a-batch').value;
                        const priority = document.getElementById('a-priority').value;

                        if (!title || !message) {
                            showToast('Title and message required', 'error');
                            return false;
                        }

                        await announcementService.create({ title, message, batchId, priority });
                        showToast('Announcement published', 'success');
                        loadData();
                        return true;
                    }
                });
            });
        }

        await loadData();
    }
};

export default Announcements;
