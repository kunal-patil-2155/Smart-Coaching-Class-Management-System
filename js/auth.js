// auth.js
import { auth, db } from './firebase.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail, updatePassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { doc, getDoc, setDoc, collection, query, where, getDocs, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

export let currentUser = null;
export let currentUserRole = null;
export let currentUserProfile = null;

export const ALLOWED_AUTH_ROLES = Object.freeze(['Owner', 'student']);
const SAFE_INSTITUTE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const isPrivilegedRole = (role) => role === 'Owner';

export const isValidProfileInstituteId = (profile) => {
    if (!profile || !('instituteId' in profile) || profile.instituteId === undefined) {
        return true;
    }
    return typeof profile.instituteId === 'string' && SAFE_INSTITUTE_ID_REGEX.test(profile.instituteId);
};

let isAuthenticating = false;

async function verifyStudentClaimAccess(studentDocId, uid, conflictMessage, { isPreClaim = false } = {}) {
    try {
        const claimSnap = await getDoc(doc(db, 'student_claims', studentDocId));
        if (claimSnap.exists()) {
            const claimData = claimSnap.data();
            if (claimData?.uid && claimData.uid !== uid) {
                throw { code: 'auth/unauthorized', message: conflictMessage };
            }
        }
    } catch (claimErr) {
        if (claimErr?.code === 'auth/unauthorized') {
            throw claimErr;
        }
        if (claimErr?.code === 'permission-denied') {
            console.warn(`[AUTH] Permission denied reading student_claims/${studentDocId} for uid=${uid} (claim owned by another account).`);
            throw { code: 'auth/unauthorized', message: conflictMessage };
        }
        const errCode = claimErr?.code || 'unknown';
        const isNetworkError = errCode === 'unavailable' ||
            errCode === 'deadline-exceeded' ||
            errCode === 'auth/network-request-failed' ||
            /network|offline|timeout/i.test(claimErr?.message || '');
        console.error(`[AUTH] Unexpected error reading student_claims/${studentDocId} (${errCode}):`, claimErr?.message || claimErr);
        if (isNetworkError) {
            throw {
                code: 'auth/network-request-failed',
                message: isPreClaim
                    ? 'Unable to verify student claim due to a network error. Please try again.'
                    : 'Unable to verify student account status due to a network error. Please try again.'
            };
        }
        throw {
            code: 'auth/internal-error',
            message: 'Unable to verify student account status right now. Please try again or contact the administrator.'
        };
    }
}

export const login = async (email, password) => {
    isAuthenticating = true;
    try {
        console.log('[AUTH STEP 1] Firebase Auth starting');
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log(`[AUTH STEP 1] Firebase Auth successful. uid = ${user.uid}`);
        
        try {
            await user.reload();
        } catch (reloadErr) {
            console.warn('[AUTH STEP 1] user.reload warning:', reloadErr);
        }

        console.log(`[AUTH STEP 2] Reading users/${user.uid}`);
        let userDoc;
        try {
            userDoc = await getDoc(doc(db, 'users', user.uid));
        } catch (e) {
            console.error(`[AUTH STEP 2] Error reading users/${user.uid}:`, e.code, e.message);
            throw e;
        }
        
        if (!userDoc.exists()) {
            if (!user.emailVerified) {
                await signOut(auth);
                throw { code: 'auth/unverified', message: 'Please verify your email address before logging in.' };
            }
            
            let snap;
            try {
                const q = query(
                    collection(db, 'students'), 
                    where('email', '==', user.email.toLowerCase()),
                    where('status', '==', 'Active')
                );
                snap = await getDocs(q);
            } catch (e) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Could not resolve student profile. You must register with the exact email the administrator used.' };
            }

            if (snap.empty) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Your email is not registered with the coaching class. Please contact the administrator.' };
            }

            if (snap.size > 1) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Multiple student records found for this email address. Please contact the administrator.' };
            }

            const studentDoc = snap.docs[0];
            const studentData = studentDoc.data();
            if (studentData.status !== 'Active') {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Your student account is currently inactive. Please contact the class administrator.' };
            }

            if (studentData.authUid && studentData.authUid !== user.uid) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'This student profile is already linked to another account. Contact the administrator.' };
            }

            // Check if claim already exists in student_claims collection
            try {
                await verifyStudentClaimAccess(
                    studentDoc.id,
                    user.uid,
                    'This student profile has already been claimed by another account. Please contact the administrator.',
                    { isPreClaim: true }
                );
            } catch (claimErr) {
                await signOut(auth);
                throw claimErr;
            }

            try {
                const batch = writeBatch(db);
                const claimRef = doc(db, 'student_claims', studentDoc.id);
                const userRef = doc(db, 'users', user.uid);

                batch.set(claimRef, {
                    uid: user.uid,
                    studentDocId: studentDoc.id,
                    verifiedEmail: user.email.toLowerCase(),
                    claimedAt: serverTimestamp()
                });

                batch.set(userRef, {
                    role: 'student',
                    email: user.email.toLowerCase(),
                    studentId: studentData.studentId,
                    studentDocId: studentDoc.id,
                    ...(studentData.instituteId && SAFE_INSTITUTE_ID_REGEX.test(studentData.instituteId)
                        ? { instituteId: studentData.instituteId }
                        : {}),
                    status: 'Active',
                    createdAt: serverTimestamp()
                });

                await batch.commit();
                userDoc = await getDoc(userRef);
            } catch (e) {
                await signOut(auth);
                if (e.code === 'permission-denied' || e.message?.includes('permission') || e.code === 'already-exists') {
                    throw { code: 'auth/unauthorized', message: 'This student profile has already been claimed by another account. Please contact the administrator.' };
                }
                throw { code: 'auth/unauthorized', message: 'Could not claim student profile. The profile may already be linked to another account.' };
            }
        } else {
            const existingData = userDoc.data();
            if ('status' in existingData && existingData.status !== undefined && existingData.status !== 'Active') {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Your account is disabled. Please contact the administrator.' };
            }

            if (existingData.role === 'student' && !user.emailVerified) {
                await signOut(auth);
                throw { code: 'auth/unverified', message: 'Please verify your email address before logging in.' };
            }
        }

        const profile = userDoc.data();
        console.log(`[AUTH STEP 3] users profile loaded. role = ${profile.role}, studentId = ${profile.studentId}, studentDocId = ${profile.studentDocId}`);
        
        if (!ALLOWED_AUTH_ROLES.includes(profile.role)) {
            await signOut(auth);
            throw { code: 'auth/unauthorized', message: 'Account role is not configured. Contact administrator.' };
        }

        if (!isValidProfileInstituteId(profile)) {
            await signOut(auth);
            throw { code: 'auth/unauthorized', message: 'Account institute configuration is invalid. Contact administrator.' };
        }

        if (profile.role === 'student') {
            if (!profile.studentId || !profile.studentDocId) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student account is not linked to a student record. Contact administrator.' };
            }
            
            console.log(`[AUTH STEP 4] Querying students doc ${profile.studentDocId}`);
            let studentSnap;
            try {
                studentSnap = await getDoc(doc(db, 'students', profile.studentDocId));
            } catch (e) {
                console.error(`[AUTH STEP 4] Error fetching student record:`, e.code, e.message);
                throw e;
            }
            
            if (!studentSnap.exists()) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Linked student record not found in the database. Contact administrator.' };
            }

            const studentData = studentSnap.data();
            
            if (studentData.status !== 'Active') {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Your student account is currently inactive. Please contact the class administrator.' };
            }

            if (studentData.studentId !== profile.studentId) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student record ID mismatch detected. Contact administrator.' };
            }

            if (studentData.authUid && studentData.authUid !== user.uid) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student record is bound to another user account. Contact administrator.' };
            }

            if (profile.instituteId && studentData.instituteId && profile.instituteId !== studentData.instituteId) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student institute mismatch detected. Contact administrator.' };
            }

            try {
                await verifyStudentClaimAccess(
                    profile.studentDocId,
                    user.uid,
                    'Student record is bound to another user account. Contact administrator.'
                );
            } catch (claimErr) {
                await signOut(auth);
                throw claimErr;
            }

            profile.name = studentData.name;
            profile.batchId = studentData.batchId;
        }

        if (profile.role === 'Owner' && profile.email !== user.email) {
            console.log(`[AUTH STEP 6.5] Syncing admin email to users/${user.uid}`);
            try {
                await setDoc(doc(db, 'users', user.uid), { email: user.email }, { merge: true });
                profile.email = user.email;
            } catch (err) {
                console.error(`[AUTH STEP 6.5] Error syncing admin email:`, err);
            }
        }

        console.log(`[AUTH STEP 7] Student authentication initialization complete`);
        currentUserRole = profile.role;
        currentUserProfile = profile;
        return user;
    } catch (error) {
        if ((error.code === 'auth/unauthorized' || error.code === 'auth/unverified') && error.message) {
            throw new Error(error.message);
        }
        throw new Error(getErrorMessage(error.code) || error.message);
    } finally {
        isAuthenticating = false;
    }
};

export const logout = async () => {
    try {
        await signOut(auth);
    } catch (e) {
        console.warn('SignOut warning:', e);
    }
    currentUser = null;
    currentUserRole = null;
    currentUserProfile = null;
    if (typeof window !== 'undefined') {
        window.currentUser = null;
        window.currentUserRole = null;
        window.currentUserProfile = null;
        window.location.href = 'login.html';
    }
};

export const checkAuth = (callback) => {
    return onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            try {
                await user.reload();
            } catch (reloadErr) {
                console.warn('[checkAuth] user.reload failed (account may be deleted/disabled)', reloadErr);
                await signOut(auth);
                currentUser = null;
                currentUserRole = null;
                currentUserProfile = null;
                callback(null, null, null);
                return;
            }

            try {
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                if (userDoc.exists() && ALLOWED_AUTH_ROLES.includes(userDoc.data().role) && isValidProfileInstituteId(userDoc.data())) {
                    let profile = userDoc.data();
                    
                    if ('status' in profile && profile.status !== undefined && profile.status !== 'Active') {
                        console.warn('[checkAuth] User account status is disabled, inactive, or unrecognized.');
                        await signOut(auth);
                        currentUser = null;
                        currentUserRole = null;
                        currentUserProfile = null;
                        callback(null, null, null);
                        return;
                    }

                    if (profile.role === 'student') {
                        if (!user.emailVerified) {
                            console.warn('[checkAuth] Student email is not verified.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        if (!profile.studentId || !profile.studentDocId) {
                            console.warn('[checkAuth] Missing studentId or studentDocId in user doc.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }
                        
                        const studentSnap = await getDoc(doc(db, 'students', profile.studentDocId));
                        if (!studentSnap.exists()) {
                            console.warn('[checkAuth] Linked student record not found.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        const studentData = studentSnap.data();
                        
                        if (studentData.status !== 'Active') {
                            console.warn('[checkAuth] Student account is inactive.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        if (studentData.studentId !== profile.studentId) {
                            console.warn('[checkAuth] Student ID mismatch.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        if (studentData.authUid && studentData.authUid !== user.uid) {
                            console.warn('[checkAuth] Student authUid binding conflict.');
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        try {
                            await verifyStudentClaimAccess(
                                profile.studentDocId,
                                user.uid,
                                'Student record is bound to another user account. Contact administrator.'
                            );
                        } catch (claimErr) {
                            console.warn('[checkAuth] Failing closed on student_claims verification:', claimErr?.code, claimErr?.message);
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }

                        profile.name = studentData.name;
                        profile.batchId = studentData.batchId;
                    }
                    
                    if (profile.role === 'Owner' && profile.email !== user.email) {
                        try {
                            await setDoc(doc(db, 'users', user.uid), { email: user.email }, { merge: true });
                            profile.email = user.email;
                        } catch (err) {
                            console.warn('Could not sync admin email to user document in checkAuth', err);
                        }
                    }

                    currentUserRole = profile.role;
                    currentUserProfile = profile;
                } else {
                    if (isAuthenticating) {
                        return; // Allow intentional login/registration flow to manage this
                    }
                    await signOut(auth);
                    currentUser = null;
                    currentUserRole = null;
                    currentUserProfile = null;
                    callback(null, null, null);
                    return;
                }
            } catch (err) {
                console.error('[checkAuth] Error verifying user profile:', err);
                if (!isAuthenticating) {
                    await signOut(auth);
                    currentUser = null;
                    currentUserRole = null;
                    currentUserProfile = null;
                    callback(null, null, null);
                    return;
                }
            }
        } else {
            currentUser = null;
            currentUserRole = null;
            currentUserProfile = null;
        }
        callback(currentUser, currentUserRole, currentUserProfile);
    });
};

const getErrorMessage = (code) => {
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/user-not-found':
        case 'auth/wrong-password': return 'Invalid email or password.';
        case 'auth/email-already-in-use': return 'This email address is already associated with another account.';
        case 'auth/invalid-email': return 'Please enter a valid email address.';
        case 'auth/requires-recent-login': return 'Please re-authenticate before changing sensitive account information.';
        case 'auth/network-request-failed': return 'Network error. Please check your internet connection and try again.';
        case 'auth/permission-denied': return 'You do not have permission to perform this action.';
        case 'auth/too-many-requests': return 'Too many failed login attempts. Please try again later.';
        case 'auth/unauthorized': return 'Account not authorized. Contact administrator.';
        default: return 'An error occurred during authentication.';
    }
};

export const changeAdminEmail = async (currentPassword, newEmail) => {
    if (!currentUser || !isPrivilegedRole(currentUserRole)) {
        throw new Error('Unauthorized');
    }
    
    try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, credential);
        
        const actionCodeSettings = {
            url: window.location.origin + '/login.html',
            handleCodeInApp: false
        };
        
        await verifyBeforeUpdateEmail(currentUser, newEmail, actionCodeSettings);
        
        return true;
    } catch (error) {
        throw new Error(getErrorMessage(error.code) || error.message);
    }
};

export const changeUserPassword = async (currentPassword, newPassword) => {
    if (!currentUser || !ALLOWED_AUTH_ROLES.includes(currentUserRole)) {
        throw new Error('Unauthorized');
    }
    
    try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, credential);
        
        await updatePassword(currentUser, newPassword);
        
        return true;
    } catch (error) {
        throw new Error(getErrorMessage(error.code) || error.message);
    }
};

// Aliased for backward compatibility
export const changeAdminPassword = changeUserPassword;

export const registerStudent = async (email, password) => {
    isAuthenticating = true;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(userCredential.user);
        await signOut(auth);
        return true;
    } catch (error) {
        throw new Error(getErrorMessage(error.code) || error.message);
    } finally {
        isAuthenticating = false;
    }
};

export const sendPasswordReset = async (email) => {
    try {
        await sendPasswordResetEmail(auth, email);
        return true;
    } catch (error) {
        throw new Error(getErrorMessage(error.code) || error.message);
    }
};
