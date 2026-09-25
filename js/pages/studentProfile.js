import { studentService } from '../services/studentService.js';
import { batchService } from '../services/batchService.js';
import { feeService, paymentService } from '../services/extraServices.js';
import { resultService } from '../services/extraServices.js';
import { courseService, yearService, semesterService } from '../services/academicService.js';
import { userService } from '../services/userService.js';
import { emptyState, formatCurrency, formatDate } from '../utils.js';
import { storage } from '../firebase.js';
import { ref, uploadBytes, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';
import { showToast } from '../components/toast.js';

const StudentProfile = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        const backLink = isAdmin ? '#students' : '#dashboard';
        const backText = isAdmin ? 'Back to List' : 'Back to Dashboard';
        return `
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Student Profile</h3>
                    <a href="${backLink}" class="btn btn-outline"><i class="fas fa-arrow-left"></i> ${backText}</a>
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
            
            let courseName = '-', yearName = '-', semesterName = '-';
            if (batch) {
                if (batch.courseId) {
                    const c = await courseService.getById(batch.courseId);
                    courseName = c ? c.name : '-';
                }
                if (batch.yearId) {
                    const y = await yearService.getById(batch.yearId);
                    yearName = y ? y.name : '-';
                }
                if (batch.semesterId) {
                    const s = await semesterService.getById(batch.semesterId);
                    semesterName = s ? s.name : '-';
                }
            }

            let linkStatus = 'Not Linked';
            if (window.currentUserRole === 'admin') {
                try {
                    const users = await userService.getByStudentDocId(studentId);
                    if (users.length > 0) linkStatus = 'Linked (Active)';
                } catch (e) {
                    console.warn('Could not check link status', e);
                }
            }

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
                <div style="display: flex; gap: var(--space-6); align-items: flex-start; flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 250px;">
                        <div class="card" style="box-shadow: var(--shadow-md);">
                            <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                                <h4 style="margin: 0; display: flex; align-items: center; gap: 8px;"><i class="fas fa-user-circle text-primary"></i> Personal Info</h4>
                            </div>
                            <div style="padding: var(--space-4); text-align: center;">
                                <div style="width: 120px; height: 120px; border-radius: 50%; overflow: hidden; margin: 0 auto 10px; border: 3px solid var(--border-color); background: var(--surface-hover); display: flex; align-items: center; justify-content: center; font-size: 48px; color: var(--text-muted);">
                                    ${student.photoUrl ? 
                                        `<img id="profile-photo-img" src="${student.photoUrl}" style="width: 100%; height: 100%; object-fit: cover;">` : 
                                        `<i class="fas fa-user" id="profile-photo-icon"></i>`
                                    }
                                </div>
                                ${!student.photoUrl ? '<div style="font-size: 12px; color: var(--text-secondary); margin-bottom: var(--space-3);">Profile photo unavailable<br><span style="font-size: 10px; color: var(--warning-color);">Pending V1.3 Storage Update</span></div>' : ''}
                                
                                ${(window.currentUserRole === 'admin' || window.currentUserProfile?.studentDocId === studentId) ? `
                                    <label for="profile-photo-upload" class="btn btn-outline btn-sm" style="cursor: pointer; font-size: 13px;" id="upload-label">
                                        <i class="fas fa-camera"></i> Change Photo
                                    </label>
                                    <input type="file" id="profile-photo-upload" accept="image/*" style="display: none;">
                                ` : ''}
                            </div>
                            <div style="padding: 0 var(--space-4) var(--space-4) var(--space-4);">
                                <div style="margin-bottom: var(--space-2);"><small style="color: var(--text-secondary); display: block;">Full Name</small><strong>${student.name}</strong></div>
                                <div style="margin-bottom: var(--space-2);"><small style="color: var(--text-secondary); display: block;">Email</small><strong>${student.email}</strong></div>
                                <div style="margin-bottom: var(--space-2);"><small style="color: var(--text-secondary); display: block;">Mobile</small><strong>${student.mobile}</strong></div>
                                <div style="margin-bottom: var(--space-2);"><small style="color: var(--text-secondary); display: block;">Gender</small><strong>${student.gender || '-'}</strong></div>
                                <div style="margin-bottom: var(--space-2);"><small style="color: var(--text-secondary); display: block;">Date of Birth</small><strong>${student.dob ? formatDate(student.dob) : '-'}</strong></div>
                                <div><small style="color: var(--text-secondary); display: block;">Address</small><strong>${student.address || '-'}</strong></div>
                            </div>
                        </div>
                    </div>
                    <div style="flex: 2; min-width: 300px; display: flex; flex-direction: column; gap: var(--space-4);">
                        <div class="card" style="margin: 0; box-shadow: var(--shadow-sm);">
                            <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                                <h4 style="margin: 0; display: flex; align-items: center; gap: 8px;"><i class="fas fa-graduation-cap text-primary"></i> Academic Info</h4>
                            </div>
                            <div style="padding: var(--space-4);">
                                <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-4);">
                                    <div><small style="color: var(--text-secondary); display: block;">Course</small><strong style="font-size: 15px;">${courseName}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Year</small><strong style="font-size: 15px;">${yearName}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Semester</small><strong style="font-size: 15px;">${semesterName}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Batch</small><strong style="font-size: 15px;">${batchName}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Status</small><span class="badge ${student.status === 'Active' ? 'badge-success' : 'badge-danger'}" style="font-size: 13px;">${student.status || 'Active'}</span></div>
                                </div>
                            </div>
                        </div>

                        ${window.currentUserRole === 'admin' ? `
                        <div class="card" style="margin: 0; box-shadow: var(--shadow-sm);">
                            <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                                <h4 style="margin: 0; display: flex; align-items: center; gap: 8px;"><i class="fas fa-server text-primary"></i> System Info</h4>
                            </div>
                            <div style="padding: var(--space-4);">
                                <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-4);">
                                    <div><small style="color: var(--text-secondary); display: block;">Student ID</small><strong style="font-family: monospace;">${student.studentId || '-'}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Document ID</small><strong style="font-family: monospace;">${studentId}</strong></div>
                                    <div><small style="color: var(--text-secondary); display: block;">Auth Link</small><span class="badge ${linkStatus.includes('Active') ? 'badge-success' : 'badge-warning'}">${linkStatus}</span></div>
                                </div>
                            </div>
                        </div>
                        ` : ''}

                        <div class="stats-grid" style="margin-top: 0;">
                            <div class="stat-card" style="box-shadow: var(--shadow-sm);">
                                <div class="stat-info">
                                    <h3>Total Fee</h3>
                                    <p>${formatCurrency(totalFee)}</p>
                                </div>
                            </div>
                            <div class="stat-card" style="box-shadow: var(--shadow-sm);">
                                <div class="stat-info">
                                    <h3 style="color: var(--success-color);">Paid</h3>
                                    <p>${formatCurrency(totalPaid)}</p>
                                </div>
                            </div>
                            <div class="stat-card" style="box-shadow: var(--shadow-sm);">
                                <div class="stat-info">
                                    <h3 style="color: var(--danger-color);">Remaining</h3>
                                    <p>${formatCurrency(remaining > 0 ? remaining : 0)}</p>
                                </div>
                            </div>
                        </div>
                        
                        <div class="card" style="margin: 0; box-shadow: var(--shadow-sm);">
                            <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                                <h4 style="margin: 0; display: flex; align-items: center; gap: 8px;"><i class="fas fa-chart-line text-primary"></i> Performance Summary</h4>
                            </div>
                            <div style="padding: var(--space-4); display: flex; gap: var(--space-6);">
                                <div><small style="color: var(--text-secondary); display: block;">Tests Attempted</small><strong style="font-size: 24px;">${results.length}</strong></div>
                                <div><small style="color: var(--text-secondary); display: block;">Average Score</small><strong style="font-size: 24px; color: var(--primary-color);">${results.length > 0 ? 
                                    (results.reduce((sum, r) => sum + (r.obtainedMarks/r.maxMarks)*100, 0) / results.length).toFixed(1) + '%' 
                                    : '-'}</strong></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const photoUpload = document.getElementById('profile-photo-upload');
            if (photoUpload) {
                photoUpload.addEventListener('change', async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;

                    if (!file.type.startsWith('image/')) {
                        showToast('Please select an image file', 'error');
                        return;
                    }

                    if (file.size > 5 * 1024 * 1024) {
                        showToast('Image must be less than 5MB', 'error');
                        return;
                    }

                    const label = document.getElementById('upload-label');
                    const img = document.getElementById('profile-photo-img');
                    
                    try {
                        label.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
                        label.style.pointerEvents = 'none';

                        const ext = file.name.split('.').pop();
                        const fileName = `avatar_${Date.now()}.${ext}`;
                        const storageRef = ref(storage, `students/${studentId}/profile/${fileName}`);
                        
                        await uploadBytes(storageRef, file);
                        const downloadUrl = await getDownloadURL(storageRef);
                        
                        await studentService.update(studentId, { photoUrl: downloadUrl });
                        
                        img.src = downloadUrl;
                        img.style.opacity = '1';
                        showToast('Profile photo updated', 'success');
                    } catch (err) {
                        console.error('Photo upload failed:', err);
                        showToast('Failed to upload photo', 'error');
                    } finally {
                        label.innerHTML = '<i class="fas fa-camera"></i> Change Photo';
                        label.style.pointerEvents = 'auto';
                        photoUpload.value = '';
                    }
                });
            }
        } catch (e) {
            console.error(e);
            content.innerHTML = emptyState('Error loading profile');
        }
    }
};

export default StudentProfile;
