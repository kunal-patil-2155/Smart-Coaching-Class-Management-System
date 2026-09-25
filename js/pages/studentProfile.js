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
                <div style="display: flex; gap: 20px; align-items: flex-start; flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 250px;">
                        <div class="card">
                            <div class="card-header"><h4>Personal Information</h4></div>
                            <div style="text-align: center; margin-bottom: 20px;">
                                <div style="width: 120px; height: 120px; border-radius: 50%; overflow: hidden; margin: 0 auto 10px; border: 2px solid var(--border-color); background: var(--bg-color); display: flex; align-items: center; justify-content: center;">
                                    <img id="profile-photo-img" src="${student.photoUrl || 'assets/icons/favicon-96x96.png'}" style="width: 100%; height: 100%; object-fit: cover; ${student.photoUrl ? '' : 'opacity: 0.5;'}">
                                </div>
                                ${(window.currentUserRole === 'admin' || window.currentUserProfile?.studentDocId === studentId) ? `
                                    <label for="profile-photo-upload" class="btn btn-outline btn-sm" style="cursor: pointer; padding: 4px 10px; font-size: 12px;" id="upload-label">
                                        <i class="fas fa-camera"></i> Change Photo
                                    </label>
                                    <input type="file" id="profile-photo-upload" accept="image/*" style="display: none;">
                                ` : ''}
                            </div>
                            <p><strong>Name:</strong> ${student.name}</p>
                            <p><strong>Email:</strong> ${student.email}</p>
                            <p><strong>Mobile:</strong> ${student.mobile}</p>
                            <p><strong>Gender:</strong> ${student.gender || '-'}</p>
                            <p><strong>Date of Birth:</strong> ${student.dob || '-'}</p>
                            <p><strong>Address:</strong> ${student.address || '-'}</p>
                        </div>
                    </div>
                    <div style="flex: 2; min-width: 300px;">
                        <div class="card" style="margin-bottom: 20px;">
                            <div class="card-header"><h4>Academic Information</h4></div>
                            <div class="stats-grid" style="grid-template-columns: 1fr 1fr; gap: 15px;">
                                <div><p><strong>Course:</strong> ${courseName}</p></div>
                                <div><p><strong>Year:</strong> ${yearName}</p></div>
                                <div><p><strong>Semester:</strong> ${semesterName}</p></div>
                                <div><p><strong>Batch:</strong> ${batchName}</p></div>
                                <div><p><strong>Status:</strong> <span class="badge ${student.status === 'Active' ? 'badge-success' : 'badge-danger'}">${student.status || 'Active'}</span></p></div>
                            </div>
                        </div>

                        ${window.currentUserRole === 'admin' ? `
                        <div class="card" style="margin-bottom: 20px;">
                            <div class="card-header"><h4>System Information</h4></div>
                            <div class="stats-grid" style="grid-template-columns: 1fr 1fr; gap: 15px;">
                                <div><p><strong>Student ID:</strong> ${student.studentId || '-'}</p></div>
                                <div><p><strong>Document ID:</strong> ${studentId}</p></div>
                                <div><p><strong>Auth Link:</strong> ${linkStatus}</p></div>
                            </div>
                        </div>
                        ` : ''}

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
