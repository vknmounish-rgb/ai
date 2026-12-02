/**
 * VJ CloudTech Auth
 * Client-side accounts stored in the browser (localStorage).
 * Required only for interactive actions (consultation requests, chat messages).
 */
(function () {
  const USERS_KEY = 'vj_users_v1';
  const SESSION_KEY = 'vj_session_v1';

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function setSession(email) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ email, at: Date.now() }));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + ':' + password);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function randomSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function isLoggedIn() {
    const session = getSession();
    if (!session || !session.email) return false;
    const users = getUsers();
    return !!users[session.email.toLowerCase()];
  }

  function currentUser() {
    const session = getSession();
    return session && session.email ? session.email : null;
  }

  async function register(email, password, confirm) {
    email = String(email || '').trim().toLowerCase();
    password = String(password || '');
    confirm = String(confirm || '');

    if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    if (password !== confirm) {
      return { ok: false, error: 'Passwords do not match.' };
    }

    const users = getUsers();
    if (users[email]) {
      return { ok: false, error: 'An account with this email already exists. Please log in.' };
    }

    const salt = randomSalt();
    const hash = await hashPassword(password, salt);
    users[email] = { salt, hash, createdAt: new Date().toISOString() };
    saveUsers(users);
    setSession(email);
    return { ok: true, email };
  }

  async function login(email, password) {
    email = String(email || '').trim().toLowerCase();
    password = String(password || '');

    if (!email || !password) {
      return { ok: false, error: 'Email and password are required.' };
    }

    const users = getUsers();
    const user = users[email];
    if (!user) {
      return { ok: false, error: 'Incorrect email or password.' };
    }

    const hash = await hashPassword(password, user.salt);
    if (hash !== user.hash) {
      return { ok: false, error: 'Incorrect email or password.' };
    }

    setSession(email);
    return { ok: true, email };
  }

  function logout() {
    clearSession();
    updateAuthUI();
  }

  function ensureModal() {
    if (document.getElementById('vjAuthOverlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'vjAuthOverlay';
    overlay.className = 'vj-auth-overlay vj-hidden';
    overlay.innerHTML = `
      <div class="vj-auth-modal" role="dialog" aria-modal="true" aria-labelledby="vjAuthTitle">
        <button type="button" class="vj-auth-close" id="vjAuthClose" aria-label="Close">&times;</button>
        <div class="vj-auth-tabs">
          <button type="button" class="vj-auth-tab active" data-tab="login">Log in</button>
          <button type="button" class="vj-auth-tab" data-tab="register">Register</button>
        </div>

        <form id="vjLoginForm" class="vj-auth-form">
          <h2 id="vjAuthTitle">Log in</h2>
          <p class="vj-auth-hint">Use your account to send consultation requests and messages.</p>
          <label>Email</label>
          <input type="email" name="email" required autocomplete="email" placeholder="you@company.com">
          <label>Password</label>
          <input type="password" name="password" required autocomplete="current-password" placeholder="Your password">
          <p class="vj-auth-error" id="vjLoginError" hidden></p>
          <button type="submit" class="btn vj-auth-submit">Log in</button>
        </form>

        <form id="vjRegisterForm" class="vj-auth-form vj-hidden">
          <h2>Create account</h2>
          <p class="vj-auth-hint">Register with your email and a password (enter it twice).</p>
          <label>Email</label>
          <input type="email" name="email" required autocomplete="email" placeholder="you@company.com">
          <label>Password</label>
          <input type="password" name="password" required autocomplete="new-password" placeholder="At least 6 characters" minlength="6">
          <label>Confirm password</label>
          <input type="password" name="confirm" required autocomplete="new-password" placeholder="Re-enter password" minlength="6">
          <p class="vj-auth-error" id="vjRegisterError" hidden></p>
          <button type="submit" class="btn vj-auth-submit">Register</button>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeAuthModal();
    });
    document.getElementById('vjAuthClose').addEventListener('click', closeAuthModal);

    overlay.querySelectorAll('.vj-auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        overlay.querySelectorAll('.vj-auth-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const isLogin = tab.dataset.tab === 'login';
        document.getElementById('vjLoginForm').classList.toggle('vj-hidden', !isLogin);
        document.getElementById('vjRegisterForm').classList.toggle('vj-hidden', isLogin);
        document.getElementById('vjLoginError').hidden = true;
        document.getElementById('vjRegisterError').hidden = true;
      });
    });

    document.getElementById('vjLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('vjLoginError');
      errEl.hidden = true;
      const result = await login(fd.get('email'), fd.get('password'));
      if (!result.ok) {
        errEl.textContent = result.error;
        errEl.hidden = false;
        return;
      }
      closeAuthModal();
      updateAuthUI();
      if (window.__vjAuthResolve) {
        window.__vjAuthResolve(true);
        window.__vjAuthResolve = null;
      }
    });

    document.getElementById('vjRegisterForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('vjRegisterError');
      errEl.hidden = true;
      const result = await register(fd.get('email'), fd.get('password'), fd.get('confirm'));
      if (!result.ok) {
        errEl.textContent = result.error;
        errEl.hidden = false;
        return;
      }
      closeAuthModal();
      updateAuthUI();
      if (window.__vjAuthResolve) {
        window.__vjAuthResolve(true);
        window.__vjAuthResolve = null;
      }
    });
  }

  function openAuthModal(preferredTab) {
    ensureModal();
    const overlay = document.getElementById('vjAuthOverlay');
    overlay.classList.remove('vj-hidden');
    document.body.style.overflow = 'hidden';

    const tabName = preferredTab === 'register' ? 'register' : 'login';
    const tabBtn = overlay.querySelector(`.vj-auth-tab[data-tab="${tabName}"]`);
    if (tabBtn) tabBtn.click();
  }

  function closeAuthModal() {
    const overlay = document.getElementById('vjAuthOverlay');
    if (overlay) overlay.classList.add('vj-hidden');
    document.body.style.overflow = '';
    if (window.__vjAuthResolve) {
      window.__vjAuthResolve(false);
      window.__vjAuthResolve = null;
    }
  }

  /** Returns a promise that resolves true if user is logged in (or logs in successfully). */
  function requireAuth() {
    if (isLoggedIn()) return Promise.resolve(true);
    return new Promise((resolve) => {
      window.__vjAuthResolve = resolve;
      openAuthModal('login');
    });
  }

  function updateAuthUI() {
    ensureModal();
    let btn = document.getElementById('vjAuthBtn');
    if (!btn) {
      const navWrap = document.querySelector('.nav-wrap');
      if (!navWrap) return;

      const wrap = document.createElement('div');
      wrap.className = 'vj-auth-nav';
      wrap.innerHTML = `
        <button type="button" id="vjAuthBtn" class="vj-auth-icon-btn" title="Account" aria-label="Account">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          <span id="vjAuthLabel">Log in</span>
        </button>
        <div id="vjAuthMenu" class="vj-auth-menu vj-hidden">
          <div class="vj-auth-menu-email" id="vjAuthEmail"></div>
          <button type="button" id="vjAuthLogout">Log out</button>
        </div>
      `;
      navWrap.appendChild(wrap);

      btn = document.getElementById('vjAuthBtn');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isLoggedIn()) {
          document.getElementById('vjAuthMenu').classList.toggle('vj-hidden');
        } else {
          openAuthModal('login');
        }
      });

      document.getElementById('vjAuthLogout').addEventListener('click', () => {
        logout();
        document.getElementById('vjAuthMenu').classList.add('vj-hidden');
      });

      document.addEventListener('click', () => {
        const menu = document.getElementById('vjAuthMenu');
        if (menu) menu.classList.add('vj-hidden');
      });
    }

    const label = document.getElementById('vjAuthLabel');
    const emailEl = document.getElementById('vjAuthEmail');
    if (isLoggedIn()) {
      const email = currentUser();
      label.textContent = email.split('@')[0];
      if (emailEl) emailEl.textContent = email;
      btn.classList.add('is-logged-in');
    } else {
      label.textContent = 'Log in';
      btn.classList.remove('is-logged-in');
    }
  }

  window.VJAuth = {
    isLoggedIn,
    currentUser,
    requireAuth,
    openAuthModal,
    logout,
    updateAuthUI
  };

  document.addEventListener('DOMContentLoaded', updateAuthUI);
})();
