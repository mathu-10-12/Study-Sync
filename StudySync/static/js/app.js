/**
 * StudySync – Main Application JavaScript
 * Handles: Auth, Dashboard, Pomodoro, Tasks, Chat, Groups, Settings
 */

const API = window.location.origin + '/api';

// ─── Utility Functions ──────────────────────────────────────────────

function getUser() {
  const s = localStorage.getItem('user');
  return s ? JSON.parse(s) : null;
}

function setUser(user) {
  localStorage.setItem('user', JSON.stringify(user));
}

function requireAuth() {
  if (!getUser()) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = {
    success: 'fa-circle-check',
    error: 'fa-circle-xmark',
    info: 'fa-circle-info'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => toast.remove(), 3000);
}

async function api(endpoint, options = {}) {
  try {
    const res = await fetch(`${API}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  } catch (err) {
    console.error('API Error:', err);
    throw err;
  }
}

// ─── Init ───────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initDashboard();
  initPomodoro();
  initTasks();
  initChat();
  initGroups();
  initSettings();
  initLogout();
  updateUserUI();
});

// ─── Auth (Login & Register) ────────────────────────────────────────

function initAuth() {
  // Register form
  const regForm = document.getElementById('register-form');
  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      if (!name || !email || !password) {
        showToast('Please fill in all fields', 'error');
        return;
      }

      const btn = regForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Creating account...';

      try {
        const data = await api('/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password })
        });
        setUser(data.user);
        showToast('Account created! Setting up profile...');
        setTimeout(() => window.location.href = '/profile.html', 800);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = 'Continue to Profile Setup <i class="fa-solid fa-arrow-right"></i>';
      }
    });
  }

  // Login form
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      if (!email || !password) {
        showToast('Please fill in all fields', 'error');
        return;
      }

      const btn = loginForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Logging in...';

      try {
        const data = await api('/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        setUser(data.user);
        showToast('Welcome back, ' + data.user.name + '!');
        setTimeout(() => window.location.href = '/dashboard.html', 800);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Login to Dashboard';
      }
    });
  }

  // Profile Setup form
  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    // Chip selection
    const chips = profileForm.querySelectorAll('.chip');
    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        chips.forEach(c => c.classList.remove('selected'));
        chip.classList.add('selected');
      });
    });

    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const user = getUser();
      if (!user) return;

      const selectedChip = profileForm.querySelector('.chip.selected');
      const subject = selectedChip ? selectedChip.textContent.trim() : 'General';
      const level = document.getElementById('level')?.value || 'Beginner';
      const availability = document.getElementById('availability')?.value || 'Afternoons';
      const bio = document.getElementById('bio')?.value || '';

      try {
        await api(`/profile/${user.id}`, {
          method: 'PUT',
          body: JSON.stringify({ subject, level, availability, bio })
        });
        user.subject = subject;
        setUser(user);
        showToast('Profile setup complete!');
        setTimeout(() => window.location.href = '/dashboard.html', 800);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

// ─── Dashboard ──────────────────────────────────────────────────────

function initDashboard() {
  const greeting = document.getElementById('user-greeting');
  if (!greeting) return;

  const user = getUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  greeting.textContent = `Welcome back, ${user.name} 👋`;

  // Update avatar
  const dashAvatar = document.getElementById('dash-avatar');
  if (dashAvatar) {
    dashAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=8b5cf6&color=fff`;
  }

  // Load progress stats
  loadProgress(user.id);
  loadPartners(user.id);
}

async function loadProgress(userId) {
  try {
    const data = await api(`/progress/${userId}`);
    const el = (id, val) => {
      const e = document.getElementById(id);
      if (e) e.textContent = val;
    };

    el('dash-study-hours', `${data.study_hours}h`);
    el('dash-current-streak', `${data.streak} Days`);
    el('total-hours', `${data.study_hours}h`);
    el('longest-streak', `${data.streak} Days`);
    el('tasks-completed', data.tasks_completed);
  } catch (err) {
    console.log('No progress yet');
  }
}

async function loadPartners(userId) {
  const container = document.getElementById('suggested-partners-container');
  if (!container) return;

  try {
    const partners = await api(`/partners/${userId}`);
    if (partners.length > 0) {
      container.innerHTML = partners.map(p => `
        <div class="glass-card profile-card">
          <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=random&color=fff" class="avatar" />
          <h4>${p.name}</h4>
          <p>${p.subject || 'General'} • ${p.level || 'Beginner'}</p>
          <div class="chip-container" style="justify-content: center; margin-bottom: 1rem;">
            <span class="chip">StudySync Partner</span>
          </div>
          <button class="btn btn-outline" style="width: 100%; padding: 0.5rem;" onclick="connectPartner('${p.name}')">
            <i class="fa-solid fa-user-plus"></i> Connect
          </button>
        </div>
      `).join('');
    } else {
      container.innerHTML = `<p style="color: var(--text-secondary); text-align: center; grid-column: 1 / -1;">
        No partners found yet. Invite friends to StudySync!</p>`;
    }
  } catch (err) {
    container.innerHTML = `<p style="color: var(--text-secondary); text-align: center; grid-column: 1 / -1;">
      Could not load partners.</p>`;
  }
}

function connectPartner(name) {
  showToast(`Connection request sent to ${name}!`, 'success');
}

// ─── Pomodoro Timer ─────────────────────────────────────────────────

function initPomodoro() {
  const timerDisplay = document.getElementById('timer-display');
  if (!timerDisplay) return;

  const DURATIONS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
  let currentMode = 'focus';
  let timeLeft = DURATIONS.focus;
  let interval = null;
  let isRunning = false;
  let totalFocusSeconds = 0;

  const startBtn = document.getElementById('timer-start');
  const resetBtn = document.getElementById('timer-reset');
  const timerLabel = document.getElementById('timer-label');
  const typeBtns = document.querySelectorAll('.session-type-btns button');

  function updateDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    timerDisplay.textContent = `${m}:${s}`;
  }

  function setMode(mode) {
    currentMode = mode;
    timeLeft = DURATIONS[mode];
    isRunning = false;
    clearInterval(interval);
    updateDisplay();
    startBtn.innerHTML = '<i class="fa-solid fa-play"></i> Start';

    typeBtns.forEach(b => b.classList.remove('active'));
    document.querySelector(`[data-mode="${mode}"]`)?.classList.add('active');

    if (timerLabel) {
      const labels = { focus: 'Stay focused! Break coming soon.', short: 'Quick break – stretch!', long: 'Long break – relax.' };
      timerLabel.textContent = labels[mode];
    }
  }

  typeBtns.forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  startBtn?.addEventListener('click', () => {
    if (isRunning) {
      // Pause
      clearInterval(interval);
      isRunning = false;
      startBtn.innerHTML = '<i class="fa-solid fa-play"></i> Resume';
    } else {
      // Start
      isRunning = true;
      startBtn.innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
      interval = setInterval(() => {
        timeLeft--;
        if (currentMode === 'focus') totalFocusSeconds++;
        updateDisplay();

        if (timeLeft <= 0) {
          clearInterval(interval);
          isRunning = false;

          if (currentMode === 'focus' && totalFocusSeconds > 0) {
            logStudySession(totalFocusSeconds);
            totalFocusSeconds = 0;
          }

          // Auto-switch
          if (currentMode === 'focus') {
            showToast('Focus session complete! Time for a break.', 'success');
            setMode('short');
          } else {
            showToast('Break over! Ready for another focus session?', 'info');
            setMode('focus');
          }
        }
      }, 1000);
    }
  });

  resetBtn?.addEventListener('click', () => {
    if (currentMode === 'focus' && totalFocusSeconds > 60) {
      logStudySession(totalFocusSeconds);
    }
    totalFocusSeconds = 0;
    setMode(currentMode);
    showToast('Timer reset', 'info');
  });

  updateDisplay();
}

async function logStudySession(seconds) {
  const user = getUser();
  if (!user) return;

  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return;

  try {
    await api(`/progress/${user.id}/log`, {
      method: 'POST',
      body: JSON.stringify({ minutes })
    });
    showToast(`${minutes} min study session logged!`, 'success');
  } catch (err) {
    console.error('Failed to log session:', err);
  }
}

// ─── Tasks ──────────────────────────────────────────────────────────

function initTasks() {
  const taskList = document.getElementById('task-list');
  if (!taskList) return;

  const user = getUser();
  if (!user) return;

  loadTasks(user.id);

  // Add task form
  const addBtn = document.getElementById('add-task-btn');
  const addInput = document.getElementById('add-task-input');

  if (addBtn && addInput) {
    const submitTask = async () => {
      const title = addInput.value.trim();
      if (!title) return;

      try {
        await api('/tasks', {
          method: 'POST',
          body: JSON.stringify({ user_id: user.id, title })
        });
        addInput.value = '';
        loadTasks(user.id);
        showToast('Task added!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    addBtn.addEventListener('click', submitTask);
    addInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') submitTask();
    });
  }
}

async function loadTasks(userId) {
  const taskList = document.getElementById('task-list');
  if (!taskList) return;

  try {
    const tasks = await api(`/tasks/${userId}`);
    if (tasks.length === 0) {
      taskList.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 2rem;">No tasks yet. Add one above!</p>';
      return;
    }

    taskList.innerHTML = tasks.map(t => `
      <div class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
        <input type="checkbox" ${t.completed ? 'checked' : ''} onchange="toggleTask(${t.id})">
        <span>${t.title}</span>
        <button class="task-delete" onclick="deleteTask(${t.id})" title="Delete task">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    `).join('');
  } catch (err) {
    console.error('Failed to load tasks:', err);
  }
}

async function toggleTask(taskId) {
  try {
    await api(`/tasks/${taskId}/toggle`, { method: 'PUT' });
    const user = getUser();
    if (user) loadTasks(user.id);
  } catch (err) {
    showToast('Failed to update task', 'error');
  }
}

async function deleteTask(taskId) {
  try {
    await api(`/tasks/${taskId}`, { method: 'DELETE' });
    const user = getUser();
    if (user) loadTasks(user.id);
    showToast('Task deleted', 'info');
  } catch (err) {
    showToast('Failed to delete task', 'error');
  }
}

// Make globally accessible
window.toggleTask = toggleTask;
window.deleteTask = deleteTask;
window.connectPartner = connectPartner;

// ─── Chat ───────────────────────────────────────────────────────────

function initChat() {
  const chatMessages = document.getElementById('chat-messages');
  if (!chatMessages) return;

  const user = getUser();
  if (!user) return;

  const groupId = new URLSearchParams(window.location.search).get('group') || 1;
  let lastMessageId = 0;

  async function loadMessages() {
    try {
      const msgs = await api(`/chat/${groupId}`);
      chatMessages.innerHTML = msgs.map(m => {
        const isSelf = m.user_id === user.id;
        return `
          <div class="message ${isSelf ? 'self' : ''}">
            ${!isSelf ? `<img src="https://ui-avatars.com/api/?name=${encodeURIComponent(m.user_name || 'User')}&background=random&color=fff&size=32" class="avatar" />` : ''}
            <div>
              ${!isSelf ? `<div class="message-name">${m.user_name || 'User'}</div>` : ''}
              <div class="message-bubble">${escapeHtml(m.message)}</div>
            </div>
          </div>
        `;
      }).join('');

      chatMessages.scrollTop = chatMessages.scrollHeight;
      if (msgs.length > 0) lastMessageId = msgs[msgs.length - 1].id;
    } catch (err) {
      console.error('Failed to load chat:', err);
    }
  }

  loadMessages();
  // Poll for new messages every 3 seconds
  setInterval(loadMessages, 3000);

  const sendBtn = document.getElementById('chat-send');
  const chatInput = document.getElementById('chat-input');

  const sendMessage = async () => {
    const message = chatInput?.value.trim();
    if (!message) return;

    try {
      await api(`/chat/${groupId}`, {
        method: 'POST',
        body: JSON.stringify({
          user_id: user.id,
          user_name: user.name,
          message
        })
      });
      chatInput.value = '';
      loadMessages();
    } catch (err) {
      showToast('Failed to send message', 'error');
    }
  };

  sendBtn?.addEventListener('click', sendMessage);
  chatInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── Groups ─────────────────────────────────────────────────────────

function initGroups() {
  const container = document.getElementById('groups-container');
  if (!container) return;

  const user = getUser();
  if (!user) return;

  loadGroups(user);

  // Create group modal
  const createBtn = document.getElementById('create-group-btn');
  if (createBtn) {
    createBtn.addEventListener('click', () => showCreateGroupModal(user));
  }
}

async function loadGroups(user) {
  const container = document.getElementById('groups-container');
  if (!container) return;

  try {
    const groups = await api('/groups');
    const userGroups = await api(`/groups/user/${user.id}`);
    const userGroupIds = userGroups.map(g => g.id);

    let html = groups.map(g => {
      const isMember = userGroupIds.includes(g.id);
      return `
        <div class="glass-card group-card">
          <span class="group-icon">${g.icon || '📚'}</span>
          <h3>${g.name}</h3>
          <p>${g.description || 'No description'}</p>
          <div class="group-meta">
            <i class="fa-solid fa-users"></i> ${g.member_count || 0} Members
          </div>
          ${isMember
            ? `<button class="btn btn-outline" style="width: 100%;" onclick="window.location.href='/room.html?group=${g.id}'">
                <i class="fa-solid fa-right-to-bracket"></i> Enter Room
              </button>`
            : `<button class="btn btn-primary btn-sm" style="width: 100%;" onclick="joinGroup(${g.id})">
                <i class="fa-solid fa-user-plus"></i> Join Group
              </button>`
          }
        </div>
      `;
    }).join('');

    html += `
      <div class="glass-card group-placeholder" onclick="document.getElementById('create-group-btn')?.click()">
        <i class="fa-solid fa-plus-circle"></i>
        <p>Create New Group</p>
      </div>
    `;

    container.innerHTML = html;
  } catch (err) {
    container.innerHTML = '<p style="color: var(--text-secondary); text-align: center; grid-column: 1/-1;">Failed to load groups</p>';
  }
}

async function joinGroup(groupId) {
  const user = getUser();
  if (!user) return;

  try {
    await api(`/groups/${groupId}/join`, {
      method: 'POST',
      body: JSON.stringify({ user_id: user.id })
    });
    showToast('Joined the group!', 'success');
    loadGroups(user);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.joinGroup = joinGroup;

function showCreateGroupModal(user) {
  // Remove existing modal
  document.getElementById('create-group-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'create-group-modal';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal">
      <h3>Create New Study Group</h3>
      <div class="input-group">
        <label for="group-name">Group Name</label>
        <input type="text" id="group-name" placeholder="e.g. Algorithms 101" required>
      </div>
      <div class="input-group">
        <label for="group-desc">Description</label>
        <input type="text" id="group-desc" placeholder="What will you study?">
      </div>
      <div class="input-group">
        <label>Choose Icon</label>
        <div class="chip-container" id="icon-picker">
          <span class="chip selected" data-icon="📚">📚</span>
          <span class="chip" data-icon="💻">💻</span>
          <span class="chip" data-icon="📐">📐</span>
          <span class="chip" data-icon="📊">📊</span>
          <span class="chip" data-icon="🧬">🧬</span>
          <span class="chip" data-icon="🎨">🎨</span>
          <span class="chip" data-icon="🌍">🌍</span>
          <span class="chip" data-icon="⚡">⚡</span>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="modal-cancel">Cancel</button>
        <button class="btn btn-primary" id="modal-create">Create Group</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  setTimeout(() => overlay.classList.add('active'), 10);

  // Icon picker
  const iconChips = overlay.querySelectorAll('#icon-picker .chip');
  iconChips.forEach(c => {
    c.addEventListener('click', () => {
      iconChips.forEach(x => x.classList.remove('selected'));
      c.classList.add('selected');
    });
  });

  // Cancel
  overlay.querySelector('#modal-cancel').addEventListener('click', () => {
    overlay.classList.remove('active');
    setTimeout(() => overlay.remove(), 300);
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 300);
    }
  });

  // Create
  overlay.querySelector('#modal-create').addEventListener('click', async () => {
    const name = document.getElementById('group-name').value.trim();
    const description = document.getElementById('group-desc').value.trim();
    const selectedIcon = overlay.querySelector('#icon-picker .chip.selected');
    const icon = selectedIcon?.dataset.icon || '📚';

    if (!name) {
      showToast('Group name is required', 'error');
      return;
    }

    try {
      await api('/groups', {
        method: 'POST',
        body: JSON.stringify({ name, description, icon, user_id: user.id })
      });
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 300);
      showToast('Group created!', 'success');
      loadGroups(user);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// ─── Settings ───────────────────────────────────────────────────────

function initSettings() {
  const settingsForm = document.getElementById('settings-form');
  if (!settingsForm) return;

  const user = getUser();
  if (!user) return;

  // Populate fields
  const nameInput = document.getElementById('update-name');
  const emailInput = document.getElementById('update-email');
  if (nameInput) nameInput.value = user.name || '';
  if (emailInput) emailInput.value = user.email || '';

  // Update avatar in settings
  const settingsAvatar = document.getElementById('settings-avatar');
  if (settingsAvatar) {
    settingsAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=8b5cf6&color=fff`;
  }

  const saveBtn = document.getElementById('settings-save');
  if (saveBtn) {
    saveBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      const name = nameInput?.value.trim();
      if (!name) {
        showToast('Name cannot be empty', 'error');
        return;
      }

      try {
        await api(`/profile/${user.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name,
            subject: user.subject || 'General',
            level: user.level || 'Beginner'
          })
        });
        user.name = name;
        setUser(user);
        showToast('Settings saved!', 'success');
        updateUserUI();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

// ─── Logout ─────────────────────────────────────────────────────────

function initLogout() {
  document.querySelectorAll('#logout-btn, .logout-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      localStorage.removeItem('user');
      showToast('Logged out!', 'info');
      setTimeout(() => window.location.href = '/', 500);
    });
  });
}

// ─── Update User UI Across All Pages ────────────────────────────────

function updateUserUI() {
  const user = getUser();
  if (!user) return;

  // All avatar images with class dash-avatar or settings-avatar
  document.querySelectorAll('.dynamic-avatar').forEach(img => {
    img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=8b5cf6&color=fff`;
  });

  // Any element that shows user name
  document.querySelectorAll('.dynamic-username').forEach(el => {
    el.textContent = user.name;
  });
}

// ─── Weekly Chart (Progress Page) ───────────────────────────────────

async function loadWeeklyChart() {
  const chartContainer = document.getElementById('weekly-chart');
  if (!chartContainer) return;

  const user = getUser();
  if (!user) return;

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = new Date();
  const todayDay = today.getDay(); // 0=Sun

  try {
    const data = await api(`/progress/${user.id}/weekly`);

    // Generate last 7 days
    let maxMinutes = 0;
    const dayData = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const minutes = data[dateStr] || 0;
      if (minutes > maxMinutes) maxMinutes = minutes;
      dayData.push({
        label: days[d.getDay() === 0 ? 6 : d.getDay() - 1] || days[d.getDay()],
        minutes,
        isToday: i === 0
      });
    }

    if (maxMinutes === 0) maxMinutes = 60; // default height

    chartContainer.innerHTML = dayData.map(d => {
      const pct = Math.max((d.minutes / maxMinutes) * 100, 2);
      const hours = (d.minutes / 60).toFixed(1);
      return `
        <div class="bar ${d.isToday ? 'highlight' : ''}" style="height: ${pct}%;">
          <span class="bar-value">${hours}h</span>
          <div class="bar-label">${d.label}</div>
        </div>
      `;
    }).join('');
  } catch (err) {
    // Fallback static chart
    chartContainer.innerHTML = days.map((day, i) => {
      const pct = [40, 60, 90, 30, 70, 80, 10][i];
      const h = [2, 3, 4.5, 1.5, 3.5, 4, 0.5][i];
      return `
        <div class="bar ${i === 5 ? 'highlight' : ''}" style="height: ${pct}%;">
          <span class="bar-value">${h}h</span>
          <div class="bar-label">${day}</div>
        </div>
      `;
    }).join('');
  }
}

// Load weekly chart if on progress page
document.addEventListener('DOMContentLoaded', loadWeeklyChart);
