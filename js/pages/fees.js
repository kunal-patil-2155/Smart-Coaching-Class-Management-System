import { feeService, paymentService } from '../services/extraServices.js';
import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { courseService, yearService, semesterService } from '../services/academicService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { emptyState, formatCurrency, formatDate } from '../utils.js';

const Fees = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        return `
            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">${isAdmin ? 'Fees & Payments' : 'My Fees'}</h2>
                <p style="color: var(--text-secondary);">${isAdmin ? 'Manage fee structures and track student payments.' : 'View your fee details and payment history.'}</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">${isAdmin ? 'Fee Management' : 'Fee Details'}</h3>
                </div>
                ${isAdmin ? `
                <div class="filters-bar" style="flex-wrap: wrap; gap: 10px;">
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Course</label>
                        <select id="fee-course" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Year</label>
                        <select id="fee-year" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Semester</label>
                        <select id="fee-sem" class="form-control"><option value="">All</option></select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Batch</label>
                        <select id="fee-batch" class="form-control"><option value="">All Batches</option></select>
                    </div>
                    <div class="form-group" style="flex: 2; min-width: 200px;">
                        <label>Select Student</label>
                        <select id="fee-student" class="form-control"><option value="">Loading...</option></select>
                    </div>
                </div>
                ` : ''}

                <div id="fee-details-area" style="display: none;">
                    <div class="stats-grid">
                        <div class="stat-card">
                            <div class="stat-icon" style="background: #e0e7ff; color: #4361ee;"><i class="fas fa-file-invoice"></i></div>
                            <div class="stat-info">
                                <h3>Total Fee</h3>
                                <p id="lbl-total-fee">-</p>
                            </div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-icon" style="background: #d1fae5; color: #10b981;"><i class="fas fa-check-circle"></i></div>
                            <div class="stat-info">
                                <h3>Total Paid</h3>
                                <p id="lbl-total-paid">-</p>
                            </div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-icon" style="background: #fee2e2; color: #ef4444;"><i class="fas fa-exclamation-circle"></i></div>
                            <div class="stat-info">
                                <h3>Remaining</h3>
                                <p id="lbl-remaining">-</p>
                            </div>
                        </div>
                    </div>

                    ${isAdmin ? `
                    <div style="margin-bottom: 20px;">
                        <button class="btn btn-primary" id="btn-record-payment"><i class="fas fa-plus"></i> Record Payment</button>
                        <button class="btn btn-outline" id="btn-set-fee"><i class="fas fa-cog"></i> Set Total Fee</button>
                    </div>
                    ` : ''}

                    <h4>Payment History</h4>
                    <div class="table-responsive">
                        <table class="table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Amount</th>
                                    <th>Mode</th>
                                    <th>Reference</th>
                                </tr>
                            </thead>
                            <tbody id="payments-body">
                                <tr><td colspan="4" class="text-center">Loading...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';
        let currentStudentId = null;
        let currentFeeRecord = null;
        
        const loadStudentData = async (studentId) => {
            if (!studentId) {
                document.getElementById('fee-details-area').style.display = 'none';
                return;
            }
            currentStudentId = studentId;
            document.getElementById('fee-details-area').style.display = 'block';
            
            try {
                const fees = await feeService.getByStudent(studentId);
                const payments = await paymentService.getByStudent(studentId);
                
                currentFeeRecord = fees.length > 0 ? fees[0] : null;
                const totalFee = currentFeeRecord ? Number(currentFeeRecord.totalAmount) : 0;
                
                const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
                const remaining = totalFee - totalPaid;

                document.getElementById('lbl-total-fee').textContent = formatCurrency(totalFee);
                document.getElementById('lbl-total-paid').textContent = formatCurrency(totalPaid);
                document.getElementById('lbl-remaining').textContent = formatCurrency(remaining > 0 ? remaining : 0);

                const tbody = document.getElementById('payments-body');
                if (payments.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="4">${emptyState('No payments recorded')}</td></tr>`;
                } else {
                    payments.sort((a, b) => new Date(b.date) - new Date(a.date));
                    tbody.innerHTML = payments.map(p => `
                        <tr>
                            <td>${formatDate(p.date)}</td>
                            <td><strong>${formatCurrency(p.amount)}</strong></td>
                            <td>${p.mode || 'Cash'}</td>
                            <td>${p.reference || '-'}</td>
                        </tr>
                    `).join('');
                }
            } catch (err) {
                console.error(err);
            }
        };

        if (isAdmin) {
            let allCourses = [], allYears = [], allSems = [], allBatches = [], allStudents = [];

            try {
                [allCourses, allYears, allSems, allBatches, allStudents] = await Promise.all([
                    courseService.getAll(),
                    yearService.getAll(),
                    semesterService.getAll(),
                    batchService.getAll(),
                    studentService.getAll()
                ]);
                
                const selectCourse = document.getElementById('fee-course');
                const selectYear = document.getElementById('fee-year');
                const selectSem = document.getElementById('fee-sem');
                const selectBatch = document.getElementById('fee-batch');
                const selectStudent = document.getElementById('fee-student');

                const populateSelect = (el, items, defaultText = 'All') => {
                    el.innerHTML = `<option value="">${defaultText}</option>` + 
                        items.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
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

                    // Only update batch dropdown if it was a higher-level change
                    if (!bId && (cId || yId || sId || true)) {
                        populateSelect(selectBatch, filteredBatches, 'All Batches');
                    }

                    selectStudent.innerHTML = `<option value="">Select Student...</option>` + 
                        filteredStudents.map(s => `<option value="${s.id}">${s.name} (${s.studentId})</option>`).join('');
                    
                    loadStudentData('');
                };

                updateFilters();

                selectCourse.addEventListener('change', () => { selectBatch.value = ''; updateFilters(); });
                selectYear.addEventListener('change', () => { selectBatch.value = ''; updateFilters(); });
                selectSem.addEventListener('change', () => { selectBatch.value = ''; updateFilters(); });
                selectBatch.addEventListener('change', updateFilters);
                selectStudent.addEventListener('change', (e) => loadStudentData(e.target.value));

            } catch (err) {
                console.error(err);
            }

            document.getElementById('btn-set-fee').addEventListener('click', () => {
                showModal({
                    title: 'Set Total Fee',
                    content: `
                        <div class="form-group">
                            <label>Total Fee Amount (₹)</label>
                            <input type="number" id="inp-total-fee" class="form-control" required min="0" value="${currentFeeRecord ? currentFeeRecord.totalAmount : ''}">
                        </div>
                    `,
                    onSave: async () => {
                        const amount = Number(document.getElementById('inp-total-fee').value);
                        if (!Number.isFinite(amount) || amount < 0) {
                            showToast('Enter a valid total fee amount', 'error');
                            return false;
                        }

                        const payments = await paymentService.getByStudent(currentStudentId);
                        const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
                        if (amount < totalPaid) {
                            showToast(`Total fee cannot be less than already paid amount (${formatCurrency(totalPaid)})`, 'error');
                            return false;
                        }
                        
                        if (currentFeeRecord) {
                            await feeService.update(currentFeeRecord.id, { totalAmount: amount });
                        } else {
                            await feeService.create({ studentId: currentStudentId, totalAmount: amount });
                        }
                        showToast('Fee updated', 'success');
                        loadStudentData(currentStudentId);
                        return true;
                    }
                });
            });

            document.getElementById('btn-record-payment').addEventListener('click', () => {
                showModal({
                    title: 'Record Payment',
                    content: `
                        <div class="form-group">
                            <label>Amount (₹)</label>
                            <input type="number" id="pay-amount" class="form-control" required min="1">
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Date</label>
                                <input type="date" id="pay-date" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
                            </div>
                            <div class="form-group">
                                <label>Payment Mode</label>
                                <select id="pay-mode" class="form-control">
                                    <option value="Cash">Cash</option>
                                    <option value="UPI">UPI</option>
                                    <option value="Bank Transfer">Bank Transfer</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Reference / Note</label>
                            <input type="text" id="pay-ref" class="form-control">
                        </div>
                    `,
                    onSave: async () => {
                        const amount = document.getElementById('pay-amount').value;
                        const date = document.getElementById('pay-date').value;
                        const mode = document.getElementById('pay-mode').value;
                        const reference = document.getElementById('pay-ref').value;

                        const numericAmount = Number(amount);
                        if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !date) {
                            showToast('Invalid payment details', 'error');
                            return false;
                        }

                        const fees = await feeService.getByStudent(currentStudentId);
                        const payments = await paymentService.getByStudent(currentStudentId);
                        const totalFee = fees.length > 0 ? Number(fees[0].totalAmount || 0) : 0;
                        const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
                        const remaining = totalFee - totalPaid;

                        if (totalFee <= 0) {
                            showToast('Set the total fee before recording a payment', 'error');
                            return false;
                        }
                        if (numericAmount > remaining) {
                            showToast(`Payment cannot exceed remaining fee (${formatCurrency(Math.max(0, remaining))})`, 'error');
                            return false;
                        }

                        await paymentService.create({
                            studentId: currentStudentId,
                            amount: numericAmount,
                            date, mode, reference
                        });
                        
                        showToast('Payment recorded successfully', 'success');
                        loadStudentData(currentStudentId);
                        return true;
                    }
                });
            });
        } else {
            // Student View
            const studentId = window.currentUserProfile?.studentDocId;
            if (studentId) {
                loadStudentData(studentId);
            } else {
                document.getElementById('fee-details-area').innerHTML = emptyState('Student profile not linked');
                document.getElementById('fee-details-area').style.display = 'block';
            }
        }
    }
};
export default Fees;
