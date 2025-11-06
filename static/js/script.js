// Variables globales
let currentTodos = [];

// Inicialización
document.addEventListener('DOMContentLoaded', function() {
    loadTodos();
    loadStats();
    
    // Event Listeners
    document.getElementById('todoForm').addEventListener('submit', createTodo);
    document.getElementById('filterCompleted').addEventListener('change', loadTodos);
    document.getElementById('filterCategory').addEventListener('change', loadTodos);
    document.getElementById('filterPriority').addEventListener('change', loadTodos);
    
    // Cargar cada 30 segundos para actualizaciones en tiempo real
    setInterval(loadTodos, 30000);
});

// Cargar todas las tareas
async function loadTodos() {
    showLoading();
    
    try {
        const completed = document.getElementById('filterCompleted').value;
        const category = document.getElementById('filterCategory').value;
        const priority = document.getElementById('filterPriority').value;
        
        let url = '/api/todos';
        const params = new URLSearchParams();
        
        if (completed !== 'all') params.append('completed', completed);
        if (category !== 'all') params.append('category', category);
        if (priority !== 'all') params.append('priority', priority);
        
        if (params.toString()) url += '?' + params.toString();
        
        const response = await fetch(url);
        currentTodos = await response.json();
        
        displayTodos(currentTodos);
        updateCounters();
        loadStats();
        
    } catch (error) {
        console.error('Error cargando tareas:', error);
        showError('Error al cargar las tareas');
    }
}

// Mostrar tareas en el DOM
function displayTodos(todos) {
    const container = document.getElementById('todosContainer');
    const emptyState = document.getElementById('emptyState');
    const loading = document.getElementById('loading');
    
    loading.classList.add('d-none');
    
    if (todos.length === 0) {
        container.classList.add('d-none');
        emptyState.classList.remove('d-none');
        return;
    }
    
    emptyState.classList.add('d-none');
    container.classList.remove('d-none');
    
    container.innerHTML = todos.map(todo => `
        <div class="todo-item card mb-3 ${todo.completed ? 'completed' : ''} ${todo.priority}-priority" data-id="${todo.id}">
            <div class="card-body">
                <div class="row align-items-center">
                    <div class="col-md-1 text-center">
                        <input 
                            type="checkbox" 
                            ${todo.completed ? 'checked' : ''}
                            onchange="toggleTodo(${todo.id})"
                            class="form-check-input todo-checkbox"
                            style="transform: scale(1.3);"
                        >
                    </div>
                    <div class="col-md-6">
                        <h6 class="card-title mb-1 ${todo.completed ? 'text-decoration-line-through text-muted' : ''}">
                            ${escapeHtml(todo.task)}
                        </h6>
                        ${todo.description ? `
                            <p class="card-text text-muted small mb-1">
                                ${escapeHtml(todo.description)}
                            </p>
                        ` : ''}
                        <div class="d-flex gap-2 mt-2">
                            <span class="badge priority-badge bg-${getPriorityColor(todo.priority)}">
                                <i class="fas ${getPriorityIcon(todo.priority)} me-1"></i>
                                ${getPriorityText(todo.priority)}
                            </span>
                            <span class="badge category-badge bg-secondary">
                                <i class="fas ${getCategoryIcon(todo.category)} me-1"></i>
                                ${getCategoryText(todo.category)}
                            </span>
                            ${todo.due_date ? `
                                <span class="badge category-badge ${isOverdue(todo.due_date) ? 'bg-danger' : 'bg-info'}">
                                    <i class="fas fa-calendar me-1"></i>
                                    ${formatDate(todo.due_date)}
                                </span>
                            ` : ''}
                        </div>
                    </div>
                    <div class="col-md-3 text-muted small">
                        <i class="fas fa-clock me-1"></i>
                        Creado: ${formatDateTime(todo.created_at)}
                    </div>
                    <div class="col-md-2 text-end">
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-warning btn-action" onclick="openEditModal(${todo.id})" 
                                title="Editar" ${todo.completed ? 'disabled' : ''}>
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn btn-outline-danger btn-action" onclick="deleteTodo(${todo.id})" 
                                title="Eliminar">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `).join('');
}

// Crear nueva tarea
async function createTodo(e) {
    e.preventDefault();
    
    const formData = {
        task: document.getElementById('taskInput').value,
        description: document.getElementById('descriptionInput').value,
        due_date: document.getElementById('dueDateInput').value || null,
        priority: document.getElementById('priorityInput').value,
        category: document.getElementById('categoryInput').value,
        completed: false
    };
    
    if (!formData.task.trim()) {
        showError('El título de la tarea es requerido');
        return;
    }
    
    try {
        const response = await fetch('/api/todos', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData)
        });
        
        if (response.ok) {
            document.getElementById('todoForm').reset();
            loadTodos();
            showSuccess('Tarea creada exitosamente!');
        } else {
            throw new Error('Error al crear tarea');
        }
    } catch (error) {
        console.error('Error:', error);
        showError('Error al crear la tarea');
    }
}

// Alternar estado completado
async function toggleTodo(todoId) {
    try {
        const response = await fetch(`/api/todos/${todoId}/toggle`, {
            method: 'PATCH'
        });
        
        if (response.ok) {
            loadTodos();
        } else {
            throw new Error('Error al actualizar tarea');
        }
    } catch (error) {
        console.error('Error:', error);
        showError('Error al actualizar la tarea');
    }
}

// Abrir modal de edición
function openEditModal(todoId) {
    const todo = currentTodos.find(t => t.id === todoId);
    if (!todo) return;
    
    document.getElementById('editId').value = todo.id;
    document.getElementById('editTask').value = todo.task;
    document.getElementById('editDescription').value = todo.description || '';
    document.getElementById('editDueDate').value = todo.due_date || '';
    document.getElementById('editPriority').value = todo.priority;
    document.getElementById('editCategory').value = todo.category;
    
    const modal = new bootstrap.Modal(document.getElementById('editModal'));
    modal.show();
}

// Actualizar tarea
async function updateTodo() {
    const todoId = document.getElementById('editId').value;
    const formData = {
        task: document.getElementById('editTask').value,
        description: document.getElementById('editDescription').value,
        due_date: document.getElementById('editDueDate').value || null,
        priority: document.getElementById('editPriority').value,
        category: document.getElementById('editCategory').value
    };
    
    if (!formData.task.trim()) {
        showError('El título de la tarea es requerido');
        return;
    }
    
    try {
        const response = await fetch(`/api/todos/${todoId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData)
        });
        
        if (response.ok) {
            const modal = bootstrap.Modal.getInstance(document.getElementById('editModal'));
            modal.hide();
            loadTodos();
            showSuccess('Tarea actualizada exitosamente!');
        } else {
            throw new Error('Error al actualizar tarea');
        }
    } catch (error) {
        console.error('Error:', error);
        showError('Error al actualizar la tarea');
    }
}

// Eliminar tarea
async function deleteTodo(todoId) {
    if (!confirm('¿Estás seguro de que quieres eliminar esta tarea?')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/todos/${todoId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            loadTodos();
            showSuccess('Tarea eliminada exitosamente!');
        } else {
            throw new Error('Error al eliminar tarea');
        }
    } catch (error) {
        console.error('Error:', error);
        showError('Error al eliminar la tarea');
    }
}

// Cargar estadísticas
async function loadStats() {
    try {
        const response = await fetch('/api/stats');
        const stats = await response.json();
        
        document.getElementById('stats-text').textContent = 
            `Completado: ${stats.completion_rate}%`;
            
        document.getElementById('totalCount').textContent = stats.total;
        document.getElementById('completedCount').textContent = stats.completed;
        
    } catch (error) {
        console.error('Error cargando estadísticas:', error);
    }
}

// Funciones auxiliares
function updateCounters() {
    const total = currentTodos.length;
    const completed = currentTodos.filter(todo => todo.completed).length;
    
    document.getElementById('totalCount').textContent = total;
    document.getElementById('completedCount').textContent = completed;
}

function getPriorityColor(priority) {
    const colors = { high: 'danger', medium: 'warning', low: 'success' };
    return colors[priority] || 'secondary';
}

function getPriorityIcon(priority) {
    const icons = { high: 'fa-exclamation-circle', medium: 'fa-minus-circle', low: 'fa-info-circle' };
    return icons[priority] || 'fa-circle';
}

function getPriorityText(priority) {
    const texts = { high: 'Alta', medium: 'Media', low: 'Baja' };
    return texts[priority] || priority;
}

function getCategoryIcon(category) {
    const icons = {
        personal: 'fa-user',
        work: 'fa-briefcase',
        health: 'fa-heartbeat',
        shopping: 'fa-shopping-cart',
        other: 'fa-star'
    };
    return icons[category] || 'fa-circle';
}

function getCategoryText(category) {
    const texts = {
        personal: 'Personal',
        work: 'Trabajo',
        health: 'Salud',
        shopping: 'Compras',
        other: 'Otros'
    };
    return texts[category] || category;
}

function isOverdue(dueDate) {
    return new Date(dueDate) < new Date();
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('es-ES');
}

function formatDateTime(dateString) {
    return new Date(dateString).toLocaleString('es-ES');
}

function escapeHtml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// UI Helpers
function showLoading() {
    document.getElementById('loading').classList.remove('d-none');
    document.getElementById('todosContainer').classList.add('d-none');
    document.getElementById('emptyState').classList.add('d-none');
}

function showSuccess(message) {
    showNotification(message, 'success');
}

function showError(message) {
    showNotification(message, 'danger');
}

function showNotification(message, type) {
    // Crear notificación toast
    const toast = document.createElement('div');
    toast.className = `toast align-items-center text-bg-${type} border-0`;
    toast.innerHTML = `
        <div class="d-flex">
            <div class="toast-body">
                <i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-triangle'} me-2"></i>
                ${message}
            </div>
            <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
        </div>
    `;
    
    const container = document.createElement('div');
    container.className = 'toast-container position-fixed top-0 end-0 p-3';
    container.style.zIndex = '9999';
    container.appendChild(toast);
    
    document.body.appendChild(container);
    
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
    
    toast.addEventListener('hidden.bs.toast', () => {
        container.remove();
    });
}