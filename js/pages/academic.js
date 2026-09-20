import { courseService, yearService, semesterService, subjectService } from '../services/academicService.js';
import { showModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const Academic = {
    async render() {
        return `

            <div class="dashboard-header" style="margin-bottom: var(--space-6);">
                <h2 style="font-size: 28px; margin-bottom: var(--space-2);">Academic Setup</h2>
                <p style="color: var(--text-secondary);">Configure courses, years, semesters, and subjects.</p>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Academic Configuration</h3>
                </div>
                <p class="text-secondary" style="margin-bottom: 20px;">Manage courses, years, semesters, and subjects dynamically.</p>
                
                <div class="form-row" style="margin-bottom: 20px;">
                    <!-- Courses -->
                    <div class="card" style="flex: 1;">
                        <div class="card-header">
                            <h4>Courses</h4>
                            <button class="btn-icon" id="btn-add-course"><i class="fas fa-plus"></i></button>
                        </div>
                        <ul id="course-list" style="list-style: none; padding: 0;"></ul>
                    </div>
                    <!-- Years -->
                    <div class="card" style="flex: 1;">
                        <div class="card-header">
                            <h4>Years</h4>
                            <button class="btn-icon" id="btn-add-year"><i class="fas fa-plus"></i></button>
                        </div>
                        <ul id="year-list" style="list-style: none; padding: 0;"></ul>
                    </div>
                </div>

                <div class="form-row">
                    <!-- Semesters -->
                    <div class="card" style="flex: 1;">
                        <div class="card-header">
                            <h4>Semesters</h4>
                            <button class="btn-icon" id="btn-add-semester"><i class="fas fa-plus"></i></button>
                        </div>
                        <ul id="sem-list" style="list-style: none; padding: 0;"></ul>
                    </div>
                    <!-- Subjects -->
                    <div class="card" style="flex: 1;">
                        <div class="card-header">
                            <h4>Subjects</h4>
                            <button class="btn-icon" id="btn-add-subject"><i class="fas fa-plus"></i></button>
                        </div>
                        <ul id="subject-list" style="list-style: none; padding: 0;"></ul>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        const renderList = (elId, data, delClass, service) => {
            const list = document.getElementById(elId);
            if (data.length === 0) {
                list.innerHTML = `<li><small class="text-secondary">No items found</small></li>`;
                return;
            }
            list.innerHTML = data.map(item => `
                <li style="padding: 10px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between;">
                    ${item.name}
                    <button class="btn-icon text-danger ${delClass}" data-id="${item.id}"><i class="fas fa-trash" style="font-size: 12px;"></i></button>
                </li>
            `).join('');

            document.querySelectorAll(`.${delClass}`).forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    if (confirm('Delete this item?')) {
                        await service.delete(e.currentTarget.getAttribute('data-id'));
                        loadData();
                    }
                });
            });
        };

        const loadData = async () => {
            try {
                const [courses, years, semesters, subjects] = await Promise.all([
                    courseService.getAll(), yearService.getAll(),
                    semesterService.getAll(), subjectService.getAll()
                ]);

                renderList('course-list', courses, 'btn-del-course', courseService);
                renderList('year-list', years, 'btn-del-year', yearService);
                renderList('sem-list', semesters, 'btn-del-sem', semesterService);
                renderList('subject-list', subjects, 'btn-del-sub', subjectService);
            } catch (err) {
                console.error(err);
            }
        };

        const bindAddButton = (btnId, title, service) => {
            document.getElementById(btnId).addEventListener('click', () => {
                showModal({
                    title: `Add ${title}`,
                    content: `
                        <div class="form-group">
                            <label>Name</label>
                            <input type="text" id="add-name" class="form-control" required placeholder="e.g. BCA, 1st Year, Semester 1...">
                        </div>
                    `,
                    onSave: async () => {
                        const name = document.getElementById('add-name').value;
                        if (name) {
                            await service.create({ name });
                            showToast(`${title} added`, 'success');
                            loadData();
                            return true;
                        }
                        return false;
                    }
                });
            });
        };

        bindAddButton('btn-add-course', 'Course', courseService);
        bindAddButton('btn-add-year', 'Year', yearService);
        bindAddButton('btn-add-semester', 'Semester', semesterService);
        bindAddButton('btn-add-subject', 'Subject', subjectService);

        await loadData();
    }
};

export default Academic;
