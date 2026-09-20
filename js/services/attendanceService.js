import BaseService from './baseService.js';
import { db } from '../firebase.js';
import { collection, query, where, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class AttendanceService extends BaseService {
    constructor() {
        super('attendance');
    }

    async getByDateAndBatch(date, batchId, subjectId) {
        // Query by batch only to avoid requiring a composite Firestore index.
        // The class is small enough that filtering the selected date/subject client-side
        // is preferable for this V1 frontend-only architecture.
        const q = query(
            collection(db, this.collectionName),
            where('batchId', '==', batchId)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .filter(record => record.date === date && record.subjectId === subjectId);
    }

    async getByStudent(studentId) {
        const q = query(
            collection(db, this.collectionName),
            where('studentId', '==', studentId)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}

export const attendanceService = new AttendanceService();
