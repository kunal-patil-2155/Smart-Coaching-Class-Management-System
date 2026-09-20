// utils.js

export const toDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value?.toDate === 'function') return value.toDate();
    if (typeof value === 'number') return new Date(value);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDate = (dateValue) => {
    const date = toDate(dateValue);
    if (!date) return '-';
    return date.toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
};

export const formatCurrency = (amount) => {
    if (amount === undefined || amount === null) return '-';
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(amount);
};

export const createEl = (tag, className = '', textContent = '') => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (textContent) el.textContent = textContent;
    return el;
};

export const emptyState = (message, icon = 'fa-folder-open') => {
    return `
        <div class="empty-state">
            <i class="fas ${icon}"></i>
            <h3>No Data Found</h3>
            <p>${message}</p>
        </div>
    `;
};

export const generateId = () => {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};

export const timestampValue = (value) => {
    const date = toDate(value);
    return date ? date.getTime() : 0;
};
