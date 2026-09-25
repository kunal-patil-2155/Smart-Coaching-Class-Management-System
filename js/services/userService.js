import BaseService from './baseService.js';
import { db } from '../firebase.js';
import { doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class UserService extends BaseService {
    constructor() {
        super('users');
    }

    async getProfile(uid) {
        const docRef = doc(db, this.collectionName, uid);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? docSnap.data() : null;
    }

    async getByStudentDocId(studentDocId) {
        const { query, collection, where, getDocs } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        const q = query(collection(db, this.collectionName), where('studentDocId', '==', studentDocId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}

export const userService = new UserService();
