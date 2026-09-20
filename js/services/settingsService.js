import BaseService from './baseService.js';
import { db } from '../firebase.js';
import { doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

class SettingsService {
    async getInstituteSettings() {
        try {
            const d = await getDoc(doc(db, 'settings', 'institute'));
            if (d.exists()) return d.data();
            return { name: '', email: '', phone: '', address: '' };
        } catch(e) {
            console.error(e);
            return null;
        }
    }
    
    async saveInstituteSettings(data) {
        await setDoc(doc(db, 'settings', 'institute'), data, { merge: true });
    }
}
export const settingsService = new SettingsService();
