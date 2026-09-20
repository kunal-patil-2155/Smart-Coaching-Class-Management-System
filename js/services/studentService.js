import BaseService from './baseService.js';
import { db } from '../firebase.js';
import { collection, query, where, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class StudentService extends BaseService {
    constructor() {
        super('students');
    }

    async getByBatch(batchId) {
        const q = query(collection(db, this.collectionName), where('batchId', '==', batchId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}

export const studentService = new StudentService();
