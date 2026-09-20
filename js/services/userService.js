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
}

export const userService = new UserService();
