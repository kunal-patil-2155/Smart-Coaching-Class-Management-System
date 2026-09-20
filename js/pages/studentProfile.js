import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { feeService, paymentService } from '../services/extraServices.js';
import { resultService } from '../services/extraServices.js';
import { emptyState, formatCurrency, formatDate } from '../utils.js';

const StudentProfile = {
    async render() {
        return `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Student Profile</h3>
                    <a href="#students" class="btn btn-outline"><i class="fas fa-arrow-left"></i> Back to List</a>
                </div>
                <div id="profile-content">
                    <div class="loader-container"><div class="spinner"></div></div>
                </div>
            </div>
        `;
    },

    async init() {
        const content = document.getElementById('profile-content');
        
        // Extract student ID from hash, e.g., #studentProfile/ID
        const hashParts = window.location.hash.split('/');
        const studentId = hashParts.length > 1 ? hashParts[1] : null;

        if (!studentId) {
            content.innerHTML = emptyState('No student selected');
            return;
        }

        try {
            const student = await studentService.getById(studentId);
            if (!student) {
                content.innerHTML = emptyState('Student not found');
                return;
            }

            const batch = await batchService.getById(student.batchId);
            const batchName = batch ? batch.name : 'Unassigned';

            // Fetch extra info
            const [fees, payments, results] = await Promise.all([
                feeService.getByStudent(studentId),
                paymentService.getByStudent(studentId),
                resultService.getByStudent(studentId)
            ]);

            const totalFee = fees.length > 0 ? Number(fees[0].totalAmount) : 0;
            const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
            const remaining = totalFee - totalPaid;

            content.innerHTML = `
                <div style="display: flex; gap: 20px; align-items: flex-start; flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 250px;">
                        <div class="card">
                            <div class="card-header"><h4>Overview</h4></div>
                            <p><strong>Name:</strong> ${student.name}</p>
                            <p><strong>ID:</strong> ${student.studentId || '-'}</p>
                            <p><strong>Email:</strong> ${student.email}</p>
                            <p><strong>Mobile:</strong> ${student.mobile}</p>
                            <p><strong>Batch:</strong> ${batchName}</p>
                            <p><strong>Status:</strong> <span class="badge ${student.status === 'Active' ? 'badge-success' : 'badge-danger'}">${student.status || 'Active'}</span></p>
                        </div>
                    </div>
                    <div style="flex: 2; min-width: 300px;">
                        <div class="stats-grid">
                            <div class="stat-card">
                                <div class="stat-info">
                                    <h3>Total Fee</h3>
                                    <p>${formatCurrency(totalFee)}</p>
                                </div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-info">
                                    <h3>Paid</h3>
                                    <p>${formatCurrency(totalPaid)}</p>
                                </div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-info">
                                    <h3>Remaining</h3>
                                    <p>${formatCurrency(remaining > 0 ? remaining : 0)}</p>
                                </div>
                            </div>
                        </div>
                        
                        <div class="card" style="margin-top: 20px;">
                            <div class="card-header"><h4>Performance Summary</h4></div>
                            <p><strong>Tests Attempted:</strong> ${results.length}</p>
                            <p><strong>Average Score:</strong> ${results.length > 0 ? 
                                (results.reduce((sum, r) => sum + (r.obtainedMarks/r.maxMarks)*100, 0) / results.length).toFixed(2) + '%' 
                                : '-'}</p>
                        </div>
                    </div>
                </div>
            `;
        } catch (e) {
            console.error(e);
            content.innerHTML = emptyState('Error loading profile');
        }
    }
};

export default StudentProfile;
