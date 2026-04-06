const API_URL = window.location.origin + '/api';

document.addEventListener('DOMContentLoaded', () => {
  // --- Register Form ---
  const registerForm = document.querySelector('form[action="profile.html"]');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const name = document.getElementById('name').value;
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      
      try {
        const response = await fetch(`${API_URL}/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ name, email, password })
        });
        
        const data = await response.json();
        if (response.ok) {
          // Save user data to localStorage
          localStorage.setItem('user', JSON.stringify(data.user));
          alert('Registration successful! Proceeding to setup.');
          window.location.href = 'profile.html';
        } else {
          alert('Registration failed: ' + data.error);
        }
      } catch (error) {
        console.error('Error:', error);
        alert('An error occurred during registration.');
      }
    });
  }

  // --- Login Form ---
  const loginForm = document.querySelector('form[action="dashboard.html"]');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      
      try {
        const response = await fetch(`${API_URL}/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        if (response.ok) {
          // Save session
          localStorage.setItem('user', JSON.stringify(data.user));
          alert('Login successful!');
          window.location.href = 'dashboard.html';
        } else {
          alert('Login failed: ' + data.error);
        }
      } catch (error) {
        console.error('Error:', error);
        alert('An error occurred during login.');
      }
    });
  }
  
  // --- Chip Selection Logic ---
  const chips = document.querySelectorAll('.chip-container .chip');
  if (chips) {
    chips.forEach(chip => {
      chip.addEventListener('click', (e) => {
        // Toggle 'selected' on clicking chip, remove from others
        chips.forEach(c => c.classList.remove('selected'));
        e.target.classList.add('selected');
      });
    });
  }

  // --- Profile / Settings Form ---
  const profileForm = document.querySelector('form[action="dashboard.html"]'); // On profile.html
  const settingsForm = document.getElementById('settings-form');
  
  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    const userStr = localStorage.getItem('user');
    if (!userStr) return;
    const user = JSON.parse(userStr);
    
    // Check if chips exist (Profile page)
    const selectedChip = document.querySelector('.chip-container .chip.selected');
    const subject = selectedChip ? selectedChip.textContent.trim() : 'General';
    
    const levelSelect = document.getElementById('level');
    const level = levelSelect ? levelSelect.value : 'Beginner';
    
    // Check if name input exists (Settings page)
    const nameInput = document.getElementById('update-name');
    const name = nameInput ? nameInput.value : user.name;

    await fetch(`${API_URL}/profile/${user.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, level, name })
    });
    
    // Update local storage
    user.name = name;
    user.subject = subject;
    localStorage.setItem('user', JSON.stringify(user));

    if (e.target === profileForm) {
      window.location.href = 'dashboard.html';
    } else {
      alert('Settings saved successfully!');
    }
  };

  if (profileForm) profileForm.addEventListener('submit', handleProfileUpdate);
  if (settingsForm) {
    // Override the button onclick we hardcoded
    const saveBtn = settingsForm.querySelector('.btn-primary');
    if (saveBtn) {
      saveBtn.removeAttribute('onclick');
      saveBtn.addEventListener('click', handleProfileUpdate);
    }
  }
  
  // --- Dashboard check ---
  const userGreeting = document.getElementById('user-greeting');
  if (userGreeting) {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      userGreeting.textContent = `Welcome back, ${user.name}`;
    } else {
      // Not logged in
      window.location.href = 'login.html';
    }
  }
  
  // Example logout mechanism if there's a logout button
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      localStorage.removeItem('user');
      window.location.href = 'login.html';
    });
  }

  // Fetch Dynamic Progress and Partners
  const userStr = localStorage.getItem('user');
  if (userStr) {
    const user = JSON.parse(userStr);
    
    // Fetch Progress
    fetch(`${API_URL}/progress/${user.id}`)
      .then(res => res.json())
      .then(data => {
        if (data && !data.error) {
          // Dashboard Elements
          const dashH = document.getElementById('dash-study-hours');
          const dashS = document.getElementById('dash-current-streak');
          if (dashH) dashH.textContent = `${data.study_hours}h`;
          if (dashS) dashS.textContent = `${data.streak} Days`;
          
          // Progress Tracker Elements
          const tHours = document.getElementById('total-hours');
          const lStreak = document.getElementById('longest-streak');
          const tasksC = document.getElementById('tasks-completed');
          if (tHours) tHours.textContent = `${data.study_hours}h`;
          if (lStreak) lStreak.textContent = `${data.streak} Days`;
          if (tasksC) tasksC.textContent = `${data.tasks_completed}`;
        }
      });
      
    // Fetch Partners
    const partnersContainer = document.getElementById('suggested-partners-container');
    if (partnersContainer) {
      fetch(`${API_URL}/partners/${user.id}`)
        .then(res => res.json())
        .then(partners => {
          if (partners && partners.length > 0) {
            partnersContainer.innerHTML = '';
            partners.forEach(p => {
              const sub = p.subject || 'General';
              const lvl = p.level || 'Beginner';
              
              partnersContainer.innerHTML += `
                <div class="glass-card profile-card">
                  <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=random&color=fff" class="avatar" />
                  <h4>${p.name}</h4>
                  <p>${sub} • ${lvl}</p>
                  <div class="chip-container" style="justify-content: center; margin-bottom: 1rem;">
                    <span class="chip">StudySync Partner</span>
                  </div>
                  <button class="btn btn-outline" style="width: 100%; padding: 0.5rem;" onclick="alert('Connection request sent to ${p.name}!')"><i class="fa-solid fa-user-plus"></i> Connect</button>
                </div>
              `;
            });
          } else {
            partnersContainer.innerHTML = `<p style="color: var(--text-secondary); text-align:center; grid-column: span 3;">No partners found. Invite some friends to StudySync!</p>`;
          }
        });
    }
  }
});
