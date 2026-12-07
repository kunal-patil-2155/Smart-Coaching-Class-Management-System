// app.js
import { checkAuth, logout, currentUser, currentUserRole, currentUserProfile } from './auth.js';
import { Router } from './router.js';
import { settingsService } from './services/settingsService.js';
import { CANONICAL_ROLES, getSidebarNavGroups } from './permissions.js';

// Define Routes
const routes = {
    'dashboard': { title: 'Dashboard', module: 'dashboard' },
    'students': { title: 'Students', module: 'students', role: ['Owner'] },
    'academic': { title: 'Academic Config', module: 'academic', role: ['Owner'] },
    'batches': { title: 'Batches', module: 'batches', role: ['Owner'] },
    'timetable': { title: 'Timetable', module: 'timetable' },
    'attendance': { title: 'Attendance', module: 'attendance', role: ['Owner', 'student'] },
    'fees': { title: 'Fees & Payments', module: 'fees', role: ['Owner', 'student'] },
    'tests': { title: 'Tests', module: 'tests', role: ['Owner', 'student'] },
    'results': { title: 'Results', module: 'results' },
    'materials': { title: 'Study Materials', module: 'materials' },
    'announcements': { title: 'Announcements', module: 'announcements' },
    'reports': { title: 'Reports', module: 'reports', role: ['Owner'] },
    'settings': { title: 'Settings', module: 'settings' },
    'studentProfile': { title: 'Student Profile', module: 'studentProfile', role: ['Owner', 'student'] }
};

document.addEventListener('DOMContentLoaded', () => {
    // Auth Check
    checkAuth((user, role, profile) => {
        if (!user || !CANONICAL_ROLES.includes(role)) {
            window.location.href = 'login.html';
            return;
        }

        // Set globals for router access
        window.currentUser = user;
        window.currentUserRole = role;
        window.currentUserProfile = profile;

        initApp(user, role, profile);
    });

    // Logout
    document.getElementById('logout-btn').addEventListener('click', logout);

    // Theme Toggle
    document.getElementById('theme-toggle').addEventListener('click', () => {
        const html = document.documentElement;
        const currentTheme = html.getAttribute('data-theme');
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        html.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    });

    // Load saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        document.documentElement.setAttribute('data-theme', savedTheme);
    }

    // Mobile menu toggle
    const sidebar = document.getElementById('sidebar');
    document.getElementById('mobile-menu-toggle').addEventListener('click', () => {
        sidebar.classList.add('open');
    });
    document.getElementById('mobile-menu-close').addEventListener('click', () => {
        sidebar.classList.remove('open');
    });
});

async function initApp(user, role, profile) {
    // Update User Info UI
    document.getElementById('user-name').textContent = profile?.name || user.email.split('@')[0];
    document.getElementById('user-role').textContent = role;
    document.getElementById('user-avatar').textContent = (profile?.name || user.email)[0].toUpperCase();

    // Fetch Institute Branding
    try {
        const settings = await settingsService.getInstituteSettings();
        if (settings && settings.name) {
            document.title = `${document.title.split('-')[0]} - ${settings.name}`;
            const brandingEl = document.getElementById('branding-title');
            if (brandingEl) brandingEl.textContent = settings.name;
        }
    } catch (e) {
        console.warn('Could not load institute settings for branding', e);
    }

    // Render Sidebar Nav
    renderSidebarNav(role);

    // Init Router
    const router = new Router(routes, 'dashboard');
    router.init();
}

function renderSidebarNav(role) {
    const nav = document.getElementById('sidebar-nav');
    
    let html = '';
    
    const renderGroup = (title, items) => {
        let groupHtml = `<div style="padding: var(--space-4) var(--space-4) var(--space-2) var(--space-4); font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">${title}</div>`;
        items.forEach(item => {
            groupHtml += `
                <a href="${item.hash}" class="nav-item">
                    <i class="fas ${item.icon}"></i>
                    <span>${item.text}</span>
                </a>
            `;
        });
        return groupHtml;
    };

    const groups = getSidebarNavGroups(role, window.currentUserProfile?.studentDocId || '');
    groups.forEach((group) => {
        html += renderGroup(group.title, group.items);
    });

    nav.innerHTML = html;
}
