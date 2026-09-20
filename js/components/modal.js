// components/modal.js

export const showModal = (options) => {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const { title, content, onSave, saveText = 'Save', cancelText = 'Cancel' } = options;

    const modalId = `modal-${Date.now()}`;

    const modalHTML = `
        <div class="modal-overlay" id="${modalId}">
            <div class="modal">
                <div class="modal-header">
                    <h3>${title}</h3>
                    <button class="btn-icon close-btn"><i class="fas fa-times"></i></button>
                </div>
                <div class="modal-body">
                    ${content}
                </div>
                <div class="modal-footer">
                    <button class="btn btn-outline cancel-btn">${cancelText}</button>
                    ${onSave ? `<button class="btn btn-primary save-btn">${saveText}</button>` : ''}
                </div>
            </div>
        </div>
    `;

    container.innerHTML = modalHTML;
    container.style.display = 'block';

    const overlay = document.getElementById(modalId);
    
    const closeModal = () => {
        container.style.display = 'none';
        container.innerHTML = '';
    };

    overlay.querySelector('.close-btn').addEventListener('click', closeModal);
    overlay.querySelector('.cancel-btn').addEventListener('click', closeModal);
    
    if (onSave) {
        overlay.querySelector('.save-btn').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
            btn.disabled = true;
            
            try {
                const success = await onSave();
                if (success !== false) closeModal();
            } catch (err) {
                console.error(err);
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        });
    }

    return closeModal;
};
