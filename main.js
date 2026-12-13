const SITE_CONFIG = {
  email: 'vjcloudtech@vjct.co.uk',
  aiEndpoint: window.VJ_AI_ENDPOINT || (window.VJ_SUPABASE_URL ? window.VJ_SUPABASE_URL + '/functions/v1/vj-ai' : ''),
  aiModel: window.VJ_AI_MODEL || ''
};

let chatHistory = [];
let aiUnavailable = false;

async function fetchWithTimeout(url, options, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function appendMessage(text, role, bodyEl) {
  const div = document.createElement('div');
  div.className = 'vj-msg ' + role;
  div.textContent = text;
  bodyEl.appendChild(div);
  bodyEl.scrollTop = bodyEl.scrollHeight;
  return div;
}

function seedWelcome(bodyEl) {
  if (bodyEl && !bodyEl.children.length) {
    appendMessage('Hello. I’m the VJ CloudTech assistant. What would you like to know about our services?', 'bot', bodyEl);
  }
}

async function sendMessage(input, body, sendButton) {
  const message = input.value.trim();
  if (!message || sendButton.disabled) return;

  appendMessage(message, 'user', body);
  input.value = '';
  sendButton.disabled = true;
  sendButton.textContent = 'Sending…';
  const pending = appendMessage('Connecting to the VJ CloudTech assistant…', 'bot', body);

  try {
    if (!SITE_CONFIG.aiEndpoint || !window.VJ_SUPABASE_ANON_KEY) {
      throw new Error('The AI service is not configured.');
    }

    const messages = [...chatHistory, { role: 'user', content: message }].slice(-10);
    const response = await fetchWithTimeout(SITE_CONFIG.aiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': window.VJ_SUPABASE_ANON_KEY
      },
      body: JSON.stringify({ message, messages, model: SITE_CONFIG.aiModel || undefined })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error) {
      throw new Error(result.error || 'The AI service returned an error.');
    }

    const reply = result.reply || result.output_text || result.output || result.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new Error('The AI service returned an empty response.');
    }

    pending.textContent = reply.trim();
    chatHistory = [...messages, { role: 'assistant', content: reply.trim() }].slice(-10);
    aiUnavailable = false;
  } catch (error) {
    aiUnavailable = true;
    pending.textContent = 'Sorry, the AI assistant is temporarily unavailable. Please email vjcloudtech@vjct.co.uk and we’ll get back to you.';
    console.error('VJ AI request failed:', error);
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = 'Send';
    input.focus();
  }
}

function initChatWidget() {
  const toggle = document.getElementById('vjToggle');
  const panel = document.getElementById('vjWindow');
  const body = document.getElementById('vjBody');
  const input = document.getElementById('vjInput');
  const form = document.getElementById('vjChatForm');
  const send = document.getElementById('vjSend');
  const close = document.getElementById('vjClose');
  if (!panel || !body || !input || !form || !send) return;

  seedWelcome(body);
  const setOpen = (open) => {
    panel.classList.toggle('vj-hidden', !open);
    toggle?.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  };
  toggle?.addEventListener('click', () => setOpen(panel.classList.contains('vj-hidden')));
  close?.addEventListener('click', () => setOpen(false));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(input, body, send);
  });
}

function whatsappLink(message) {\n  const phone = '447563716225';\n  return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message || 'Hello VJ CloudTech, I would like to make an enquiry.');\n}\n\nfunction initNavigation() {
  const navLinks = document.querySelector('.nav-links');
  if (!navLinks) return;
  const navWrap = navLinks.closest('.nav-wrap');
  if (!navWrap) return;

  if (!navLinks.querySelector('[data-secure-login]')) {
    const login = document.createElement('a');
    login.href = 'login.html';
    login.textContent = 'Login';
    login.dataset.secureLogin = '';
    navLinks.appendChild(login);
  }

  if (navWrap.querySelector('.nav-toggle')) return;
  navLinks.id = navLinks.id || 'primary-navigation';
  const button = document.createElement('button');
  button.className = 'nav-toggle';
  button.type = 'button';
  button.setAttribute('aria-controls', navLinks.id);
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Open main navigation');
  button.innerHTML = '<span class="nav-toggle-lines" aria-hidden="true"><span></span><span></span></span><span>Menu</span>';
  navWrap.insertBefore(button, navLinks);

  const closeMenu = () => {
    navLinks.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Open main navigation');
  };
  button.addEventListener('click', () => {
    const open = !navLinks.classList.contains('is-open');
    navLinks.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close main navigation' : 'Open main navigation');
  });
  navLinks.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('click', (event) => {
    if (!navWrap.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 980) closeMenu();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initChatWidget();
  initNavigation();
});
