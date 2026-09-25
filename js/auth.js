// auth.js
import { auth, db } from './firebase.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail, updatePassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

export let currentUser = null;
export let currentUserRole = null;
export let currentUserProfile = null;

let isAuthenticating = false;

export const login = async (email, password) => {
    isAuthenticating = true;
    try {
        console.log('[AUTH STEP 1] Firebase Auth starting');
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log(`[AUTH STEP 1] Firebase Auth successful. uid = ${user.uid}`);
        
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

            const studentData = snap.docs[0].data();
            if (studentData.status !== 'Active') {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Your student account is currently inactive. Please contact the class administrator.' };
            }

            try {
                await setDoc(doc(db, 'users', user.uid), {
                    role: 'student',
                    email: user.email.toLowerCase(),
                    studentId: studentData.studentId,
                    studentDocId: snap.docs[0].id
                });
                userDoc = await getDoc(doc(db, 'users', user.uid));
            } catch (e) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Could not claim student profile. The profile may already be linked to another account.' };
            }
        } else {
            if (userDoc.data().role === 'student' && !user.emailVerified) {
                await signOut(auth);
                throw { code: 'auth/unverified', message: 'Please verify your email address before logging in.' };
            }
        }

        const profile = userDoc.data();
        console.log(`[AUTH STEP 3] users profile loaded. role = ${profile.role}, studentId = ${profile.studentId}, studentDocId = ${profile.studentDocId}`);
        
        if (!['admin', 'student'].includes(profile.role)) {
            await signOut(auth);
            throw { code: 'auth/unauthorized', message: 'Account role is not configured. Contact administrator.' };
        }

        if (profile.role === 'student') {
            if (!profile.studentId) {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student account is not linked to a student record. Contact administrator.' };
            }
            
            console.log(`[AUTH STEP 4] Querying students by studentId == ${profile.studentId}`);
            let snap;
            try {
                const q = query(collection(db, 'students'), where('studentId', '==', profile.studentId));
                snap = await getDocs(q);
            } catch (e) {
                console.error(`[AUTH STEP 4] Error querying students collection:`, e.code, e.message);
                throw e;
            }
            
            console.log(`[AUTH STEP 5] students query result count = ${snap.empty ? 0 : snap.size}`);
            if (!snap.empty) {
                const studentData = snap.docs[0].data();
                
                if (studentData.status !== 'Active') {
                    await signOut(auth);
                    throw { code: 'auth/unauthorized', message: 'Your student account is currently inactive. Please contact the class administrator.' };
                }

                profile.studentDocId = snap.docs[0].id;
                profile.name = studentData.name;
                profile.batchId = studentData.batchId;
                
                if (userDoc.data().studentDocId !== profile.studentDocId) {
                    console.log(`[AUTH STEP 6] Backfilling users/${user.uid}.studentDocId with ${profile.studentDocId}`);
                    try {
                        await setDoc(doc(db, 'users', user.uid), { studentDocId: profile.studentDocId }, { merge: true });
                        console.log(`[AUTH STEP 6] Backfill successful`);
                    } catch (e) {
                        console.error(`[AUTH STEP 6] Error backfilling studentDocId to user document:`, e.code, e.message);
                        throw e; // We want to know if this fails
                    }
                } else {
                    console.log(`[AUTH STEP 6] Backfill skipped, studentDocId already matches`);
                }
            } else {
                await signOut(auth);
                throw { code: 'auth/unauthorized', message: 'Student record not found for linked student ID.' };
            }
        }

        if (profile.role === 'admin' && profile.email !== user.email) {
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
        if (error.code === 'auth/unauthorized' && error.message) {
            throw new Error(error.message);
        }
        throw new Error(getErrorMessage(error.code) || error.message);
    } finally {
        isAuthenticating = false;
    }
};

export const logout = async () => {
    await signOut(auth);
    window.location.href = 'login.html';
};

export const checkAuth = (callback) => {
    return onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            if (!currentUserRole) {
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                if (userDoc.exists() && ['admin', 'student'].includes(userDoc.data().role)) {
                    let profile = userDoc.data();
                    
                    if (profile.role === 'student') {
                        if (!profile.studentId) {
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }
                        
                        const q = query(collection(db, 'students'), where('studentId', '==', profile.studentId));
                        const snap = await getDocs(q);
                        if (!snap.empty) {
                            const studentData = snap.docs[0].data();
                            
                            if (studentData.status !== 'Active') {
                                await signOut(auth);
                                currentUser = null;
                                currentUserRole = null;
                                currentUserProfile = null;
                                callback(null, null, null);
                                return;
                            }

                            profile.studentDocId = snap.docs[0].id;
                            profile.name = studentData.name;
                            profile.batchId = studentData.batchId;
                            
                            if (userDoc.data().studentDocId !== profile.studentDocId) {
                                try {
                                    await setDoc(doc(db, 'users', user.uid), { studentDocId: profile.studentDocId }, { merge: true });
                                } catch (err) {
                                    console.warn('Could not backfill studentDocId to user document in checkAuth', err);
                                }
                            }
                        } else {
                            await signOut(auth);
                            currentUser = null;
                            currentUserRole = null;
                            currentUserProfile = null;
                            callback(null, null, null);
                            return;
                        }
                    }
                    
                    if (profile.role === 'admin' && profile.email !== user.email) {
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
                    // Never silently treat an account without a valid application profile as a student.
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
        callback(user, currentUserRole, currentUserProfile);
    });
};

const getErrorMessage = (code) => {
    switch (code) {
        case 'auth/invalid-credential': return 'Invalid email or password.';
        case 'auth/user-not-found': return 'No user found with this email.';
        case 'auth/wrong-password': return 'Incorrect password.';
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
    if (!currentUser || currentUserRole !== 'admin') {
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
    if (!currentUser || !['admin', 'student'].includes(currentUserRole)) {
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
