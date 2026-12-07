/**
 * Centralized capability-based permission model for Smart Class Hub.
 *
 * Strict Two-Role Architecture:
 *   1. Owner   -> Complete institute-management, teaching, and governance capabilities
 *   2. student -> Restricted self-service and institute-visible student capabilities only
 */

export const CANONICAL_ROLES = Object.freeze(['Owner', 'student']);

export const CAPABILITIES = Object.freeze({
    OWNER_GOVERNANCE: 'owner_governance',
    INSTITUTE_SETTINGS: 'institute_settings',
    MANAGE_STUDENTS: 'manage_students',
    MANAGE_ACADEMICS: 'manage_academics',
    MANAGE_BATCHES: 'manage_batches',
    MANAGE_ATTENDANCE: 'manage_attendance',
    MANAGE_FEES: 'manage_fees',
    MANAGE_TESTS: 'manage_tests',
    MANAGE_RESULTS: 'manage_results',
    MANAGE_MATERIALS: 'manage_materials',
    MANAGE_ANNOUNCEMENTS: 'manage_announcements',
    MANAGE_TIMETABLE: 'manage_timetable',
    VIEW_REPORTS: 'view_reports',
    ADMINISTER_CLAIMS: 'administer_claims',
    VIEW_OWN_PROFILE: 'view_own_profile',
    VIEW_OWN_ATTENDANCE: 'view_own_attendance',
    VIEW_OWN_FEES: 'view_own_fees',
    VIEW_PUBLISHED_RESULTS: 'view_published_results',
    VIEW_PUBLISHED_MATERIALS: 'view_published_materials',
    VIEW_ANNOUNCEMENTS_TIMETABLE: 'view_announcements_timetable',
});

const STUDENT_CAPS = [
    CAPABILITIES.VIEW_OWN_PROFILE,
    CAPABILITIES.VIEW_OWN_ATTENDANCE,
    CAPABILITIES.VIEW_OWN_FEES,
    CAPABILITIES.VIEW_PUBLISHED_RESULTS,
    CAPABILITIES.VIEW_PUBLISHED_MATERIALS,
    CAPABILITIES.VIEW_ANNOUNCEMENTS_TIMETABLE,
];

const OWNER_CAPS = [
    CAPABILITIES.OWNER_GOVERNANCE,
    CAPABILITIES.INSTITUTE_SETTINGS,
    CAPABILITIES.MANAGE_STUDENTS,
    CAPABILITIES.MANAGE_ACADEMICS,
    CAPABILITIES.MANAGE_BATCHES,
    CAPABILITIES.MANAGE_ATTENDANCE,
    CAPABILITIES.MANAGE_FEES,
    CAPABILITIES.MANAGE_TESTS,
    CAPABILITIES.MANAGE_RESULTS,
    CAPABILITIES.MANAGE_MATERIALS,
    CAPABILITIES.MANAGE_ANNOUNCEMENTS,
    CAPABILITIES.MANAGE_TIMETABLE,
    CAPABILITIES.VIEW_REPORTS,
    CAPABILITIES.ADMINISTER_CLAIMS,
];

export const ROLE_CAPABILITIES = Object.freeze({
    Owner: Object.freeze(new Set(OWNER_CAPS)),
    student: Object.freeze(new Set(STUDENT_CAPS)),
});

export function isOwnerRole(role) {
    return role === 'Owner';
}

export function hasCapability(role, capability) {
    if (!role || typeof role !== 'string' || !Object.prototype.hasOwnProperty.call(ROLE_CAPABILITIES, role)) {
        return false;
    }
    return ROLE_CAPABILITIES[role].has(capability);
}

export const SAFE_INSTITUTE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getTrustedInstituteId(profile = null) {
    const resolvedProfile = profile ?? (typeof window !== 'undefined' ? window.currentUserProfile : null);
    const instituteId = resolvedProfile?.instituteId;
    if (typeof instituteId !== 'string' || !SAFE_INSTITUTE_ID_REGEX.test(instituteId)) {
        throw new Error('Trusted user profile is missing or has an invalid instituteId.');
    }
    return instituteId;
}

export function prepareInstituteCreatePayload(data, profile = null) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid document payload.');
    }
    const trustedInstituteId = getTrustedInstituteId(profile);
    if ('instituteId' in data && data.instituteId !== undefined && data.instituteId !== trustedInstituteId) {
        throw new Error('Cross-institute document creation is denied.');
    }
    return { ...data, instituteId: trustedInstituteId };
}

export function prepareInstituteUpdatePayload(data, existingDoc = null, profile = null) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid document update payload.');
    }
    const trustedInstituteId = getTrustedInstituteId(profile);
    if (existingDoc && 'instituteId' in existingDoc && existingDoc.instituteId !== undefined && existingDoc.instituteId !== trustedInstituteId) {
        throw new Error('Cross-institute document update is denied.');
    }
    if ('instituteId' in data && data.instituteId !== undefined) {
        if (data.instituteId !== trustedInstituteId || (existingDoc?.instituteId && data.instituteId !== existingDoc.instituteId)) {
            throw new Error('Cannot change or override document instituteId.');
        }
    }
    return { ...data };
}

export function getSidebarNavGroups(role, studentDocId = '') {
    if (hasCapability(role, CAPABILITIES.MANAGE_STUDENTS) && hasCapability(role, CAPABILITIES.MANAGE_FEES)) {
        return [
            { title: 'Main', items: [{ hash: '#dashboard', icon: 'fa-home', text: 'Dashboard' }] },
            { title: 'Management', items: [{ hash: '#students', icon: 'fa-user-graduate', text: 'Students' }] },
            {
                title: 'Academic',
                items: [
                    { hash: '#academic', icon: 'fa-book', text: 'Academic Config' },
                    { hash: '#batches', icon: 'fa-users', text: 'Batches' },
                    { hash: '#timetable', icon: 'fa-calendar-alt', text: 'Timetable' },
                ],
            },
            {
                title: 'Operations',
                items: [
                    { hash: '#attendance', icon: 'fa-clipboard-check', text: 'Attendance' },
                    { hash: '#fees', icon: 'fa-rupee-sign', text: 'Fees' },
                    { hash: '#tests', icon: 'fa-file-alt', text: 'Tests' },
                    { hash: '#results', icon: 'fa-chart-bar', text: 'Results' },
                    { hash: '#materials', icon: 'fa-file-pdf', text: 'Study Materials' },
                    { hash: '#announcements', icon: 'fa-bullhorn', text: 'Announcements' },
                ],
            },
            { title: 'Analytics', items: [{ hash: '#reports', icon: 'fa-chart-pie', text: 'Reports' }] },
            { title: 'System', items: [{ hash: '#settings', icon: 'fa-cog', text: 'Settings' }] },
        ];
    }

    if (hasCapability(role, CAPABILITIES.VIEW_OWN_PROFILE)) {
        return [
            {
                title: 'Student Portal',
                items: [
                    { hash: '#dashboard', icon: 'fa-home', text: 'Dashboard' },
                    { hash: '#studentProfile/' + (studentDocId || ''), icon: 'fa-user', text: 'My Profile' },
                    { hash: '#attendance', icon: 'fa-clipboard-check', text: 'My Attendance' },
                    { hash: '#fees', icon: 'fa-rupee-sign', text: 'My Fees' },
                    { hash: '#timetable', icon: 'fa-calendar-alt', text: 'My Timetable' },
                    { hash: '#tests', icon: 'fa-file-alt', text: 'My Tests' },
                    { hash: '#results', icon: 'fa-chart-bar', text: 'My Results' },
                ],
            },
            {
                title: 'Resources',
                items: [
                    { hash: '#materials', icon: 'fa-file-pdf', text: 'Study Materials' },
                    { hash: '#announcements', icon: 'fa-bullhorn', text: 'Announcements' },
                ],
            },
            { title: 'System', items: [{ hash: '#settings', icon: 'fa-cog', text: 'Settings' }] },
        ];
    }

    return [];
}
