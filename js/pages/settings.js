import { showToast } from '../components/toast.js';
import { settingsService } from '../services/settingsService.js';
import { db } from '../firebase.js';
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { changeAdminEmail, changeUserPassword } from '../auth.js';
import { emptyState } from '../utils.js';

const Settings = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        return `
            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Settings</h2>
                <p style="color: var(--text-secondary);">Configure system preferences and account security.</p>
            </div>
            
            <div style="display: flex; gap: var(--space-6); flex-wrap: wrap; margin-bottom: var(--space-6);">
                ${isAdmin ? `
                <div class="card" style="flex: 1; min-width: 300px; box-shadow: var(--shadow-sm); margin: 0;">
                    <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                        <h4 style="margin: 0;"><i class="fas fa-building text-primary"></i> Institute Profile</h4>
                    </div>
                    <div style="padding: var(--space-4);">
                        <div class="form-group">
                            <label>Institute Name</label>
                            <input type="text" id="inst-name" class="form-control" placeholder="Institute Name">
                        </div>
                        <div class="form-group">
                            <label>Email Address</label>
                            <input type="email" id="inst-email" class="form-control" placeholder="contact@example.com">
                        </div>
                        <div class="form-group">
                            <label>Phone Number</label>
                            <input type="text" id="inst-phone" class="form-control" placeholder="Phone Number">
                        </div>
                        <div class="form-group">
                            <label>Address</label>
                            <textarea id="inst-address" class="form-control" rows="3" placeholder="Full address"></textarea>
                        </div>
                        <button class="btn btn-primary" id="btn-save-inst" style="width: 100%;">
                            <i class="fas fa-save"></i> Save Institute Profile
                        </button>
                    </div>
                </div>
                ` : ''}

                <div class="card" style="flex: 1; min-width: 300px; box-shadow: var(--shadow-sm); margin: 0;">
                    <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                        <h4 style="margin: 0;"><i class="fas fa-user-circle text-primary"></i> My Profile</h4>
                    </div>
                    <div style="padding: var(--space-4); display: flex; flex-direction: column; height: calc(100% - 60px);">
                        <div class="form-group">
                            <label>Name</label>
                            <input type="text" id="profile-name" class="form-control" value="${window.currentUserProfile?.name || ''}" ${isAdmin ? '' : 'disabled'}>
                        </div>
                        <div class="form-group">
                            <label>Email Account</label>
                            <input type="email" id="profile-current-email" class="form-control" value="${window.currentUser?.email || ''}" disabled>
                        </div>
                        <div class="form-group">
                            <label>Role</label>
                            <input type="text" class="form-control" value="${(window.currentUserRole || '').toUpperCase()}" disabled style="background: var(--surface-hover); font-weight: bold;">
                        </div>
                        ${isAdmin ? `
                        <button class="btn btn-primary" id="btn-save-profile" style="width: 100%; margin-top: auto;">
                            <i class="fas fa-save"></i> Save Personal Profile
                        </button>
                        ` : `<div style="margin-top: auto; font-size: 13px; color: var(--text-secondary);"><i class="fas fa-info-circle"></i> Students cannot edit their names here. Please contact admin.</div>`}
                    </div>
                </div>
            </div>

            <div style="display: flex; gap: var(--space-6); flex-wrap: wrap;">
                ${isAdmin ? `
                <div class="card" style="flex: 1; min-width: 300px; box-shadow: var(--shadow-sm); border-left: 4px solid var(--warning-color); margin: 0;">
                    <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                        <h4 style="margin: 0;"><i class="fas fa-envelope text-warning"></i> Change Login Email</h4>
                    </div>
                    <div style="padding: var(--space-4);">
                        <div class="form-group">
                            <label>Current Password</label>
                            <input type="password" id="email-current-pwd" class="form-control" placeholder="Required for verification">
                        </div>
                        <div class="form-group">
                            <label>New Email Address</label>
                            <input type="email" id="email-new" class="form-control" placeholder="New Email">
                        </div>
                        <div class="form-group">
                            <label>Confirm New Email</label>
                            <input type="email" id="email-confirm" class="form-control" placeholder="Confirm New Email">
                        </div>
                        <button class="btn btn-outline" id="btn-change-email" style="width: 100%; border-color: var(--warning-color); color: var(--warning-color);">
                            Update Login Email
                        </button>
                    </div>
                </div>
                ` : ''}

                <div class="card" style="flex: 1; min-width: 300px; box-shadow: var(--shadow-sm); margin: 0;">
                    <div class="card-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: var(--space-3);">
                        <h4 style="margin: 0;"><i class="fas fa-key text-primary"></i> Change Password</h4>
                    </div>
                    <div style="padding: var(--space-4);">
                        <div class="form-group">
                            <label>Current Password</label>
                            <input type="password" id="pwd-current" class="form-control" placeholder="Current Password">
                        </div>
                        <div class="form-group">
                            <label>New Password</label>
                            <input type="password" id="pwd-new" class="form-control" placeholder="Minimum 6 characters">
                        </div>
                        <div class="form-group">
                            <label>Confirm New Password</label>
                            <input type="password" id="pwd-confirm" class="form-control" placeholder="Re-enter New Password">
                        </div>
                        <button class="btn btn-primary" id="btn-change-pwd" style="width: 100%;">
                            Update Password
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';
        if (isAdmin) {
            try {
                const btnSaveInst = document.getElementById('btn-save-inst');
                const origText = btnSaveInst.innerHTML;
                btnSaveInst.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading...';
                
                const settings = await settingsService.getInstituteSettings();
                if (settings) {
                    document.getElementById('inst-name').value = settings.name || '';
                    document.getElementById('inst-email').value = settings.email || '';
                    document.getElementById('inst-phone').value = settings.phone || '';
                    document.getElementById('inst-address').value = settings.address || '';
                }
                btnSaveInst.innerHTML = origText;

                document.getElementById('btn-save-inst').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-save-inst');
                    const oText = btn.innerHTML;
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
                    
                    const name = document.getElementById('inst-name').value.trim();
                    const email = document.getElementById('inst-email').value.trim();
                    const phone = document.getElementById('inst-phone').value.trim();
                    const address = document.getElementById('inst-address').value.trim();
                    
                    if (!name || !email) {
                        showToast('Institute Name and Email are required', 'error');
                        btn.disabled = false;
                        btn.innerHTML = oText;
                        return;
                    }

                    try {
                        await settingsService.saveInstituteSettings({ name, email, phone, address });
                        showToast('Institute settings saved successfully', 'success');
                        
                        // Update UI header branding
                        const brandingEl = document.getElementById('branding-title');
                        if(brandingEl) brandingEl.textContent = name;
                        document.title = `${document.title.split('-')[0]} - ${name}`;
                    } catch (e) {
                        console.error(e);
                        showToast('Failed to save institute settings', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.innerHTML = oText;
                    }
                });

                document.getElementById('btn-save-profile').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-save-profile');
                    const oText = btn.innerHTML;
                    const newName = document.getElementById('profile-name').value.trim();
                    if (!newName) {
                        showToast('Name is required', 'error');
                        return;
                    }
                    
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
                    try {
                        await setDoc(doc(db, 'users', window.currentUser.uid), { name: newName }, { merge: true });
                        window.currentUserProfile.name = newName;
                        
                        // Update UI header name
                        const userNameEl = document.getElementById('user-name');
                        if(userNameEl) userNameEl.textContent = newName;
                        
                        showToast('Profile updated successfully', 'success');
                    } catch(e) {
                        console.error(e);
                        showToast('Failed to update profile', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.innerHTML = oText;
                    }
                });

                document.getElementById('btn-change-email').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-change-email');
                    const oText = btn.innerHTML;
                    const currentPwd = document.getElementById('email-current-pwd').value;
                    const newEmail = document.getElementById('email-new').value.trim();
                    const confirmEmail = document.getElementById('email-confirm').value.trim();

                    if (!currentPwd || !newEmail || !confirmEmail) {
                        showToast('All fields are required', 'error');
                        return;
                    }
                    if (newEmail !== confirmEmail) {
                        showToast('New email addresses do not match', 'error');
                        return;
                    }
                    if (newEmail === window.currentUser.email) {
                        showToast('New email must be different from current email', 'error');
                        return;
                    }

                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';
                    try {
                        await changeAdminEmail(currentPwd, newEmail);
                        showToast('Verification email sent. Please verify the new email address.', 'success');
                        
                        document.getElementById('email-current-pwd').value = '';
                        document.getElementById('email-new').value = '';
                        document.getElementById('email-confirm').value = '';
                    } catch (e) {
                        showToast(e.message, 'error');
                    } finally {
                        btn.disabled = false;
                        btn.innerHTML = oText;
                    }
                });
            } catch(e) {
                console.error('Admin settings load error', e);
            }
        } // End if(isAdmin)

        document.getElementById('btn-change-pwd').addEventListener('click', async () => {
            const btn = document.getElementById('btn-change-pwd');
            const oText = btn.innerHTML;
            const currentPwd = document.getElementById('pwd-current').value;
            const newPwd = document.getElementById('pwd-new').value;
            const confirmPwd = document.getElementById('pwd-confirm').value;

            if (!currentPwd || !newPwd || !confirmPwd) {
                showToast('All fields are required', 'error');
                return;
            }
            if (newPwd !== confirmPwd) {
                showToast('New passwords do not match', 'error');
                return;
            }
            if (newPwd.length < 6) {
                showToast('New password must be at least 6 characters long', 'error');
                return;
            }
            if (currentPwd === newPwd) {
                showToast('New password must be different from current password', 'error');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';
            try {
                await changeUserPassword(currentPwd, newPwd);
                showToast('Password successfully updated', 'success');
                
                document.getElementById('pwd-current').value = '';
                document.getElementById('pwd-new').value = '';
                document.getElementById('pwd-confirm').value = '';
            } catch (e) {
                showToast(e.message, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oText;
            }
        });
    }
};

export default Settings;
