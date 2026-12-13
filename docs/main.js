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

/** Ask for login only when the user tries an interactive action. */
async function requireLoginForAction() {
  await ensureAuth();
  if (!window.VJAuth) return true;
  return window.VJAuth.requireAuth();
}

function pingZapierWebhook() {
  // No third-party webhook is called from the public browser.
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
  // External tracking notifications are disabled; do not forward visitor messages or contact data to a public webhook.
  return;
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
  initSiteTracking();
  initChatWidget();
  const navLinks = document.querySelector('.nav-links');
  if (navLinks && !navLinks.querySelector('[data-secure-login]')) {
    const loginLink = document.createElement('a');
    loginLink.href = 'login.html';
    loginLink.textContent = 'Login';
    loginLink.setAttribute('data-secure-login', '');
    navLinks.appendChild(loginLink);
  }

  document.querySelectorAll('[data-whatsapp-msg]').forEach((el) => {
    el.setAttribute('href', whatsappLink(el.dataset.whatsappMsg));
  });

});
