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

    async deleteStudentAndIdentity(studentDocId) {
        // WriteBatch is required for safe deletion
        const { writeBatch, doc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        const batch = writeBatch(db);
        
        batch.delete(doc(db, 'students', studentDocId));
        
        const q = query(collection(db, 'users'), where('studentDocId', '==', studentDocId));
        const snapshot = await getDocs(q);
        
        snapshot.forEach(userDoc => {
            if (userDoc.data().studentDocId === studentDocId) {
                batch.delete(userDoc.ref);
            }
        });
        
        await batch.commit();
        return true;
    }
}

export const studentService = new StudentService();
