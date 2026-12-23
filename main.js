/* VJ CloudTech public-site interactions and AI assistant. */
const SITE_CONFIG = {
  email: 'vjcloudtech@vjct.co.uk',
  phoneInternational: '447466310433',
  supabaseUrl: window.VJ_SUPABASE_URL || '',
  publishableKey: window.VJ_SUPABASE_ANON_KEY || '',
  aiEndpoint: ''
};

let chatHistory = [];
let chatSending = false;

async function fetchWithTimeout(url, options, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function appendMessage(message, role, bodyEl) {
  const element = document.createElement('div');
  element.className = 'vj-msg ' + role;
  element.textContent = String(message);
  bodyEl.appendChild(element);
  bodyEl.scrollTop = bodyEl.scrollHeight;
  return element;
}

function localPreviewReply() {
  return 'The AI service is temporarily unavailable. Please email vjcloudtech@vjct.co.uk and our team will respond to your enquiry.';
}

function seedWelcome(bodyEl) {
  if (!bodyEl || bodyEl.children.length) return;
  appendMessage('Hello, I am the VJ CloudTech AI assistant. Ask me about SAP, cloud, integration or our services.', 'bot', bodyEl);
}

function getAiEndpoint() {
  if (!SITE_CONFIG.supabaseUrl) return '';
  // Never use the legacy public vj-ai function for private VJCT workspace data.
  // The router verifies the administrator session and completed OneAuth MFA.
  return SITE_CONFIG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/vjct-ai-router';
}

async function sendMessage(input, body, sendButton) {
  if (chatSending) return;
  const message = input.value.trim();
  if (!message) return;
  if (message.length > 2000) {
    appendMessage('Please keep each message under 2,000 characters.', 'bot', body);
    return;
  }

  chatSending = true;
  if (sendButton) sendButton.disabled = true;
  input.disabled = true;
  appendMessage(message, 'user', body);
  input.value = '';
  const replyElement = appendMessage('VJ AI is preparing a response…', 'bot', body);

  const endpoint = getAiEndpoint();
  if (!endpoint || !SITE_CONFIG.publishableKey) {
    replyElement.textContent = localPreviewReply();
    chatSending = false;
    input.disabled = false;
    if (sendButton) sendButton.disabled = false;
    input.focus();
    return;
  }

  const messages = [...chatHistory, { role: 'user', content: message }].slice(-12);
  try {
    const authClient = window.vjSupabase;
    if (!authClient?.auth) throw new Error('Sign in with the VJCT administrator account and complete Zoho OneAuth before using this private assistant.');
    const { data: sessionData, error: sessionError } = await authClient.auth.getSession();
    if (sessionError) throw sessionError;
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) throw new Error('Your VJCT session has expired. Sign in again and complete OneAuth verification.');
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SITE_CONFIG.publishableKey,
        'Authorization': 'Bearer ' + accessToken
      },
      body: JSON.stringify({ action: 'chat', messages })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = response.status === 429
        ? 'The assistant is receiving too many requests. Please wait a few minutes and try again.'
        : 'The AI assistant is temporarily unavailable. Please email vjcloudtech@vjct.co.uk for help.';
      throw new Error(result.error || reason);
    }
    const reply = typeof result.reply === 'string' ? result.reply.trim() : '';
    if (!reply) throw new Error('The assistant returned an empty response. Please try again.');
    const providerNote = result.provider_label || result.provider;
    replyElement.textContent = reply + (providerNote ? '\n\n— ' + providerNote + (result.model ? ' · ' + result.model : '') : '');
    chatHistory = [...messages, { role: 'assistant', content: reply }].slice(-10);
  } catch (error) {
    replyElement.textContent = error.name === 'AbortError'
      ? 'The response took too long. Please try again.'
      : (error.message || localPreviewReply());
  } finally {
    chatSending = false;
    input.disabled = false;
    if (sendButton) sendButton.disabled = false;
    input.focus();
    body.scrollTop = body.scrollHeight;
  }
}

function initChatWidget() {
  const toggle = document.getElementById('vjToggle');
  const chatWindow = document.getElementById('vjWindow');
  const body = document.getElementById('vjBody');
  const input = document.getElementById('vjInput');
  const send = document.getElementById('vjSend');
  if (!chatWindow || !body || !input || !send) return;

  seedWelcome(body);
  if (toggle) {
    toggle.setAttribute('aria-controls', 'vjWindow');
    toggle.setAttribute('aria-expanded', String(!chatWindow.classList.contains('vj-hidden')));
    toggle.addEventListener('click', () => {
      const opening = chatWindow.classList.contains('vj-hidden');
      chatWindow.classList.toggle('vj-hidden', !opening);
      toggle.setAttribute('aria-expanded', String(opening));
      if (opening) input.focus();
    });
  } else {
    chatWindow.classList.remove('vj-hidden');
  }

  send.addEventListener('click', () => sendMessage(input, body, send));
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(input, body, send);
    }
  });
}

function whatsappLink(prefill) {
  return 'https://wa.me/' + SITE_CONFIG.phoneInternational + '?text=' + encodeURIComponent(prefill || 'Hello VJ CloudTech, I would like to make an enquiry.');
}

document.addEventListener('DOMContentLoaded', () => {
  initChatWidget();
  document.querySelectorAll('[data-whatsapp-msg]').forEach(element => {
    element.setAttribute('href', whatsappLink(element.dataset.whatsappMsg));
  });
});
