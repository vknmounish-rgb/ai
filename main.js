const SITE_CONFIG = {
  email: 'vjcloudtech@vjct.co.uk',
  phoneInternational: '447563716225',
  supabaseUrl: 'https://xjgdybwdjpnfqehsrofq.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhqZ2R5YndkanBmZnFlaHNyb2ZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMTM4MzcsImV4cCI6MjExMTg4OTgzN30.PXv0-ae3vDrJ48SOi3sFiv905jsAVtVDJhOhe0UVeoc'
};

let chatHistory = [];
let aiUnavailable = false;

async function fetchWithTimeout(url, options, timeoutMs = 25000) {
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
}

function localPreviewReply(message) {
  const text = message.toLowerCase();
  if (text.includes('price') || text.includes('cost')) {
    return 'For pricing, share your project scope, number of users, and timeline. We will send a tailored quote on email/WhatsApp.';
  }
  if (text.includes('sap')) {
    return 'We support SAP/SuccessFactors implementation, integration, and optimization. Tell me your module and current challenge.';
  }
  if (text.includes('cloud')) {
    return 'We handle cloud migration, governance, and support. Which platform are you using now (Azure/AWS/on-prem)?';
  }
  if (text.includes('security') || text.includes('cyber')) {
    return 'We can improve your cybersecurity with identity controls, backup and monitoring. Share your current setup to get a plan.';
  }
  return 'Thanks for your message. Please share your email or WhatsApp number and our team will respond quickly.';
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

  const payload = {
    messages: [...chatHistory, { role: 'user', content: message }]
  };

  try {
    const resp = await fetchWithTimeout(`${SITE_CONFIG.supabaseUrl}/functions/v1/vj-ai`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SITE_CONFIG.supabaseAnonKey,
        'Authorization': `Bearer ${SITE_CONFIG.supabaseAnonKey}`
      },
      body: JSON.stringify(payload)
    }, 25000);

    if (!resp.ok) throw new Error('AI endpoint returned an error');
    const data = await resp.json();
    const reply = data.reply || data.output || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || localPreviewReply(message);
    botDiv.textContent = reply;

    chatHistory.push({ role: 'user', content: message });
    chatHistory.push({ role: 'assistant', content: reply });
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
  } catch {
    botDiv.textContent = 'The AI assistant is temporarily unavailable. Please email vjcloudtech@vjct.co.uk and our team will help.';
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

document.addEventListener('DOMContentLoaded', () => {
  initChatWidget();

  document.querySelectorAll('[data-whatsapp-msg]').forEach((el) => {
    el.setAttribute('href', whatsappLink(el.dataset.whatsappMsg));
  });

  const form = document.getElementById('contactForm');
  if (form) {
    const statusEl = document.getElementById('contactStatus');
    const submitButton = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      if (statusEl) statusEl.textContent = 'Sending…';
      if (submitButton) submitButton.disabled = true;
      const data = Object.fromEntries(new FormData(form).entries());
      try {
        const resp = await fetch(`${SITE_CONFIG.supabaseUrl}/functions/v1/notify-lead`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SITE_CONFIG.supabaseAnonKey,
            'Authorization': `Bearer ${SITE_CONFIG.supabaseAnonKey}`
          },
          body: JSON.stringify(data)
        });
        const result = await resp.json().catch(() => ({}));
        if (!resp.ok || result.ok !== true) {
          throw new Error(result.error || 'We could not send your request. Please try again.');
        }
        if (statusEl) statusEl.textContent = 'Sent';
        form.reset();
      } catch (error) {
        if (statusEl) statusEl.textContent = error.message || 'Unable to send. Please email vjcloudtech@vjct.co.uk.';
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }
});
