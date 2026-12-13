const SITE_CONFIG = {
  email: 'vjcloudtech@vjct.co.uk',
  phoneInternational: '447563716225',
  notifyWebhook: 'https://hooks.zapier.com/hooks/catch/26526447/ucfeqg8/',
  aiEndpoint: window.VJ_AI_ENDPOINT || '',
  aiModel: window.VJ_AI_MODEL || ''
};

let chatHistory = [];
let aiUnavailable = false;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[src="' + src + '"]')) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

// Supabase Auth handles account credentials and browser sessions.
async function ensureAuth() { return true; }

async function fetchWithTimeout(url, options, timeoutMs = 15000) {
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

function localPreviewReply(message) {
  const text = message.toLowerCase();
  if (text.includes('price') || text.includes('cost') || text.includes('quote')) {
    return 'Pricing depends on scope, users and timeline. Share a few details and we will send a tailored quote by email or WhatsApp.';
  }
  if (text.includes('sap')) {
    return 'We work with SAP and SuccessFactors on implementation, integration and ongoing support. Which module or process are you looking at?';
  }
  if (text.includes('cloud')) {
    return 'We support cloud migration, governance and day-to-day operations. Are you currently on Azure, AWS or on-prem?';
  }
  if (text.includes('security') || text.includes('cyber')) {
    return 'We help with identity, backup, monitoring and incident readiness. Happy to review your current setup if you share a few details.';
  }
  return 'Thanks for your message. Leave your email or WhatsApp number and the team will get back to you shortly.';
}

function seedWelcome(bodyEl) {
  if (!bodyEl || bodyEl.children.length) return;
  appendMessage('Hello, I am your VJ CloudTech AI assistant. How can I help you today?', 'bot', bodyEl);
}

async function sendMessage(vjInput, vjBody) {
  const message = vjInput.value.trim();
  if (!message) return;

  appendMessage(message, 'user', vjBody);
  vjInput.value = '';
  const botDiv = document.createElement('div');
  botDiv.className = 'vj-msg bot';
  botDiv.textContent = 'VJ AI is typing...';
  vjBody.appendChild(botDiv);

  const emailMatch = message.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = message.match(/(?:\+?\d[\d\s().-]{7,}\d)/);

  await sendNotification('ai_message', {
    message,
    messagePreview: message.slice(0, 140),
    contactEmail: emailMatch ? emailMatch[0] : '',
    contactPhone: phoneMatch ? phoneMatch[0] : ''
  });

  const payload = {
    message,
    model: SITE_CONFIG.aiModel || undefined,
    messages: [...chatHistory, { role: 'user', content: message }]
  };

  if (!SITE_CONFIG.aiEndpoint || aiUnavailable) {
    botDiv.textContent = localPreviewReply(message);
    return;
  }

  try {
    const resp = await fetchWithTimeout(SITE_CONFIG.aiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);

    if (!resp.ok) throw new Error('Network error');
    const data = await resp.json();
    const reply = data.reply || data.output || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || localPreviewReply(message);
    botDiv.textContent = reply;

    chatHistory.push({ role: 'user', content: message });
    chatHistory.push({ role: 'assistant', content: reply });
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
  } catch {
    aiUnavailable = true;
    botDiv.textContent = localPreviewReply(message);
  }
}

function initChatWidget() {
  const toggleBtn = document.getElementById('vjToggle');
  const windowEl = document.getElementById('vjWindow');
  const bodyEl = document.getElementById('vjBody');
  const inputEl = document.getElementById('vjInput');
  const sendEl = document.getElementById('vjSend');

  if (!windowEl || !bodyEl || !inputEl || !sendEl) return;

  seedWelcome(bodyEl);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const isOpening = windowEl.classList.contains('vj-hidden');
      windowEl.classList.toggle('vj-hidden', !isOpening);
      toggleBtn.setAttribute('aria-expanded', String(isOpening));
      if (isOpening) inputEl.focus();
    });
  } else {
    windowEl.classList.remove('vj-hidden');
  }

  sendEl.addEventListener('click', () => sendMessage(inputEl, bodyEl));
  inputEl.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage(inputEl, bodyEl);
  });
}

function whatsappLink(prefill) {
  return `https://wa.me/${SITE_CONFIG.phoneInternational}?text=${encodeURIComponent(prefill)}`;
}

document.addEventListener('DOMContentLoaded', async () => {
  await ensureAuth();
  initChatWidget();
  const navLinks = document.querySelector('.nav-links');
  if (navLinks && !navLinks.querySelector('[data-secure-login]')) {
    const loginLink = document.createElement('a');
    loginLink.href = 'login.html';
    loginLink.textContent = 'Login';
    loginLink.setAttribute('data-secure-login', '');
    navLinks.appendChild(loginLink);
  }

  // Accessible compact navigation for tablet and mobile layouts.
  if (navLinks) {
    const navWrap = navLinks.closest('.nav-wrap');
    if (navWrap && !navWrap.querySelector('.nav-toggle')) {
      navLinks.id = navLinks.id || 'primary-navigation';

      const menuButton = document.createElement('button');
      menuButton.className = 'nav-toggle';
      menuButton.type = 'button';
      menuButton.setAttribute('aria-controls', navLinks.id);
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Open main navigation');
      menuButton.innerHTML = '<span class="nav-toggle-lines" aria-hidden="true"><span></span><span></span></span><span>Menu</span>';
      navWrap.insertBefore(menuButton, navLinks);

      const closeMenu = () => {
        navLinks.classList.remove('is-open');
        menuButton.setAttribute('aria-expanded', 'false');
        menuButton.setAttribute('aria-label', 'Open main navigation');
      };

      menuButton.addEventListener('click', () => {
        const isOpening = !navLinks.classList.contains('is-open');
        navLinks.classList.toggle('is-open', isOpening);
        menuButton.setAttribute('aria-expanded', String(isOpening));
        menuButton.setAttribute('aria-label', isOpening ? 'Close main navigation' : 'Open main navigation');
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
        if (window.innerWidth > 1080) closeMenu();
      });
    }
  }

  document.querySelectorAll('[data-whatsapp-msg]').forEach((el) => {
    el.setAttribute('href', whatsappLink(el.dataset.whatsappMsg));
  });

});
