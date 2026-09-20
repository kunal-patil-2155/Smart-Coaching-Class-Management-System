import BaseService from './baseService.js';
import { db } from '../firebase.js';
import { collection, query, where, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class TimetableService extends BaseService {
    constructor() { super('timetable'); }
    async getByBatch(batchId) {
        const q = query(collection(db, this.collectionName), where('batchId', '==', batchId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const timetableService = new TimetableService();

class FeeService extends BaseService {
    constructor() { super('fees'); }
    async getByStudent(studentId) {
        const q = query(collection(db, this.collectionName), where('studentId', '==', studentId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const feeService = new FeeService();

class PaymentService extends BaseService {
    constructor() { super('payments'); }
    async getByStudent(studentId) {
        const q = query(collection(db, this.collectionName), where('studentId', '==', studentId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const paymentService = new PaymentService();

class TestService extends BaseService {
    constructor() { super('tests'); }
    async getByBatch(batchId) {
        const q = query(collection(db, this.collectionName), where('batchId', '==', batchId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const testService = new TestService();

class ResultService extends BaseService {
    constructor() { super('results'); }
    async getByTest(testId) {
        const q = query(collection(db, this.collectionName), where('testId', '==', testId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
    async getByStudent(studentId) {
        const q = query(collection(db, this.collectionName), where('studentId', '==', studentId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const resultService = new ResultService();

class MaterialService extends BaseService {
    constructor() { super('materials'); }
    async getByBatch(batchId) {
        const q = query(collection(db, this.collectionName), where('batchId', '==', batchId));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
}
export const materialService = new MaterialService();

class AnnouncementService extends BaseService {
    constructor() { super('announcements'); }
}
export const announcementService = new AnnouncementService();
