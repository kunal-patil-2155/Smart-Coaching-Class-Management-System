// auth.js
import { auth, db } from './firebase.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

export let currentUser = null;
export let currentUserRole = null;
export let currentUserProfile = null;

export const login = async (email, password) => {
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
            await signOut(auth);
            throw { code: 'auth/unauthorized', message: 'Account not authorized. Contact administrator.' };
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
                profile.studentDocId = snap.docs[0].id;
                profile.name = snap.docs[0].data().name;
                profile.batchId = snap.docs[0].data().batchId;
                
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

        console.log(`[AUTH STEP 7] Student authentication initialization complete`);
        currentUserRole = profile.role;
        currentUserProfile = profile;
        return user;
    } catch (error) {
        throw new Error(getErrorMessage(error.code));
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
                            profile.studentDocId = snap.docs[0].id;
                            profile.name = snap.docs[0].data().name;
                            profile.batchId = snap.docs[0].data().batchId;
                            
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
                    
                    currentUserRole = profile.role;
                    currentUserProfile = profile;
                } else {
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
        case 'auth/too-many-requests': return 'Too many failed login attempts. Please try again later.';
        case 'auth/unauthorized': return 'Account not authorized. Contact administrator.';
        default: return 'An error occurred during authentication.';
    }
};
