import { db } from '../firebase.js';
import { collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, query, where, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class BaseService {
    constructor(collectionName) {
        this.collectionName = collectionName;
    }

    async getAll() {
        const q = query(collection(db, this.collectionName));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    async getById(id) {
        const docRef = doc(db, this.collectionName, id);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } : null;
    }

    async create(data) {
        data.createdAt = serverTimestamp();
        const docRef = await addDoc(collection(db, this.collectionName), data);
        return { id: docRef.id, ...data };
    }

    async update(id, data) {
        data.updatedAt = serverTimestamp();
        const docRef = doc(db, this.collectionName, id);
        await updateDoc(docRef, data);
        return { id, ...data };
    }

    async delete(id) {
        const docRef = doc(db, this.collectionName, id);
        await deleteDoc(docRef);
        return id;
    }
}

export default BaseService;
