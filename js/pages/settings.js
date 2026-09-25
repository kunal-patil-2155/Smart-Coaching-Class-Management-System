import { showToast } from '../components/toast.js';
import { settingsService } from '../services/settingsService.js';
import { db } from '../firebase.js';
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { changeAdminEmail, changeUserPassword } from '../auth.js';

const Settings = {
    async render() {
        const isAdmin = window.currentUserRole === 'admin';
        return `

            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Settings</h2>
                <p style="color: var(--text-secondary);">Configure system preferences and institute profile.</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Settings</h3>
                </div>
                <div class="form-row">
                    ${isAdmin ? `
                    <div class="card" style="flex: 1;">
                        <div class="card-header"><h4>Institute Profile</h4></div>
                        <div class="form-group">
                            <label>Institute Name</label>
                            <input type="text" id="inst-name" class="form-control" placeholder="Institute Name">
                        </div>
                        <div class="form-group">
                            <label>Email</label>
                            <input type="email" id="inst-email" class="form-control" placeholder="contact@example.com">
                        </div>
                        <div class="form-group">
                            <label>Phone</label>
                            <input type="text" id="inst-phone" class="form-control" placeholder="Phone Number">
                        </div>
                        <div class="form-group">
                            <label>Address</label>
                            <textarea id="inst-address" class="form-control" rows="2"></textarea>
                        </div>
                        <button class="btn btn-primary" id="btn-save-inst">Save Settings</button>
                    </div>
                    ` : ''}

                    <div class="card" style="flex: 1;">
                        <div class="card-header"><h4>My Profile</h4></div>
                        <div class="form-group">
                            <label>Name</label>
                            <input type="text" id="profile-name" class="form-control" value="${window.currentUserProfile?.name || ''}" ${isAdmin ? '' : 'disabled'}>
                        </div>
                        <div class="form-group">
                            <label>Email</label>
                            <input type="email" id="profile-current-email" class="form-control" value="${window.currentUser?.email || ''}" disabled>
                        </div>
                        <div class="form-group">
                            <label>Role</label>
                            <input type="text" class="form-control" value="${window.currentUserRole || ''}" disabled>
                        </div>
                        ${isAdmin ? `<button class="btn btn-primary" id="btn-save-profile">Save Profile</button>` : ''}
                    </div>
                </div>

                <div class="card-header" style="margin-top: var(--space-6);">
                    <h3 class="card-title">Account Security</h3>
                </div>
                <div class="form-row">
                    ${isAdmin ? `
                    <div class="card" style="flex: 1;">
                        <div class="card-header"><h4>Change Login Email</h4></div>
                        <div class="form-group">
                            <label>Current Password</label>
                            <input type="password" id="email-current-pwd" class="form-control" placeholder="Current Password">
                        </div>
                        <div class="form-group">
                            <label>New Email</label>
                            <input type="email" id="email-new" class="form-control" placeholder="New Email">
                        </div>
                        <div class="form-group">
                            <label>Confirm New Email</label>
                            <input type="email" id="email-confirm" class="form-control" placeholder="Confirm New Email">
                        </div>
                        <button class="btn btn-primary" id="btn-change-email">Change Email</button>
                    </div>
                    ` : ''}

                    <div class="card" style="flex: 1;">
                        <div class="card-header"><h4>Change Password</h4></div>
                        <div class="form-group">
                            <label>Current Password</label>
                            <input type="password" id="pwd-current" class="form-control" placeholder="Current Password">
                        </div>
                        <div class="form-group">
                            <label>New Password</label>
                            <input type="password" id="pwd-new" class="form-control" placeholder="New Password (min 6 chars)">
                        </div>
                        <div class="form-group">
                            <label>Confirm New Password</label>
                            <input type="password" id="pwd-confirm" class="form-control" placeholder="Confirm New Password">
                        </div>
                        <button class="btn btn-primary" id="btn-change-pwd">Change Password</button>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        const isAdmin = window.currentUserRole === 'admin';
        if (isAdmin) {
            try {
                const settings = await settingsService.getInstituteSettings();
                if (settings) {
                    document.getElementById('inst-name').value = settings.name || '';
                    document.getElementById('inst-email').value = settings.email || '';
                    document.getElementById('inst-phone').value = settings.phone || '';
                    document.getElementById('inst-address').value = settings.address || '';
                }

                document.getElementById('btn-save-inst').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-save-inst');
                    btn.disabled = true;
                    btn.textContent = 'Saving...';
                    
                    const name = document.getElementById('inst-name').value;
                    const email = document.getElementById('inst-email').value;
                    const phone = document.getElementById('inst-phone').value;
                    const address = document.getElementById('inst-address').value;
                    
                    if (!name || !email) {
                        showToast('Name and email are required', 'error');
                        btn.disabled = false;
                        btn.textContent = 'Save Settings';
                        return;
                    }

                    try {
                        await settingsService.saveInstituteSettings({ name, email, phone, address });
                        showToast('Institute settings saved', 'success');
                    } catch (e) {
                        console.error(e);
                        showToast('Failed to save settings', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.textContent = 'Save Settings';
                    }
                });

                document.getElementById('btn-save-profile').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-save-profile');
                    const newName = document.getElementById('profile-name').value.trim();
                    if (!newName) {
                        showToast('Name is required', 'error');
                        return;
                    }
                    
                    btn.disabled = true;
                    btn.textContent = 'Saving...';
                    try {
                        await setDoc(doc(db, 'users', window.currentUser.uid), { name: newName }, { merge: true });
                        window.currentUserProfile.name = newName;
                        showToast('Profile updated', 'success');
                    } catch(e) {
                        console.error(e);
                        showToast('Failed to update profile', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.textContent = 'Save Profile';
                    }
                });

                document.getElementById('btn-change-email').addEventListener('click', async () => {
                    const btn = document.getElementById('btn-change-email');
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
                    btn.textContent = 'Updating...';
                    try {
                        await changeAdminEmail(currentPwd, newEmail);
                        showToast('Verification email sent. Please open the new email address and click the verification link to complete the email change.', 'success');
                        
                        // Clear fields
                        document.getElementById('email-current-pwd').value = '';
                        document.getElementById('email-new').value = '';
                        document.getElementById('email-confirm').value = '';
                    } catch (e) {
                        showToast(e.message, 'error');
                    } finally {
                        btn.disabled = false;
                        btn.textContent = 'Change Email';
                    }
                });
            } catch(e) {
                console.error('Admin settings load error', e);
            }
        } // End if(isAdmin)

        document.getElementById('btn-change-pwd').addEventListener('click', async () => {
            const btn = document.getElementById('btn-change-pwd');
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
                    btn.textContent = 'Updating...';
                    try {
                        await changeUserPassword(currentPwd, newPwd);
                        showToast('Password successfully updated', 'success');
                        
                        // Clear fields
                        document.getElementById('pwd-current').value = '';
                        document.getElementById('pwd-new').value = '';
                        document.getElementById('pwd-confirm').value = '';
                    } catch (e) {
                        showToast(e.message, 'error');
                    } finally {
                        btn.disabled = false;
                        btn.textContent = 'Change Password';
                    }
        });
    }
};

export default Settings;
