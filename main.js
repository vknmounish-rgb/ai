const SITE_CONFIG = {
  email: 'VjCTl@outlook.com',
  phoneInternational: '417563716225',
  notifyWebhook: 'https://hooks.zapier.com/hooks/catch/26526447/ucfeqg8/',
  aiEndpoint: window.VJ_AI_ENDPOINT || '/api/vj-ai'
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

async function ensureAuth() {
  if (!window.VJAuth) {
    const base = (document.querySelector('script[src*="main.js"]') || {}).src || '';
    const authSrc = base.includes('/') ? base.replace(/main\.js.*$/, 'auth.js') : 'auth.js';
    try {
      await loadScript(authSrc);
    } catch {
      await loadScript('auth.js');
    }
  }
  if (window.VJAuth && window.VJAuth.updateAuthUI) {
    window.VJAuth.updateAuthUI();
  }
}

/** Ask for login only when the user tries an interactive action. */
async function requireLoginForAction() {
  await ensureAuth();
  if (!window.VJAuth) return true;
  return window.VJAuth.requireAuth();
}

function pingZapierWebhook() {
  fetch('https://hooks.zapier.com/hooks/catch/26526447/ucfeqg8/').catch(() => {});
}

async function fetchWithTimeout(url, options, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendNotification(eventType, payload = {}) {
  if (!SITE_CONFIG.notifyWebhook) return;
  const body = {
    eventType,
    page: location.pathname,
    timestamp: new Date().toISOString(),
    user: (window.VJAuth && window.VJAuth.currentUser && window.VJAuth.currentUser()) || '',
    ...payload
  };

  try {
    await fetch(SITE_CONFIG.notifyWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (_) {
    // silent fail for static hosting
  }
}

function initSiteTracking() {
  sendNotification('visitor_open', {
    userAgent: navigator.userAgent,
    referrer: document.referrer || 'direct'
  });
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
  appendMessage('Hello, I am the VJ CloudTech assistant. How can I help you today?', 'bot', bodyEl);
}

async function sendMessage(vjInput, vjBody) {
  const message = vjInput.value.trim();
  if (!message) return;

  // Login required before sending a message (interactive contact)
  const allowed = await requireLoginForAction();
  if (!allowed) return;

  appendMessage(message, 'user', vjBody);
  vjInput.value = '';
  const botDiv = appendMessage('Thinking...', 'bot', vjBody);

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
    const reply = (data.reply || data.output || localPreviewReply(message)).trim();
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
      windowEl.classList.toggle('vj-hidden');
      if (!windowEl.classList.contains('vj-hidden')) inputEl.focus();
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
  pingZapierWebhook();
  initSiteTracking();
  initChatWidget();

  document.querySelectorAll('[data-whatsapp-msg]').forEach((el) => {
    el.setAttribute('href', whatsappLink(el.dataset.whatsappMsg));
  });

  const form = document.getElementById('contactForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Login required before sending a consultation request
      const allowed = await requireLoginForAction();
      if (!allowed) return;

      const data = Object.fromEntries(new FormData(form).entries());
      await sendNotification('contact_form_submit', data);
      alert('Thank you. Your consultation request has been sent. We will contact you shortly.');
      form.reset();
    });
  }
});
