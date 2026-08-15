/**
 * api.js — thin fetch wrapper, session helpers, shared header rendering,
 * and a lazily-created Socket.io connection for real-time board updates.
 */
const API_BASE_URL = window.location.origin && window.location.origin.startsWith('http')
  ? `${window.location.origin}/api`
  : 'http://localhost:5003/api';

const SOCKET_URL = window.location.origin && window.location.origin.startsWith('http')
  ? window.location.origin
  : 'http://localhost:5003';

async function apiRequest(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = localStorage.getItem('token');
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data;
}

function getCurrentUser() {
  const raw = localStorage.getItem('user');
  return raw ? JSON.parse(raw) : null;
}

function isLoggedIn() {
  return Boolean(localStorage.getItem('token'));
}

function saveSession(user, token) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'login.html';
}

let socketInstance = null;
/** Returns a shared, lazily-connected Socket.io client authenticated with the JWT. */
function getSocket() {
  if (socketInstance) return socketInstance;
  if (typeof io === 'undefined') {
    console.warn('Socket.io client script not loaded — real-time updates disabled.');
    return null;
  }
  socketInstance = io(SOCKET_URL, { auth: { token: localStorage.getItem('token') } });
  return socketInstance;
}

async function renderHeader(activePage) {
  const mount = document.getElementById('site-header');
  if (!mount) return;
  const user = getCurrentUser();
  const loggedIn = isLoggedIn();

  mount.innerHTML = `
    <div class="nav-wrap">
      <a class="brand" href="projects.html">Task<span>Board</span></a>
      <nav class="links">
        ${loggedIn ? `<a href="projects.html" ${activePage === 'projects' ? 'style="font-weight:700"' : ''}>Projects</a>` : ''}
        ${loggedIn ? `<span><span class="live-dot" id="live-dot"></span>Live</span>` : ''}
        ${loggedIn ? `<button id="notif-btn">🔔 <span id="notif-count" class="cart-badge" style="display:none">0</span></button>` : ''}
        ${loggedIn ? `<span>Hi, ${user?.name || ''}</span><button id="logout-btn">Logout</button>` : '<a href="login.html">Login</a><a href="register.html">Register</a>'}
      </nav>
    </div>
    <div class="notification-panel" id="notif-panel" style="display:none"></div>
  `;
  document.getElementById('logout-btn')?.addEventListener('click', logout);

  if (loggedIn) {
    setupNotifications();
  }
}

async function setupNotifications() {
  const notifBtn = document.getElementById('notif-btn');
  const panel = document.getElementById('notif-panel');
  const countEl = document.getElementById('notif-count');
  const liveDot = document.getElementById('live-dot');

  async function refreshList() {
    try {
      const { notifications } = await apiRequest('/notifications', { auth: true });
      const unread = notifications.filter((n) => !n.read).length;
      countEl.style.display = unread > 0 ? 'inline-block' : 'none';
      countEl.textContent = unread;
      panel.innerHTML = notifications.length
        ? notifications
            .map(
              (n) => `<div class="notification-item ${n.read ? '' : 'unread'}">${escapeHtml(n.message)}<div style="color:var(--muted);font-size:0.75rem">${new Date(n.createdAt).toLocaleString()}</div></div>`
            )
            .join('')
        : '<div style="padding:10px;color:var(--muted)">No notifications yet.</div>';
    } catch (e) {
      panel.innerHTML = `<div style="padding:10px;color:var(--danger)">${escapeHtml(e.message)}</div>`;
    }
  }

  notifBtn?.addEventListener('click', async () => {
    const visible = panel.style.display === 'block';
    panel.style.display = visible ? 'none' : 'block';
    if (!visible) await refreshList();
  });

  const socket = getSocket();
  if (socket) {
    socket.on('connect', () => liveDot?.classList.add('connected'));
    socket.on('disconnect', () => liveDot?.classList.remove('connected'));
    socket.on('notification:new', () => refreshList());
  }

  await refreshList();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
