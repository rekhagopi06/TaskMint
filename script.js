/* Advanced Real-Time To-Do App
   - localStorage persistence
   - BroadcastChannel (real-time across tabs) with storage fallback
   - Add / edit / delete / complete / filter / search
   - Due date & priority
*/

// ---------- Helpers ----------
const $ = id => document.getElementById(id);
const qs = sel => document.querySelector(sel);
const qsa = sel => Array.from(document.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- DOM refs ----------
const taskForm = $('taskForm');
const taskInput = $('taskInput');
const addBtn = document.querySelector('.add-btn');
const prioritySelect = $('priority');
const dueDateInput = $('dueDate');
const taskList = $('taskList');
const formMsg = $('formMsg');
const filters = qsa('.filter');
const searchInput = $('search');
const clearAllBtn = $('clearAll');
const emptyMsg = $('emptyMsg');
const themeToggle = $('themeToggle');

// ---------- State ----------
let tasks = []; // {id, text, completed, dateAdded, dueDate, priority}
let activeFilter = 'all';
let bc = null; // BroadcastChannel

// ---------- Persistence ----------
const STORAGE_KEY = 'advanced_todo_tasks_v1';

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    tasks = raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to parse tasks', e);
    tasks = [];
  }
}

function saveTasks(emit = true) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  if (bc && emit) {
    bc.postMessage({ type: 'tasks-updated', payload: tasks });
  } else if (emit) {
    localStorage.setItem('_tasks_sync_', Date.now().toString());
  }
}

// ---------- Real-time sync setup ----------
function setupRealtime() {
  try {
    bc = new BroadcastChannel('advanced_todo_channel');
    bc.onmessage = (ev) => {
      if (ev.data && ev.data.type === 'tasks-updated') {
        tasks = ev.data.payload;
        renderTasks(false);
      }
    };
  } catch (e) {
    window.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY || ev.key === '_tasks_sync_') {
        loadTasks();
        renderTasks(false);
      }
    });
  }
}

// ---------- UI Rendering ----------
function formatDue(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return '';
  return d.toLocaleDateString();
}

function renderTasks(scrollToNew = true) {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = tasks.filter(task => {
    if (activeFilter === 'active' && task.completed) return false;
    if (activeFilter === 'completed' && !task.completed) return false;
    if (!q) return true;
    return task.text.toLowerCase().includes(q) || (task.priority || '').toLowerCase().includes(q);
  });

  taskList.innerHTML = '';
  emptyMsg.style.display = filtered.length === 0 ? 'block' : 'none';

  filtered.forEach((task) => {
    const li = document.createElement('li');
    li.className = `task-item ${task.priority ? 'priority-' + task.priority : ''} ${task.completed ? 'completed' : ''}`;
    li.setAttribute('data-id', task.id);

    const left = document.createElement('div');
    left.className = 'left';

    const cb = document.createElement('div');
    cb.className = 'checkbox' + (task.completed ? ' checked' : '');
    cb.setAttribute('role', 'button');
    cb.setAttribute('aria-pressed', task.completed ? 'true' : 'false');
    cb.title = task.completed ? 'Mark as incomplete' : 'Mark as complete';
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleComplete(task.id);
    });

    const meta = document.createElement('div');
    meta.className = 'meta';

    const text = document.createElement('p');
    text.className = 'task-text';
    text.textContent = task.text;

    const small = document.createElement('p');
    small.className = 'task-text small';
    const dateAdded = new Date(task.dateAdded).toLocaleString();
    small.textContent = `Added: ${dateAdded}${task.dueDate ? ` • Due: ${formatDue(task.dueDate)}` : ''} • ${task.priority || 'normal'}`;

    meta.appendChild(text);
    meta.appendChild(small);

    left.appendChild(cb);
    left.appendChild(meta);

    const controls = document.createElement('div');
    controls.className = 'controls';

    const editBtn = document.createElement('button');
    editBtn.className = 'icon';
    editBtn.title = 'Edit';
    editBtn.innerHTML = '✏';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditDialog(task.id);
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'delete';
    delBtn.title = 'Delete';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTask(task.id);
    });

    controls.appendChild(editBtn);
    controls.appendChild(delBtn);

    li.appendChild(left);
    li.appendChild(controls);

    taskList.appendChild(li);
  });

  if (scrollToNew && taskList.firstChild) {
    taskList.firstChild.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

// ---------- Actions ----------
function addTaskHandler(e) {
  e.preventDefault();
  const text = taskInput.value.trim();
  const priority = prioritySelect.value || 'normal';
  const dueDate = dueDateInput.value || null;

  if (!text) {
    formMsg.textContent = 'Please enter a task description.';
    return;
  }

  const task = {
    id: uid(),
    text,
    completed: false,
    dateAdded: new Date().toISOString(),
    dueDate,
    priority
  };

  tasks.unshift(task);
  saveTasks();
  renderTasks();
  taskInput.value = '';
  dueDateInput.value = '';
  prioritySelect.value = 'normal';
  formMsg.textContent = '';
}

function toggleComplete(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.completed = !t.completed;
  saveTasks();
  renderTasks();
}

function deleteTask(id) {
  tasks = tasks.filter(x => x.id !== id);
  saveTasks();
  renderTasks();
}

function openEditDialog(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;

  const newText = prompt('Edit task text:', t.text);
  if (newText === null) return;
  const trimmed = newText.trim();
  if (!trimmed) {
    alert('Task cannot be empty.');
    return;
  }

  t.text = trimmed;

  const newDue = prompt('Edit due date (YYYY-MM-DD) or leave blank to clear:', t.dueDate || '');
  if (newDue !== null) {
    t.dueDate = newDue.trim() || null;
  }

  const newPriority = prompt('Priority (high / normal / low):', t.priority || 'normal');
  if (newPriority !== null) {
    const p = newPriority.trim().toLowerCase();
    t.priority = ['high', 'normal', 'low'].includes(p) ? p : 'normal';
  }

  saveTasks();
  renderTasks();
}

function clearAllConfirm() {
  if (!confirm('Clear ALL tasks? This cannot be undone.')) return;
  tasks = [];
  saveTasks();
  renderTasks();
}

// ---------- Filters & Search ----------
function applyFilter(filterKey) {
  activeFilter = filterKey;
  filters.forEach(b => b.classList.toggle('active', b.dataset.filter === filterKey));
  renderTasks(false);
}

function onSearch() {
  renderTasks(false);
}

// ---------- Theme ----------
function toggleTheme() {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  themeToggle.textContent = isDark ? '☀' : '🌙';
  themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
  localStorage.setItem('_todo_theme_', isDark ? 'dark' : 'light');
}

function restoreTheme() {
  const t = localStorage.getItem('_todo_theme_');
  if (t === 'dark') {
    document.body.classList.add('dark');
    themeToggle.textContent = '☀';
    themeToggle.setAttribute('aria-pressed', 'true');
  }
}

// ---------- Init ----------
function init() {
  loadTasks();
  setupRealtime();
  restoreTheme();
  renderTasks();

  taskForm.addEventListener('submit', addTaskHandler);
  filters.forEach(f => f.addEventListener('click', () => applyFilter(f.dataset.filter)));
  searchInput.addEventListener('input', onSearch);
  clearAllBtn.addEventListener('click', clearAllConfirm);
  themeToggle.addEventListener('click', toggleTheme);

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      searchInput.value = '';
      renderTasks(false);
    }
  });

  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY) {
      loadTasks();
      renderTasks(false);
    }
  });
}

init();
