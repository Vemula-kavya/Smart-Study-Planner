// Smart Study Planner (frontend-only) with localStorage, timeline, and reminders

const addBtn = document.getElementById('addBtn');
const taskListEl = document.getElementById('task-list');
const timelineListEl = document.getElementById('timeline-list');
const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const notifyBtn = document.getElementById('notify-perm');
const clearAllBtn = document.getElementById('clearAll');

let tasks = JSON.parse(localStorage.getItem('ss_tasks') || '[]');

// Track timeouts for scheduled notifications so we can clear them when needed
let reminderTimeouts = [];

// Utilities
function save() {
  localStorage.setItem('ss_tasks', JSON.stringify(tasks));
}
function parseDate(d) { return d ? new Date(d) : null; }
function daysBetween(d) {
  const now = new Date();
  const diff = (d - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / (1000*60*60*24);
  return Math.ceil(diff);
}

// Notifications
notifyBtn.addEventListener('click', async () => {
  if (!("Notification" in window)) {
    alert('Notifications not supported by this browser.');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') notifyBtn.textContent = 'Notifications Enabled';
});

function showNotification(title, body) {
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '' });
  } else {
    // fallback: alert
    console.log('Notification:', title, body);
  }
}

// Schedule reminders for tasks with future reminderTime and not yet notified
function scheduleReminders() {
  // clear existing timers
  reminderTimeouts.forEach(t => clearTimeout(t));
  reminderTimeouts = [];

  tasks.forEach((t, idx) => {
    if (!t.reminderTime || t.notified) return;
    const now = new Date();
    const rt = new Date(t.reminderTime);
    const ms = rt - now;
    if (ms <= 0) {
      // missed or due now -> show immediately and mark notified
      showNotification(`Reminder: ${t.subject}`, `${t.task} — Deadline: ${t.deadline || 'N/A'}`);
      tasks[idx].notified = true;
      save();
      render();
    } else {
      // schedule (but note: setTimeout won't survive page close)
      // to avoid huge timeouts, if ms > 7 days, skip scheduling (will check on reload)
      const maxMs = 1000*60*60*24*7;
      if (ms <= maxMs) {
        const to = setTimeout(() => {
          showNotification(`Reminder: ${t.subject}`, `${t.task} — Deadline: ${t.deadline || 'N/A'}`);
          tasks[idx].notified = true;
          save();
          render();
        }, ms);
        reminderTimeouts.push(to);
      }
    }
  });
}

// CRUD & render
function addTask() {
  const subject = document.getElementById('subject').value.trim();
  const task = document.getElementById('task').value.trim();
  const deadline = document.getElementById('deadline').value || null;
  const reminder = document.getElementById('reminder').value || null;

  if (!subject || !task) { alert('Subject and task required'); return; }

  tasks.push({
    id: Date.now() + Math.random().toString(16).slice(2),
    subject, task, deadline, reminderTime: reminder, completed:false, createdAt: new Date().toISOString(), notified: false
  });

  // clear inputs
  document.getElementById('subject').value = '';
  document.getElementById('task').value = '';
  document.getElementById('deadline').value = '';
  document.getElementById('reminder').value = '';

  save();
  scheduleReminders();
  render();
}

function toggleComplete(id) {
  const idx = tasks.findIndex(t => t.id === id);
  if (idx >= 0) {
    tasks[idx].completed = !tasks[idx].completed;
    save();
    render();
  }
}

function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  tasks = tasks.filter(t => t.id !== id);
  save();
  scheduleReminders();
  render();
}

function clearAll() {
  if (!confirm('Clear all tasks?')) return;
  tasks = [];
  save();
  scheduleReminders();
  render();
}

function render() {
  // All tasks list (sorted by deadline asc, then created)
  const sorted = [...tasks].sort((a,b) => {
    if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  taskListEl.innerHTML = '';
  sorted.forEach(t => {
    const li = document.createElement('li');
    li.className = `task-item ${t.completed ? 'completed' : ''}`;

    const left = document.createElement('div');
    left.className = 'task-left';
    left.innerHTML = `<div class="task-meta"><strong>${t.subject}</strong> — ${t.task}</div>`;

    const meta = document.createElement('div');
    const dl = t.deadline ? `<div class="task-deadline">📅 ${t.deadline}</div>` : '';
    const rem = t.reminderTime ? `<div class="task-deadline">⏰ ${new Date(t.reminderTime).toLocaleString()}</div>` : '';
    meta.innerHTML = dl + rem;

    const right = document.createElement('div');

    const completeBtn = document.createElement('button');
    completeBtn.className = 'small-btn complete-btn';
    completeBtn.title = 'Mark complete';
    completeBtn.innerText = t.completed ? 'Undo' : 'Done';
    completeBtn.onclick = () => toggleComplete(t.id);

    const delBtn = document.createElement('button');
    delBtn.className = 'small-btn delete-btn';
    delBtn.title = 'Delete';
    delBtn.innerText = 'Delete';
    delBtn.onclick = () => deleteTask(t.id);

    right.appendChild(completeBtn);
    right.appendChild(delBtn);

    li.appendChild(left);
    left.appendChild(meta);
    li.appendChild(right);

    taskListEl.appendChild(li);
  });

  // Timeline: upcoming deadlines (next 10 soonest)
  const timeline = [...tasks].filter(t => t.deadline).sort((a,b) => new Date(a.deadline) - new Date(b.deadline)).slice(0,10);
  timelineListEl.innerHTML = '';
  timeline.forEach(t => {
    const dd = new Date(t.deadline);
    const dl = daysBetween(dd);
    const li = document.createElement('li');
    li.className = 'timeline-item';
    li.innerHTML = `<div><strong>${t.subject}</strong> — ${t.task}</div>
                    <div style="text-align:right">
                      <div class="task-deadline">${dd.toLocaleDateString()}</div>
                      <div class="days-left">${dl>0?dl+' days left': dl===0 ? 'Due today' : Math.abs(dl)+' days ago'}</div>
                    </div>`;
    timelineListEl.appendChild(li);
  });

  // Progress
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const percent = total ? Math.round((completed/total)*100) : 0;
  progressFill.style.width = percent + '%';
  progressText.textContent = `${completed} / ${total} completed (${percent}%)`;
}

// initial bindings
addBtn.addEventListener('click', addTask);
clearAllBtn.addEventListener('click', clearAll);
document.addEventListener('DOMContentLoaded', () => {
  render();
  scheduleReminders();
  // if permission already granted
  if (Notification && Notification.permission === 'granted') notifyBtn.textContent = 'Notifications Enabled';
});
