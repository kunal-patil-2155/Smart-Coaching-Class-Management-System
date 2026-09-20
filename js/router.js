// router.js
export class Router {
    constructor(routes, defaultRoute) {
        this.routes = routes;
        this.defaultRoute = defaultRoute;
        this.currentView = null;
        this.appContent = document.getElementById('app-content');
        this.pageTitle = document.getElementById('page-title');
        
        window.addEventListener('hashchange', () => this.handleRoute());
    }

    init() {
        if (!window.location.hash) {
            window.location.hash = this.defaultRoute;
        } else {
            this.handleRoute();
        }
    }

    async handleRoute() {
        const fullHash = window.location.hash.slice(1) || this.defaultRoute;
        const hash = fullHash.split('/')[0];
        const route = this.routes[hash];

        if (!route) {
            this.appContent.innerHTML = `<div class="empty-state"><h3>404</h3><p>Page not found</p></div>`;
            return;
        }

        // Check auth role (simple check)
        if (route.role && window.currentUserRole && !route.role.includes(window.currentUserRole)) {
            this.appContent.innerHTML = `<div class="empty-state"><h3>403</h3><p>Unauthorized access</p></div>`;
            return;
        }

        this.pageTitle.textContent = route.title;
        
        // Show loader
        this.appContent.innerHTML = `<div class="loader-container"><div class="spinner"></div></div>`;
        
        try {
            // Load module dynamically
            const module = await import(`./pages/${route.module}.js`);
            const view = await module.default.render();
            
            this.appContent.innerHTML = view;
            
            if (module.default.init) {
                await module.default.init();
            }

            // Update sidebar active state
            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
            const activeNav = document.querySelector(`.nav-item[href="#${hash}"]`);
            if (activeNav) activeNav.classList.add('active');

        } catch (error) {
            console.error(`Error loading route ${hash}:`, error);
            this.appContent.innerHTML = `<div class="empty-state"><h3>Error</h3><p>Failed to load page.</p></div>`;
        }
    }
}
