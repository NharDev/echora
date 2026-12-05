// Echora client: groups, DMs, friends, chat, voice/video (WebRTC mesh), screen share, GIFs, soundboard.
const IS_DESKTOP = !!window.__TAURI_INTERNALS__;
const DEFAULT_SERVER = IS_DESKTOP ? 'http://localhost:7300' : location.origin;
const SERVER = (localStorage.echoraServer || DEFAULT_SERVER).replace(/\/$/, '');
const RTC_CFG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const COLORS = ['#2f6bff', '#0ea5c6', '#e8912d', '#e0457b', '#23a55a', '#d9473f', '#9b59d0', '#3b82f6'];
const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👀'];

const $ = s => document.querySelector(s);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fileUrl = u => (u && u.startsWith('/') ? SERVER + u : u);
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b > 1024 ? Math.round(b / 1024) + ' KB' : b + ' B';

// ---------- preferences ----------
const P = Object.assign({
  ns: true, ec: true, agc: true, mode: 'vad', sens: 0, pttKey: 'KeyV', outVol: 100, micVol: 100,
  notif: true, sounds: true, mentionsOnly: false, theme: 'dark', fontSize: 15, compact: false, mic: '', out: '', cam: '',
}, JSON.parse(localStorage.echoraPrefs || '{}'));
function savePrefs() { localStorage.echoraPrefs = JSON.stringify(P); applyAppearance(); }
function applyAppearance() {
  document.documentElement.dataset.theme = P.theme;
  document.documentElement.style.fontSize = P.fontSize + 'px';
  document.body.classList.toggle('compact', !!P.compact);
}
applyAppearance();

const I = {
  hash: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.9 3.2a1 1 0 0 0-2 .3L8.5 7H5a1 1 0 0 0 0 2h3.3l-.6 6H4a1 1 0 0 0 0 2h3.5l-.4 3.5a1 1 0 0 0 2 .2l.4-3.7h5.9l-.4 3.5a1 1 0 0 0 2 .2l.4-3.7H21a1 1 0 0 0 0-2h-3.3l.6-6H22a1 1 0 0 0 0-2h-3.5l.4-3.5a1 1 0 0 0-2-.2L16.5 7h-6zm-.6 5.8h5.9l-.6 6H9.7z"/></svg>',
  at: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 5.3 18.5 1 1 0 1 0-1-1.7A8 8 0 1 1 20 12v1a2 2 0 0 1-4 0V8a1 1 0 1 0-2 0v.3A5 5 0 1 0 15 15.8 4 4 0 0 0 22 13v-1A10 10 0 0 0 12 2m0 13a3 3 0 1 1 0-6 3 3 0 0 1 0 6"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a1 1 0 0 0-1.7-.7L5.6 7H3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2.6l4.7 4.7A1 1 0 0 0 12 21zM15.1 8.5a1 1 0 0 1 1.4.1 5 5 0 0 1 0 6.8 1 1 0 1 1-1.5-1.3 3 3 0 0 0 0-4.2 1 1 0 0 1 .1-1.4m2.8-3a1 1 0 0 1 1.4 0 9 9 0 0 1 0 13 1 1 0 0 1-1.4-1.4 7 7 0 0 0 0-10.2 1 1 0 0 1 0-1.4"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a4 4 0 0 0-4 4v6a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4"/><path d="M6 11a1 1 0 1 0-2 0 8 8 0 0 0 7 7.9V21H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.1a8 8 0 0 0 7-7.9 1 1 0 1 0-2 0 6 6 0 0 1-12 0"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a4 4 0 0 0-4 4v6a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4"/><path d="M6 11a1 1 0 1 0-2 0 8 8 0 0 0 7 7.9V21H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.1a8 8 0 0 0 7-7.9 1 1 0 1 0-2 0 6 6 0 0 1-12 0"/><path stroke="#f23f43" stroke-width="2.4" stroke-linecap="round" d="M3 3l18 18"/></svg>',
  head: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a9 9 0 0 0-9 9v5a3 3 0 0 0 3 3h1a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H5a7 7 0 0 1 14 0h-2a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1a3 3 0 0 0 3-3v-5a9 9 0 0 0-9-9"/></svg>',
  headOff: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a9 9 0 0 0-9 9v5a3 3 0 0 0 3 3h1a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H5a7 7 0 0 1 14 0h-2a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1a3 3 0 0 0 3-3v-5a9 9 0 0 0-9-9"/><path stroke="#f23f43" stroke-width="2.4" stroke-linecap="round" d="M3 3l18 18"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M10.6 2h2.8l.5 2.6 1.6.7 2.2-1.5 2 2-1.5 2.2.7 1.6 2.6.5v2.8l-2.6.5-.7 1.6 1.5 2.2-2 2-2.2-1.5-1.6.7-.5 2.6h-2.8l-.5-2.6-1.6-.7-2.2 1.5-2-2 1.5-2.2-.7-1.6L2 13.4v-2.8l2.6-.5.7-1.6-1.5-2.2 2-2 2.2 1.5 1.6-.7zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7"/></svg>',
  hang: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.7 13.3c-.5-1.6-4.4-3.4-9.7-3.4s-9.2 1.8-9.7 3.4c-.2.7 0 1.6.6 2.1l1.4 1.1c.6.5 1.5.5 2.1 0l1.6-1.4c.4-.3.6-.9.5-1.4l-.2-1.1c1.2-.4 2.4-.6 3.7-.6s2.5.2 3.7.6l-.2 1.1c-.1.5.1 1.1.5 1.4l1.6 1.4c.6.5 1.5.5 2.1 0l1.4-1.1c.6-.5.8-1.4.6-2.1"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 16.4v3.1a1.5 1.5 0 0 1-1.6 1.5A17 17 0 0 1 3 5.6 1.5 1.5 0 0 1 4.5 4h3.1c.7 0 1.3.5 1.5 1.2l.6 2.6c.1.6 0 1.2-.5 1.6l-1.4 1.1a12 12 0 0 0 4.7 4.7l1.1-1.4c.4-.5 1-.6 1.6-.5l2.6.6c.7.2 1.2.8 1.2 1.5"/></svg>',
  screen: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h7v2H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2h7a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3zm8 3.6 4.4 4.1a.6.6 0 0 1-.4 1H13V15h-2v-3.3H8a.6.6 0 0 1-.4-1z"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1.4l4.4 2.9a1 1 0 0 0 1.6-.8V6.3a1 1 0 0 0-1.6-.8L17 8.4V8a3 3 0 0 0-3-3z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 3a1 1 0 0 1 1 1v16a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1m6 3a1 1 0 0 1 1 1v10a1 1 0 1 1-2 0V7a1 1 0 0 1 1-1M3 9a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0v-4a1 1 0 0 1 1-1m18 0a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0v-4a1 1 0 0 1 1-1"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m7.5 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6M1 19c0-3.3 3.6-6 8-6s8 2.7 8 6v1H1zm17.5 1v-1c0-1.9-.8-3.6-2.1-4.9 3.7.2 6.6 2.4 6.6 4.9v1z"/></svg>',
  friend: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 10a4 4 0 1 0-8 0 4 4 0 0 0 8 0m-11 9c0-3 3.1-5 7-5s7 2 7 5v1H2zm16.5-9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 13c3.3 0 5 1.7 5 4v1h-4c0-2-.8-3.6-2.3-4.8z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5.3 9.3a1 1 0 0 1 1.4 0L12 14.6l5.3-5.3a1 1 0 1 1 1.4 1.4l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.4"/></svg>',
  reply: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 8.3V5a1 1 0 0 0-1.7-.7l-6 6a1 1 0 0 0 0 1.4l6 6A1 1 0 0 0 10 17v-3.2c4.6.2 7.6 1.6 9.6 4.8a.6.6 0 0 0 1.1-.4C20 12 16.3 8.6 10 8.3"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.3 2.7a2.4 2.4 0 0 1 3.4 3.4L8.9 19.9l-5.4 1.5a.7.7 0 0 1-.9-.9l1.5-5.4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 2a1 1 0 0 0-1 1v1H4a1 1 0 0 0 0 2h16a1 1 0 1 0 0-2h-4V3a1 1 0 0 0-1-1zM5 8h14l-1 12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/></svg>',
  smile: '<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M8.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3m7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M7.1 14.3a1 1 0 0 1 1.4.2 4.5 4.5 0 0 0 7 0 1 1 0 1 1 1.6 1.2 6.5 6.5 0 0 1-10.2 0 1 1 0 0 1 .2-1.4"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.4a2 2 0 0 0-.6-1.4l-4.4-4.4A2 2 0 0 0 13.6 2zm7 1.5V8h4.5z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.3 18.7a1 1 0 0 0 1.4-1.4L13.4 12l5.3-5.3a1 1 0 0 0-1.4-1.4L12 10.6 6.7 5.3a1 1 0 0 0-1.4 1.4l5.3 5.3-5.3 5.3a1 1 0 1 0 1.4 1.4l5.3-5.3z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.5 2 2 6 2 11c0 2.6 1.3 5 3.3 6.6L4.6 21a.6.6 0 0 0 .8.7l4-1.9c.8.2 1.7.3 2.6.3 5.5 0 10-4 10-9s-4.5-9-10-9"/></svg>',
};

const TIPS = [
  'Press Ctrl+Shift+M to mute and Ctrl+Shift+D to deafen yourself.',
  'Double-click a screen share or camera to watch it fullscreen.',
  'The soundboard plays for everyone in your voice channel.',
  'Echora is open source. Anyone can read the code and check what it does.',
  'Hover a message to react, reply, edit or delete it.',
  'Drag a file into the chat to upload it, or paste an image.',
  'Set yourself to Do Not Disturb to silence notifications.',
  'Push-to-talk can be turned on in Settings → Voice & Video.',
];

const S = {
  me: null, users: new Map(), friends: new Map(), groups: new Map(), gid: 'home', cid: null, msgs: new Map(), more: new Map(),
  unread: new Set(), typing: new Map(), voice: null, mute: localStorage.mute === '1', deaf: localStorage.deaf === '1',
  config: {}, ws: null, everReady: false, retry: 0, showMembers: localStorage.members !== '0', speaking: new Set(),
  friendTab: 'online', replyTo: null, pttDown: false, vadOpen: true,
};
const token = () => localStorage.echoraToken;
const U = id => S.users.get(id) || { id, name: 'Unknown', color: 0, status: 'offline' };
const isDM = g => !!g?.dm;
const dmOther = g => U(g.members.find(id => id !== S.me.id) ?? S.me.id);
const groupName = g => isDM(g) ? dmOther(g).name : g.name;

// ---------- boot / auth ----------
function status(t) { $('#splash-status').textContent = t; }
$('#tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

async function boot() {
  status('Starting up…');
  try { S.config = await (await fetch(SERVER + '/api/config')).json(); }
  catch { status("Can't reach the Echora server, retrying…"); return setTimeout(boot, 2000); }
  if (!token()) return showAuth(false);
  connect();
}
function hideSplash() { const s = $('#splash'); s.classList.add('out'); setTimeout(() => s.hidden = true, 350); }
function showSplash(t) { const s = $('#splash'); s.hidden = false; s.classList.remove('out'); status(t); }

let registering = false;
function showAuth(reg) {
  registering = reg; hideSplash(); $('#app').hidden = true; $('#auth').hidden = false;
  $('#auth-title').textContent = reg ? 'Create an account' : 'Welcome back!';
  $('#auth-sub').textContent = reg ? 'Pick a username your friends will see.' : "We're so excited to see you again!";
  $('#auth-go').textContent = reg ? 'Continue' : 'Log In';
  $('#auth-q').textContent = reg ? 'Already have an account?' : 'Need an account?';
  $('#auth-switch').textContent = reg ? 'Log In' : 'Register';
  $('#auth-pass').autocomplete = reg ? 'new-password' : 'current-password';
  $('#auth-err').textContent = '';
  $('#auth-name').focus();
}
$('#auth-switch').onclick = e => { e.preventDefault(); showAuth(!registering); };
$('#auth-form').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#auth-go'); btn.disabled = true; $('#auth-err').textContent = '';
  try {
    const j = await api(registering ? '/api/register' : '/api/login', { name: $('#auth-name').value, pass: $('#auth-pass').value });
    localStorage.echoraToken = j.token; $('#auth-pass').value = '';
    $('#auth').hidden = true; showSplash('Connecting…'); connect();
  } catch (err) { $('#auth-err').textContent = err.message; }
  btn.disabled = false;
};
async function api(path, body) {
  let r;
  try {
    r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (token() || '') }, body: JSON.stringify(body || {}) });
  } catch { throw new Error("Can't reach the server"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
async function logout() {
  leaveVoice(); api('/api/logout').catch(() => { });
  localStorage.removeItem('echoraToken'); S.everReady = false;
  if (S.ws) { S.ws.onclose = null; S.ws.close(); }
  S.groups.clear(); S.msgs.clear(); closeModal(); closeSettings(); showAuth(false);
}

// ---------- connection ----------
function connect() {
  status('Connecting…');
  const ws = new WebSocket(SERVER.replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(token()));
  S.ws = ws;
  let opened = false;
  ws.onopen = () => { opened = true; S.retry = 0; };
  ws.onmessage = e => { try { onEvent(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    if (!opened && !S.everReady) { localStorage.removeItem('echoraToken'); return showAuth(false); }
    if (S.voice) leaveVoice(true);
    $('#conn-state').textContent = 'Reconnecting…';
    setTimeout(connect, Math.min(8000, 500 * 2 ** S.retry++));
  };
}
const send = o => S.ws?.readyState === 1 && S.ws.send(JSON.stringify(o));

function putUser(u) { if (u?.id != null) S.users.set(u.id, { ...S.users.get(u.id), ...u }); }
function putGroup(g) { g.members = g.members.map(m => { putUser(m); return m.id; }); S.groups.set(g.id, g); return g; }
function groupOfChannel(ch) { for (const g of S.groups.values()) if (g.channels.some(c => c.id === ch)) return g; }
function rerenderPeople() { renderMembers(); renderSide(); renderUser(); if (!$('#friends').hidden) renderFriends(); }

function onEvent(e) {
  switch (e.t) {
    case 'ready': {
      S.users.clear(); putUser(e.me); S.me = e.me;
      S.groups = new Map(); e.groups.forEach(putGroup);
      S.friends = new Map(e.friends.map(f => { putUser(f.user); return [f.user.id, f.kind]; }));
      S.msgs.clear(); S.everReady = true;
      $('#conn-state').textContent = '';
      $('#auth').hidden = true; $('#app').hidden = false; hideSplash();
      const last = localStorage.lastGroup;
      selectGroup(last && S.groups.has(+last) ? +last : 'home');
      renderUser();
      break;
    }
    case 'me': S.me = e.user; putUser(e.user); renderUser(); break;
    case 'user': putUser(e.user); rerenderPeople(); break;
    case 'friends':
      S.friends = new Map(e.list.map(f => { putUser(f.user); return [f.user.id, f.kind]; }));
      renderRail(); if (S.gid === 'home') { renderSide(); renderFriends(); }
      break;
    case 'group': {
      const had = S.groups.has(e.group.id); putGroup(e.group);
      if (e.select) selectGroup(e.group.id);
      else { renderRail(); if (S.gid === e.group.id || (S.gid === 'home' && isDM(e.group))) { renderSide(); renderMembers(); renderHeader(); } }
      if (!had && isDM(e.group) && !e.select) renderSide();
      break;
    }
    case 'group_gone': {
      const g = S.groups.get(e.group); if (!g) break;
      if (S.voice?.group === e.group) leaveVoice(true);
      S.groups.delete(e.group);
      if (e.kicked) toast(`You were removed from ${g.name}`);
      if (S.gid === e.group) selectGroup('home'); else renderRail();
      break;
    }
    case 'member_join': { const g = S.groups.get(e.group); putUser(e.user); if (g && !g.members.includes(e.user.id)) g.members.push(e.user.id); if (e.group === S.gid) renderMembers(); break; }
    case 'member_leave': { const g = S.groups.get(e.group); if (g) g.members = g.members.filter(m => m !== e.user); if (e.group === S.gid) renderMembers(); break; }
    case 'message': onMessage(e.message); break;
    case 'message_update': {
      const m = e.message, list = S.msgs.get(m.channel); putUser(m.user);
      const i = list?.findIndex(x => x.id === m.id) ?? -1; if (i >= 0) list[i] = m;
      for (const l of S.msgs.values()) for (const x of l) if (x.reply_id === m.id) x.reply = { id: m.id, uid: m.uid, text: m.text.slice(0, 120) || 'Attachment' };
      const el = document.querySelector(`.msg[data-id="${m.id}"]`);
      if (el && m.channel === S.cid) el.replaceWith(msgEl(m, el.classList.contains('first')));
      break;
    }
    case 'message_delete': {
      const list = S.msgs.get(e.channel); if (list) S.msgs.set(e.channel, list.filter(x => x.id !== e.id));
      if (e.channel === S.cid) renderMessages(true);
      break;
    }
    case 'history': {
      e.messages.forEach(m => putUser(m.user));
      const cur = S.msgs.get(e.channel) || [];
      S.msgs.set(e.channel, [...e.messages, ...cur.filter(m => !e.messages.some(x => x.id === m.id))]);
      S.more.set(e.channel, e.more);
      if (e.channel === S.cid) renderMessages(cur.length > 0);
      break;
    }
    case 'search': renderSearch(e); break;
    case 'typing': {
      const map = S.typing.get(e.channel) || new Map(); S.typing.set(e.channel, map);
      clearTimeout(map.get(e.user)); map.set(e.user, setTimeout(() => { map.delete(e.user); renderTyping(); }, 6000));
      renderTyping(); break;
    }
    case 'voice': onVoiceState(e.channel, e.users); break;
    case 'voice_peers': for (const p of e.peers) peer(p); break;
    case 'peer_left': closePeer(e.user); break;
    case 'signal': onSignal(e.from, e.data); break;
    case 'sound': if (!S.deaf) Sfx.play(e.id); flashSpeaker(e.from); break;
    case 'ring': ring(e); break;
    case 'toast': toast(e.text); break;
    case 'error': toast(e.error); break;
  }
}

// ---------- rendering helpers ----------
function initials(n) { return n.split(/[\s_.-]+/).filter(Boolean).slice(0, 3).map(w => w[0].toUpperCase()).join('') || '?'; }
function avatar(u, cls = '', dot = false) {
  const inner = u.avatar ? `<img src="${esc(fileUrl(u.avatar))}" alt="">` : esc((u.name || '?')[0].toUpperCase());
  return `<div class="av ${cls}" data-uid="${u.id}" style="background:${COLORS[(u.color || 0) % COLORS.length]}">${inner}${dot ? `<i class="dot s-${u.status || 'offline'}"></i>` : ''}</div>`;
}
const STATUS_TEXT = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', invisible: 'Invisible', offline: 'Offline' };

function renderRail() {
  const box = $('#rail-groups'); box.innerHTML = '';
  const homeActive = S.gid === 'home' || isDM(S.groups.get(S.gid));
  const dmUnread = [...S.groups.values()].some(g => isDM(g) && g.channels.some(c => S.unread.has(c.id)));
  const pending = [...S.friends.values()].filter(k => k === 'incoming').length;
  const home = $('#rail-home');
  home.classList.toggle('active', homeActive); home.classList.toggle('unread', dmUnread);
  home.querySelector('.badge')?.remove();
  if (pending) home.append(h('span', 'badge', pending));
  for (const g of S.groups.values()) {
    if (isDM(g)) continue;
    const unread = g.channels.some(c => S.unread.has(c.id));
    const el = h('div', `rail-item${g.id === S.gid ? ' active' : ''}${unread ? ' unread' : ''}`, esc(initials(g.name)));
    el.title = g.name; el.onclick = () => selectGroup(g.id);
    box.append(el);
  }
}
$('#rail-home').onclick = () => selectGroup('home');

function selectGroup(gid) {
  closePop();
  if (gid !== 'home' && !S.groups.has(gid)) gid = 'home';
  S.gid = gid; localStorage.lastGroup = gid;
  const g = S.groups.get(gid);
  const home = gid === 'home';
  $('#empty').hidden = true;
  $('#friends').hidden = !home;
  $('#chan-head').hidden = home;
  $('#chat').hidden = home;
  $('#members').hidden = home || isDM(g) || !S.showMembers;
  $('#group-menu').hidden = home || isDM(g);
  $('#toggle-members').hidden = home || isDM(g);
  $('#search-box').hidden = home;
  $('#group-name').textContent = home || isDM(g) ? 'Direct Messages' : g.name;
  if (home) { S.cid = null; renderFriends(); }
  else {
    const saved = +localStorage['lastChan' + gid];
    const ch = g.channels.find(c => c.id === saved && c.kind === 'text') || g.channels.find(c => c.kind === 'text');
    selectChannel(ch?.id);
  }
  showStage(false);
  if (!home && S.groups.size === 0) { $('#empty').hidden = false; $('#chat').hidden = true; }
  renderRail(); renderSide(); renderMembers(); renderHeader();
}

function selectChannel(cid) {
  S.cid = cid; S.unread.delete(cid); if (S.gid !== 'home') localStorage['lastChan' + S.gid] = cid;
  setReply(null);
  showStage(false);
  if (cid != null && !S.msgs.has(cid)) { S.msgs.set(cid, []); send({ t: 'history', channel: cid }); }
  renderHeader(); renderMessages(); renderTyping(); renderSide(); renderRail();
  $('#input').focus();
}

function renderHeader() {
  const g = S.groups.get(S.gid);
  $('#call-btn').hidden = !isDM(g);
  if (S.gid === 'home') { $('#chan-icon').innerHTML = I.friend; $('#chan-name').textContent = 'Friends'; return; }
  if (!$('#stage').hidden && S.voice) return;
  if (isDM(g)) {
    const o = dmOther(g);
    $('#chan-icon').innerHTML = I.at; $('#chan-name').textContent = o.name;
    $('#input').placeholder = `Message @${o.name}`;
  } else {
    const ch = g?.channels.find(c => c.id === S.cid);
    $('#chan-icon').innerHTML = I.hash; $('#chan-name').textContent = ch?.name || '';
    $('#input').placeholder = ch ? `Message #${ch.name}` : '';
  }
}

function renderSide() {
  const box = $('#channels'); box.innerHTML = '';
  if (S.gid === 'home' || isDM(S.groups.get(S.gid))) return renderDMList(box);
  const g = S.groups.get(S.gid); if (!g) return;
  const owner = g.owner === S.me.id;
  for (const kind of ['text', 'voice']) {
    const cat = h('div', 'cat', `<span>${kind === 'text' ? 'Text Channels' : 'Voice Channels'}</span>`);
    if (owner) { const b = h('button', '', '+'); b.title = 'Create channel'; b.onclick = () => channelModal(kind); cat.append(b); }
    box.append(cat);
    for (const c of g.channels.filter(c => c.kind === kind)) {
      const active = kind === 'text' ? c.id === S.cid && $('#stage').hidden : S.voice?.channel === c.id;
      const el = h('div', `chan${active ? ' active' : ''}${S.unread.has(c.id) ? ' unread' : ''}`, (kind === 'text' ? I.hash : I.speaker) + `<span>${esc(c.name)}</span>`);
      el.onclick = () => kind === 'text' ? selectChannel(c.id) : joinVoice(c.id);
      if (owner) el.oncontextmenu = e => { e.preventDefault(); channelMenu(e, c); };
      box.append(el);
      if (kind === 'voice') box.append(voiceUsersEl(g, c.id));
    }
  }
}
function voiceUsersEl(g, ch) {
  const vu = h('div', 'vusers');
  for (const u of g.voice[ch] || []) {
    const m = U(u.id);
    const row = h('div', 'vuser', avatar(m, S.speaking.has(u.id) ? 'speaking' : '') + `<span>${esc(m.name)}</span>` +
      `<span class="ico">${u.video ? '<span class="live cam">CAM</span>' : ''}${u.screen ? '<span class="live">LIVE</span>' : ''}${u.mute ? I.micOff : ''}${u.deaf ? I.headOff : ''}</span>`);
    row.onclick = e => profileCard(e, u.id);
    vu.append(row);
  }
  return vu;
}
function renderDMList(box) {
  const fr = h('div', `chan big${S.gid === 'home' ? ' active' : ''}`, I.friend + '<span>Friends</span>');
  const pending = [...S.friends.values()].filter(k => k === 'incoming').length;
  if (pending) fr.append(h('span', 'badge', pending));
  fr.onclick = () => selectGroup('home'); box.append(fr);
  box.append(h('div', 'cat', '<span>Direct Messages</span>'));
  const dms = [...S.groups.values()].filter(isDM).sort((a, b) => b.id - a.id);
  if (!dms.length) box.append(h('div', 'side-note', 'Message a friend and the chat shows up here.'));
  for (const g of dms) {
    const o = dmOther(g), ch = g.channels.find(c => c.kind === 'text');
    const inCall = Object.values(g.voice).some(v => v.length);
    const el = h('div', `chan dm${S.gid === g.id ? ' active' : ''}${S.unread.has(ch?.id) ? ' unread' : ''}`,
      avatar(o, '', true) + `<span>${esc(o.name)}</span>${inCall ? `<i class="incall">${I.speaker}</i>` : ''}`);
    el.onclick = () => selectGroup(g.id);
    box.append(el);
  }
}

function renderMembers() {
  const g = S.groups.get(S.gid), box = $('#members'); box.innerHTML = '';
  if (!g || isDM(g)) return;
  const ms = g.members.map(U);
  const on = ms.filter(m => m.status !== 'offline'), off = ms.filter(m => m.status === 'offline');
  for (const [title, list, isOn] of [['Online', on, true], ['Offline', off, false]]) {
    if (!list.length) continue;
    box.append(h('div', 'cat', `<span>${title} — ${list.length}</span>`));
    for (const m of list.sort((a, b) => a.name.localeCompare(b.name))) {
      const row = h('div', `mem${isOn ? '' : ' off'}`, avatar(m, '', true) +
        `<div class="mn"><span class="n">${esc(m.name)}${m.id === g.owner ? '<span class="crown" title="Group Owner">👑</span>' : ''}</span>${m.bio && isOn ? `<span class="bio">${esc(m.bio)}</span>` : ''}</div>`);
      row.onclick = e => profileCard(e, m.id);
      box.append(row);
    }
  }
}

function renderUser() {
  if (!S.me) return;
  const me = { ...U(S.me.id), status: S.me.status === 'invisible' ? 'offline' : S.me.status };
  $('#me-av').innerHTML = avatar(me, '', true);
  $('#me-name').textContent = S.me.name;
  $('#me-status').textContent = S.me.bio || STATUS_TEXT[S.me.status] || 'Online';
  $('#btn-mute').innerHTML = S.mute ? I.micOff : I.mic; $('#btn-mute').classList.toggle('off', S.mute);
  $('#btn-deaf').innerHTML = S.deaf ? I.headOff : I.head; $('#btn-deaf').classList.toggle('off', S.deaf);
  $('#st-mute').innerHTML = S.mute ? I.micOff : I.mic; $('#st-mute').classList.toggle('off', S.mute);
  $('#st-deaf').innerHTML = S.deaf ? I.headOff : I.head; $('#st-deaf').classList.toggle('off', S.deaf);
  for (const [k, on] of [['screen', !!S.voice?.screen], ['cam', !!S.voice?.cam]]) {
    $('#vp-' + k).classList.toggle('on', on); $('#st-' + k).classList.toggle('on', on);
  }
}

// ---------- friends page ----------
document.querySelectorAll('.f-tabs button').forEach(b => b.onclick = () => { S.friendTab = b.dataset.tab; renderFriends(); });
function renderFriends() {
  document.querySelectorAll('.f-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === S.friendTab));
  $('.f-title').innerHTML = I.friend + '<b>Friends</b>';
  const box = $('#f-body'); box.innerHTML = '';
  if (S.friendTab === 'add') {
    box.innerHTML = `<div class="f-add"><h3>ADD FRIEND</h3><p>You can add friends with their Echora username.</p>
      <form id="f-form"><input id="f-name" placeholder="Type a username" maxlength="24" autocomplete="off"><button class="btn primary">Send Friend Request</button></form></div>`;
    $('#f-form').onsubmit = e => { e.preventDefault(); const v = $('#f-name').value.trim(); if (v) { send({ t: 'friend_add', name: v }); $('#f-name').value = ''; } };
    return $('#f-name').focus();
  }
  let list = [...S.friends.entries()].map(([id, kind]) => ({ u: U(id), kind }));
  if (S.friendTab === 'online') list = list.filter(x => x.kind === 'friend' && x.u.status !== 'offline');
  if (S.friendTab === 'all') list = list.filter(x => x.kind === 'friend');
  if (S.friendTab === 'pending') list = list.filter(x => x.kind !== 'friend');
  const label = { online: 'ONLINE', all: 'ALL FRIENDS', pending: 'PENDING' }[S.friendTab];
  box.append(h('div', 'f-count', `${label} — ${list.length}`));
  if (!list.length) {
    box.append(h('div', 'f-empty', `<img src="logo.svg" alt=""><p>${S.friendTab === 'pending' ? "There are no pending friend requests." : S.friendTab === 'online' ? "No one's around right now." : "You don't have any friends yet. Add someone with their username!"}</p>`));
    return;
  }
  for (const { u, kind } of list.sort((a, b) => a.u.name.localeCompare(b.u.name))) {
    const sub = kind === 'incoming' ? 'Incoming Friend Request' : kind === 'outgoing' ? 'Outgoing Friend Request' : (u.bio || STATUS_TEXT[u.status]);
    const row = h('div', 'f-row', avatar(u, '', true) + `<div class="fn"><b>${esc(u.name)}</b><span>${esc(sub)}</span></div><div class="f-act"></div>`);
    const act = row.querySelector('.f-act');
    const btn = (icon, title, fn, cls = '') => { const b = h('button', 'round-sm ' + cls, icon); b.title = title; b.onclick = e => { e.stopPropagation(); fn(); }; act.append(b); };
    if (kind === 'friend') { btn(I.chat, 'Message', () => send({ t: 'open_dm', user: u.id })); btn(I.x, 'Remove Friend', () => confirmModal('Remove friend', `Remove ${u.name} from your friends?`, 'Remove', () => send({ t: 'friend_remove', user: u.id })), 'danger'); }
    if (kind === 'incoming') { btn(I.check, 'Accept', () => send({ t: 'friend_accept', user: u.id }), 'ok'); btn(I.x, 'Ignore', () => send({ t: 'friend_remove', user: u.id }), 'danger'); }
    if (kind === 'outgoing') btn(I.x, 'Cancel', () => send({ t: 'friend_remove', user: u.id }), 'danger');
    if (kind === 'friend') row.onclick = () => send({ t: 'open_dm', user: u.id });
    box.append(row);
  }
}

// ---------- messages ----------
function fmtTime(ts) { return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
function fmtDay(ts) {
  const d = new Date(ts), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
const IMG_URL = /^https:\/\/\S+\.(gif|png|jpe?g|webp)(\?\S*)?$/i;
function fmtText(t) {
  return esc(t).replace(/```([\s\S]+?)```/g, '<pre>$1</pre>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, '$1<i>$2</i>')
    .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
    .replace(/\|\|([^|\n]+)\|\|/g, '<span class="spoiler" onclick="this.classList.add(\'show\')">$1</span>')
    .replace(/(^|\n)&gt; ([^\n]*)/g, '$1<span class="quote">$2</span>')
    .replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
    .replace(/(^|\s)@([\w.]+)/g, (m, a, n) => `${a}<span class="mention">@${n}</span>`);
}
function mentionsMe(m) { return S.me && m.uid !== S.me.id && new RegExp(`(^|\\s)@(${S.me.name.replace(/\./g, '\\.')}|everyone)\\b`, 'i').test(m.text); }
const sameRun = (a, b) => a && a.uid === b.uid && b.ts - a.ts < 5 * 60e3 && new Date(a.ts).toDateString() === new Date(b.ts).toDateString() && !b.reply;

function attachHtml(f) {
  const url = esc(fileUrl(f.url));
  if (f.kind === 'image') return `<img class="att" loading="lazy" src="${url}" alt="${esc(f.name)}">`;
  if (f.kind === 'video') return `<video class="att" src="${url}" controls preload="metadata"></video>`;
  if (f.kind === 'audio') return `<div class="filecard">${I.file}<div><a href="${url}" target="_blank" download="${esc(f.name)}">${esc(f.name)}</a><small>${fmtSize(f.size)}</small><audio src="${url}" controls preload="none"></audio></div></div>`;
  return `<div class="filecard">${I.file}<div><a href="${url}" target="_blank" download="${esc(f.name)}">${esc(f.name)}</a><small>${fmtSize(f.size)}</small></div></div>`;
}
function msgEl(m, first) {
  const g = S.groups.get(S.gid), u = U(m.uid);
  const el = h('div', `msg${first ? ' first' : ''}${mentionsMe(m) ? ' mentioned' : ''}`);
  el.dataset.id = m.id;
  const textIsImg = IMG_URL.test(m.text.trim()) && !m.gif;
  let body = (m.text && !textIsImg ? `<div class="text">${fmtText(m.text)}${m.edited ? '<span class="edited">(edited)</span>' : ''}</div>` : '') +
    (m.gif || textIsImg ? `<img class="gif att" loading="lazy" src="${esc(m.gif || m.text.trim())}" alt="GIF">` : '') +
    (m.file ? attachHtml(m.file) : '');
  if (m.reactions?.length) body += '<div class="reacts">' + m.reactions.map(r =>
    `<button class="react${r.users.includes(S.me.id) ? ' mine' : ''}" data-e="${esc(r.emoji)}" title="${esc(r.users.map(x => U(x).name).join(', '))}">${esc(r.emoji)}<b>${r.users.length}</b></button>`).join('') + '</div>';
  const replyHtml = m.reply ? `<div class="replyline">${m.reply.deleted ? '<i>Original message was deleted</i>' : `${avatar(U(m.reply.uid), 'xs')}<b>${esc(U(m.reply.uid).name)}</b><span>${esc(m.reply.text)}</span>`}</div>` : '';
  el.innerHTML = replyHtml + (first
    ? `<div class="row">${avatar(u)}<div class="body"><div class="who"><b class="uname" style="color:${COLORS[(u.color || 0) % COLORS.length]}">${esc(u.name)}</b><time title="${new Date(m.ts).toLocaleString('en-US')}">${fmtDay(m.ts) === 'Today' ? 'Today at ' : fmtDay(m.ts) + ' '}${fmtTime(m.ts)}</time></div>${body}</div></div>`
    : `<div class="row"><div class="gutter">${fmtTime(m.ts)}</div><div class="body">${body}</div></div>`);
  const mine = m.uid === S.me.id, canDel = mine || g?.owner === S.me.id && !isDM(g);
  const tools = h('div', 'tools');
  const tool = (icon, title, fn, cls = '') => { const b = h('button', cls, icon); b.title = title; b.onclick = e => { e.stopPropagation(); fn(e); }; tools.append(b); };
  QUICK.slice(0, 3).forEach(q => tool(q, 'React ' + q, () => send({ t: 'react', id: m.id, emoji: q }), 'q'));
  tool(I.smile, 'Add Reaction', e => reactPicker(e.currentTarget, m.id));
  tool(I.reply, 'Reply', () => setReply(m));
  if (mine && m.text) tool(I.edit, 'Edit', () => startEdit(el, m));
  if (canDel) tool(I.trash, 'Delete', e => e.shiftKey ? send({ t: 'delete', id: m.id }) : confirmModal('Delete Message', 'Are you sure you want to delete this message? (Hold Shift to skip this next time.)', 'Delete', () => send({ t: 'delete', id: m.id })), 'danger');
  el.append(tools);
  el.querySelectorAll('.react').forEach(b => b.onclick = () => send({ t: 'react', id: m.id, emoji: b.dataset.e }));
  el.querySelectorAll('img.att').forEach(i => i.onclick = () => lightbox(i.src));
  el.querySelector('.uname')?.addEventListener('click', e => profileCard(e, m.uid));
  el.querySelector('.row > .av')?.addEventListener('click', e => profileCard(e, m.uid));
  el.querySelector('.replyline')?.addEventListener('click', () => jumpTo(m.reply.id));
  return el;
}
function jumpTo(id) {
  const el = document.querySelector(`.msg[data-id="${id}"]`);
  if (!el) return toast("That message isn't loaded");
  el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600);
}

function renderMessages(keepScroll) {
  const box = $('#messages'), list = S.msgs.get(S.cid) || [];
  const fromBottom = box.scrollHeight - box.scrollTop;
  box.innerHTML = '';
  const g = S.groups.get(S.gid), ch = g?.channels.find(c => c.id === S.cid);
  if (!S.more.get(S.cid) && ch) {
    if (isDM(g)) { const o = dmOther(g); box.append(h('div', 'welcome', `${avatar(o, 'huge')}<h2>${esc(o.name)}</h2><p>This is the beginning of your direct message history with <b>${esc(o.name)}</b>.</p>`)); }
    else box.append(h('div', 'welcome', `<div class="big">${I.hash}</div><h2>Welcome to #${esc(ch.name)}!</h2><p>This is the start of the #${esc(ch.name)} channel.</p>`));
  }
  let prev = null;
  for (const m of list) {
    if (!prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString()) box.append(h('div', 'day', `<span>${fmtDay(m.ts)}</span>`));
    box.append(msgEl(m, !sameRun(prev, m)));
    prev = m;
  }
  box.scrollTop = keepScroll ? box.scrollHeight - fromBottom : box.scrollHeight;
  if (!keepScroll) box.querySelectorAll('img.att,video.att').forEach(i => i.addEventListener('load', () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 500) box.scrollTop = box.scrollHeight; }, { once: true }));
}
$('#messages').addEventListener('scroll', e => {
  const box = e.target, list = S.msgs.get(S.cid);
  if (box.scrollTop < 80 && S.more.get(S.cid) && list?.length && !S.loadingMore) {
    S.loadingMore = true; S.more.set(S.cid, false);
    send({ t: 'history', channel: S.cid, before: list[0].id });
    setTimeout(() => S.loadingMore = false, 400);
  }
});

function onMessage(m) {
  putUser(m.user);
  const list = S.msgs.get(m.channel);
  if (list) list.push(m);
  const map = S.typing.get(m.channel); if (map?.has(m.uid)) { clearTimeout(map.get(m.uid)); map.delete(m.uid); renderTyping(); }
  const g = groupOfChannel(m.channel);
  if (m.channel === S.cid && $('#stage').hidden && S.gid !== 'home') {
    const box = $('#messages'), near = box.scrollHeight - box.scrollTop - box.clientHeight < 150 || m.uid === S.me.id;
    const prev = list[list.length - 2];
    if (prev && new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString()) box.append(h('div', 'day', `<span>${fmtDay(m.ts)}</span>`));
    box.append(msgEl(m, !sameRun(prev, m)));
    if (near) { box.scrollTop = box.scrollHeight; box.lastChild.querySelectorAll('img.att,video.att').forEach(i => i.addEventListener('load', () => box.scrollTop = box.scrollHeight, { once: true })); }
  } else if (m.uid !== S.me.id) {
    S.unread.add(m.channel); renderSide(); renderRail();
  }
  if (m.uid !== S.me.id && S.me.status !== 'dnd') {
    const important = mentionsMe(m) || isDM(g);
    const away = !document.hasFocus() || m.channel !== S.cid;
    if (away && (important || !P.mentionsOnly)) {
      if (P.sounds && !S.deaf) Sfx.play('ping');
      if (P.notif && !document.hasFocus() && important && 'Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(isDM(g) ? m.user.name : `${m.user.name} (#${g?.channels.find(c => c.id === m.channel)?.name}, ${g?.name})`,
          { body: m.text || (m.file ? 'Sent an attachment' : 'Sent a GIF'), icon: 'logo.svg', silent: true });
        n.onclick = () => { window.focus(); selectGroup(g.id); selectChannel(m.channel); };
      }
    }
  }
  updateTitle();
}
function updateTitle() {
  const n = [...S.groups.values()].filter(g => g.channels.some(c => S.unread.has(c.id))).length;
  document.title = n ? `(${n}) Echora` : 'Echora';
}

function renderTyping() {
  const map = S.typing.get(S.cid), box = $('#typing');
  const names = map ? [...map.keys()].map(u => U(u).name) : [];
  box.innerHTML = !names.length ? '' : `<span class="tdots"><i></i><i></i><i></i></span><span>${names.length > 3 ? 'Several people are' :
    names.map(n => `<b>${esc(n)}</b>`).join(names.length === 2 ? ' and ' : ', ') + (names.length > 1 ? ' are' : ' is')} typing…</span>`;
}

// composer
const input = $('#input');
let lastTyping = 0;
input.addEventListener('input', () => {
  input.style.height = 'auto'; input.style.height = Math.min(200, input.scrollHeight) + 'px';
  if (Date.now() - lastTyping > 3000 && input.value.trim()) { lastTyping = Date.now(); send({ t: 'typing', channel: S.cid }); }
});
input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const text = input.value.trim(); if (!text || !S.cid) return;
    send({ t: 'send', channel: S.cid, text, reply: S.replyTo?.id || 0 });
    input.value = ''; input.style.height = 'auto'; lastTyping = 0; setReply(null);
  } else if (e.key === 'ArrowUp' && !input.value) {
    const mine = [...(S.msgs.get(S.cid) || [])].reverse().find(m => m.uid === S.me.id && m.text);
    const el = mine && document.querySelector(`.msg[data-id="${mine.id}"]`);
    if (el) { e.preventDefault(); startEdit(el, mine); }
  } else if (e.key === 'Escape' && S.replyTo) setReply(null);
});
input.addEventListener('paste', e => {
  const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); files.forEach(uploadAndSend); }
});

function setReply(m) {
  S.replyTo = m;
  $('#reply-bar').hidden = !m;
  if (m) { $('#reply-text').innerHTML = `Replying to <b>${esc(U(m.uid).name)}</b>`; input.focus(); }
}
$('#reply-x').onclick = () => setReply(null);

function startEdit(el, m) {
  const body = el.querySelector('.text'); if (!body) return;
  const ta = h('textarea', 'edit-box'); ta.value = m.text; ta.rows = 1;
  const hint = h('div', 'edit-hint', 'escape to <a href="#">cancel</a> • enter to <a href="#">save</a>');
  body.replaceWith(ta); ta.after(hint);
  const size = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }; size();
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  const done = save => {
    const v = ta.value.trim();
    if (save && v && v !== m.text) send({ t: 'edit', id: m.id, text: v });
    el.replaceWith(msgEl(m, el.classList.contains('first'))); input.focus();
  };
  ta.oninput = size;
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(true); } if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
  hint.querySelectorAll('a')[0].onclick = e => { e.preventDefault(); done(false); };
  hint.querySelectorAll('a')[1].onclick = e => { e.preventDefault(); done(true); };
}

// uploads
$('#upload-btn').onclick = () => $('#file-in').click();
$('#file-in').onchange = e => { [...e.target.files].forEach(uploadAndSend); e.target.value = ''; };
async function uploadAndSend(file) {
  if (!S.cid) return;
  const max = S.config.maxUpload || 10485760;
  if (file.size > max) return toast(`${file.name} is over the ${fmtSize(max)} limit`);
  const ch = S.cid, text = input.value.trim(), reply = S.replyTo?.id || 0;
  toast(`Uploading ${file.name}…`);
  try {
    const r = await fetch(SERVER + '/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', headers: { authorization: 'Bearer ' + token() }, body: file });
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    send({ t: 'send', channel: ch, text, file: j, reply });
    if (text) { input.value = ''; input.style.height = 'auto'; }
    setReply(null);
  } catch (err) { toast(err.message || 'Upload failed'); }
}
let dragDepth = 0;
const chatEl = $('#chat');
chatEl.addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) { dragDepth++; $('#drop').hidden = false; } });
chatEl.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop').hidden = true; } });
chatEl.addEventListener('dragover', e => e.preventDefault());
chatEl.addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('#drop').hidden = true; [...e.dataTransfer.files].forEach(uploadAndSend); });

function lightbox(src) {
  const m = $('#modal'); m.innerHTML = `<div class="lightbox"><img src="${esc(src)}" alt=""><a href="${esc(src)}" target="_blank" rel="noopener">Open original</a></div>`;
  m.hidden = false;
}

// search
$('#search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const q = e.target.value.trim(); if (q.length >= 2) send({ t: 'search', group: S.gid, q }); }
  if (e.key === 'Escape') { e.target.value = ''; renderMembers(); $('#members').hidden = !S.showMembers; }
});
function renderSearch(e) {
  const box = $('#members'); box.hidden = false; box.innerHTML = '';
  const head = h('div', 'search-head', `<b>${e.results.length} result${e.results.length === 1 ? '' : 's'}</b> for “${esc(e.q)}”`);
  const x = h('button', 'icon-btn', I.x); x.onclick = () => { $('#search').value = ''; renderMembers(); box.hidden = !S.showMembers; };
  head.append(x); box.append(head);
  const g = S.groups.get(S.gid);
  for (const m of e.results) {
    putUser(m.user);
    const ch = g?.channels.find(c => c.id === m.channel);
    const r = h('div', 'sresult', `<div class="sr-ch"># ${esc(ch?.name || '')}</div><div class="sr-row">${avatar(U(m.uid), 'xs')}<b>${esc(U(m.uid).name)}</b><time>${fmtDay(m.ts)}</time></div><div class="sr-text">${fmtText(m.text)}</div>`);
    r.onclick = () => { if (m.channel !== S.cid) selectChannel(m.channel); setTimeout(() => jumpTo(m.id), 300); };
    box.append(r);
  }
}

// ---------- popovers ----------
function openPop(anchor, el, place = 'above') {
  const pop = $('#pop'); pop.innerHTML = ''; pop.append(el); pop.hidden = false;
  const r = anchor.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  if (place === 'right') {
    pop.style.left = Math.min(innerWidth - pr.width - 8, r.right + 8) + 'px';
    pop.style.top = Math.max(8, Math.min(innerHeight - pr.height - 8, r.top)) + 'px';
  } else if (place === 'left') {
    pop.style.left = Math.max(8, r.left - pr.width - 8) + 'px';
    pop.style.top = Math.max(8, Math.min(innerHeight - pr.height - 8, r.top)) + 'px';
  } else {
    pop.style.left = Math.max(8, Math.min(innerWidth - pr.width - 8, r.right - pr.width)) + 'px';
    pop.style.top = Math.max(8, r.top - pr.height - 8) + 'px';
  }
  S.popAnchor = anchor;
}
function closePop() { $('#pop').hidden = true; S.popAnchor = null; }
document.addEventListener('mousedown', e => { if (!$('#pop').hidden && !$('#pop').contains(e.target) && !S.popAnchor?.contains(e.target)) closePop(); });

$('#gif-btn').onclick = e => {
  if (S.popAnchor === e.currentTarget) return closePop();
  const box = h('div', 'gif-pop'), q = h('input'); q.placeholder = 'Search GIFs'; const grid = h('div', 'gif-grid');
  box.append(q, grid);
  const key = S.config.giphy;
  if (!key) {
    q.placeholder = 'Paste a GIF link (https://…gif)';
    grid.style.columns = 'auto'; grid.innerHTML = '<p class="gif-note">GIF search turns on once the server has a GIPHY API key. You can still paste any GIF link and press Enter.</p>';
    q.onkeydown = ev => { if (ev.key === 'Enter' && /^https:\/\//.test(q.value.trim())) { send({ t: 'send', channel: S.cid, text: '', gif: q.value.trim(), reply: S.replyTo?.id || 0 }); setReply(null); closePop(); } };
  } else {
    box.append(h('div', 'giphy', 'Powered by GIPHY'));
    let tm;
    const load = async () => {
      const term = q.value.trim();
      const url = `https://api.giphy.com/v1/gifs/${term ? 'search' : 'trending'}?api_key=${key}&limit=30&rating=pg-13${term ? '&q=' + encodeURIComponent(term) : ''}`;
      try {
        const j = await (await fetch(url)).json(); grid.innerHTML = '';
        for (const g of j.data) {
          const img = h('img'); img.loading = 'lazy'; img.src = g.images.fixed_width.url;
          img.style.aspectRatio = `${g.images.fixed_width.width}/${g.images.fixed_width.height}`;
          img.onclick = () => { send({ t: 'send', channel: S.cid, text: '', gif: g.images.downsized_medium?.url || g.images.original.url, reply: S.replyTo?.id || 0 }); setReply(null); closePop(); };
          grid.append(img);
        }
      } catch { grid.innerHTML = '<p class="gif-note">Couldn\'t load GIFs.</p>'; }
    };
    q.oninput = () => { clearTimeout(tm); tm = setTimeout(load, 300); };
    load();
  }
  openPop(e.currentTarget, box); q.focus();
};

const EMOJI = '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😛 😜 🤪 😎 🤩 🥳 😏 😒 😔 😢 😭 😤 😡 🤯 😳 🥺 😱 🤔 🤫 🙄 😴 🤮 🤡 💀 👻 👽 🤖 💩 👍 👎 👏 🙌 🙏 💪 🤝 ✌️ 🤞 👌 👀 🧠 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💯 🔥 ✨ ⭐ 🎉 🎊 🎁 🏆 ⚽ 🏀 🎮 🎧 🎵 🍕 🍔 🍟 🌯 🧆 ☕ 🧃 🌙 ☀️ 🌧️ 🚗 🚀 📢 ✅ ❌ ❓ ❗'.split(' ');
function emojiGrid(onPick) {
  const box = h('div', 'emoji-pop');
  for (const em of EMOJI) { const b = h('button', '', em); b.onclick = () => onPick(em); box.append(b); }
  return box;
}
$('#emoji-btn').onclick = e => {
  if (S.popAnchor === e.currentTarget) return closePop();
  openPop(e.currentTarget, emojiGrid(em => { input.setRangeText(em, input.selectionStart, input.selectionEnd, 'end'); input.focus(); }));
};
function reactPicker(anchor, id) { openPop(anchor, emojiGrid(em => { send({ t: 'react', id, emoji: em }); closePop(); }), 'left'); }

function soundboard(e) {
  if (S.popAnchor === e.currentTarget) return closePop();
  const box = h('div', 'sb-pop', '<h4>Soundboard</h4>'), grid = h('div', 'sb-grid');
  for (const [id, [label, em]] of Object.entries(Sfx.board)) {
    const b = h('button', '', `<span class="em">${em}</span>${label}`);
    b.onclick = () => { if (!S.voice) return toast('Join a voice channel to use the soundboard'); send({ t: 'sound', id }); };
    grid.append(b);
  }
  box.append(grid, h('div', 'sb-note', 'Everyone in your voice channel hears it.'));
  openPop(e.currentTarget, box);
}
$('#vp-sound').onclick = soundboard; $('#st-sound').onclick = soundboard;

// status picker
$('#me-box').onclick = e => {
  if (S.popAnchor === e.currentTarget) return closePop();
  const me = U(S.me.id);
  const box = h('div', 'status-pop', `<div class="sp-banner" style="background:${COLORS[me.color % 8]}"></div>${avatar({ ...me, status: S.me.status === 'invisible' ? 'offline' : S.me.status }, 'big', true)}
    <div class="sp-name">${esc(me.name)}</div>${me.bio ? `<div class="sp-bio">${esc(me.bio)}</div>` : ''}<div class="sp-sep"></div>`);
  for (const st of ['online', 'idle', 'dnd', 'invisible']) {
    const b = h('button', 'sp-item' + (S.me.status === st ? ' on' : ''), `<i class="dot s-${st === 'invisible' ? 'offline' : st}"></i><span>${STATUS_TEXT[st]}</span>${st === 'dnd' ? '<small>You will not receive notifications</small>' : st === 'invisible' ? '<small>You will appear offline</small>' : ''}`);
    b.onclick = () => { send({ t: 'update_profile', status: st }); closePop(); };
    box.append(b);
  }
  const ed = h('button', 'sp-item', `${I.edit}<span>Edit Profile</span>`); ed.onclick = () => { closePop(); openSettings('profile'); };
  box.append(h('div', 'sp-sep'), ed);
  openPop(e.currentTarget, box);
};

// profile card for any user
function profileCard(e, uid) {
  e.stopPropagation();
  const u = U(uid), anchor = e.currentTarget, g = S.groups.get(S.gid);
  const kind = S.friends.get(uid);
  const box = h('div', 'profile-pop', `<div class="sp-banner" style="background:${COLORS[(u.color || 0) % 8]}"></div>${avatar(u, 'big', true)}
    <div class="sp-name">${esc(u.name)}</div><div class="sp-status">${STATUS_TEXT[u.status] || ''}</div>${u.bio ? `<div class="sp-sep"></div><h5>ABOUT ME</h5><div class="sp-bio">${esc(u.bio)}</div>` : ''}<div class="pp-actions"></div>`);
  const act = box.querySelector('.pp-actions');
  const btn = (label, fn, cls = '') => { const b = h('button', 'btn small ' + cls, label); b.onclick = () => { closePop(); fn(); }; act.append(b); };
  if (uid !== S.me.id) {
    btn('Message', () => send({ t: 'open_dm', user: uid }), 'primary');
    if (!kind) btn('Add Friend', () => send({ t: 'friend_add', name: u.name }));
    else if (kind === 'incoming') btn('Accept Request', () => send({ t: 'friend_accept', user: uid }), 'green');
    if (g && !isDM(g) && g.owner === S.me.id) {
      btn('Kick', () => confirmModal(`Kick ${u.name}`, `Remove ${u.name} from ${g.name}? They can rejoin with an invite code.`, 'Kick', () => send({ t: 'kick', group: g.id, user: uid })), 'danger');
    }
    if (S.voice?.peers.has(uid)) {
      const v = h('label', 'pp-vol', `USER VOLUME<input type="range" min="0" max="200" value="${+localStorage['vol' + uid] || 100}">`);
      v.querySelector('input').oninput = ev => { localStorage['vol' + uid] = ev.target.value; applyVolumes(); };
      box.append(v);
    }
  } else btn('Edit Profile', () => openSettings('profile'), 'primary');
  openPop(anchor, box, anchor.closest('#members') ? 'left' : 'right');
}

// ---------- modals ----------
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="modal">${html}</div>`; m.hidden = false; return m.firstChild; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' || e.target.closest('.lightbox') && e.target.tagName !== 'A') closeModal(); });
function confirmModal(title, text, ok, fn) {
  const m = modal(`<div class="mb" style="text-align:left"><h2>${esc(title)}</h2><p>${esc(text)}</p></div><div class="mf"><span></span><div><button class="btn link" id="c-no">Cancel</button><button class="btn red" id="c-yes">${esc(ok)}</button></div></div>`);
  m.querySelector('#c-no').onclick = closeModal;
  m.querySelector('#c-yes').onclick = () => { closeModal(); fn(); };
  m.querySelector('#c-yes').focus();
}
function promptModal(title, label, value, ok, fn) {
  const m = modal(`<form class="mb" style="text-align:left"><h2>${esc(title)}</h2><label>${esc(label)}<input id="p-v" maxlength="40" value="${esc(value)}" required></label></form>
    <div class="mf"><span></span><div><button class="btn link" id="p-no">Cancel</button><button class="btn primary" id="p-yes">${esc(ok)}</button></div></div>`);
  const go = () => { const v = m.querySelector('#p-v').value.trim(); if (v) { closeModal(); fn(v); } };
  m.querySelector('form').onsubmit = e => { e.preventDefault(); go(); };
  m.querySelector('#p-yes').onclick = go; m.querySelector('#p-no').onclick = closeModal; m.querySelector('#p-v').select();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#pop').hidden) closePop(); else if (!$('#modal').hidden) closeModal(); else if (!$('#settings').hidden) closeSettings(); }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyM') { e.preventDefault(); toggleMute(); }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyD') { e.preventDefault(); toggleDeaf(); }
  if (P.mode === 'ptt' && e.code === P.pttKey && !e.repeat && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { S.pttDown = true; updateMicGate(); }
});
document.addEventListener('keyup', e => { if (P.mode === 'ptt' && e.code === P.pttKey) { S.pttDown = false; updateMicGate(); } });
window.addEventListener('blur', () => { if (S.pttDown) { S.pttDown = false; updateMicGate(); } });

function addGroupModal() {
  const m = modal(`<div class="mb"><h2>Your group, your space</h2><p>Create a group for your friends or join one with an invite code.</p>
    <button class="opt" id="m-create"><span class="em">🏠</span>Create My Own</button>
    <button class="opt" id="m-join"><span class="em">🔗</span>Join with an Invite Code</button></div>`);
  m.querySelector('#m-create').onclick = () => {
    const n = modal(`<form class="mb"><h2>Create a group</h2><p>Give it a name. You can invite people right after.</p>
      <label>GROUP NAME<input id="m-name" maxlength="40" value="${esc(S.me.name)}'s group" required></label></form>
      <div class="mf"><button class="btn link" id="m-back">Back</button><button class="btn primary" id="m-go">Create</button></div>`);
    const go = () => { const v = n.querySelector('#m-name').value.trim(); if (!v) return; send({ t: 'create_group', name: v }); closeModal(); };
    n.querySelector('form').onsubmit = e => { e.preventDefault(); go(); };
    n.querySelector('#m-go').onclick = go; n.querySelector('#m-back').onclick = addGroupModal;
    n.querySelector('#m-name').select();
  };
  m.querySelector('#m-join').onclick = () => {
    const n = modal(`<form class="mb"><h2>Join a group</h2><p>Enter the invite code a friend sent you.</p>
      <label>INVITE CODE<input id="m-code" maxlength="12" placeholder="e.g. K7QX2MP" required style="text-transform:uppercase"></label></form>
      <div class="mf"><button class="btn link" id="m-back">Back</button><button class="btn primary" id="m-go">Join Group</button></div>`);
    const go = () => { const v = n.querySelector('#m-code').value.trim(); if (!v) return; send({ t: 'join_group', code: v }); closeModal(); };
    n.querySelector('form').onsubmit = e => { e.preventDefault(); go(); };
    n.querySelector('#m-go').onclick = go; n.querySelector('#m-back').onclick = addGroupModal;
    n.querySelector('#m-code').focus();
  };
}
$('#add-group').onclick = addGroupModal; $('#empty-add').onclick = addGroupModal;

function inviteModal(g) {
  const m = modal(`<div class="mb"><h2>Invite friends to ${esc(g.name)}</h2><p>Send them this code. They press + and then "Join with an Invite Code".</p>
    <div class="code-box"><span>${g.code}</span><button class="btn primary" id="m-copy">Copy</button></div></div>`);
  m.querySelector('#m-copy').onclick = async e => { await navigator.clipboard.writeText(g.code); e.target.textContent = 'Copied'; e.target.classList.add('green'); };
}
$('#group-menu').innerHTML = I.chev;
$('#group-head').onclick = e => {
  const g = S.groups.get(S.gid); if (!g || isDM(g)) return;
  if (S.popAnchor === $('#group-head')) return closePop();
  const owner = g.owner === S.me.id;
  const box = h('div', 'menu-pop');
  const item = (label, fn, cls = '') => { const b = h('button', cls, label); b.onclick = () => { closePop(); fn(); }; box.append(b); };
  item('Invite People', () => inviteModal(g), 'accent');
  if (owner) { item('Group Settings', () => openGroupSettings(g)); item('Create Channel', () => channelModal('text')); }
  item('Copy Invite Code', () => { navigator.clipboard.writeText(g.code); toast('Invite code copied'); });
  if (!owner) item('Leave Group', () => confirmModal(`Leave '${g.name}'`, `Are you sure you want to leave ${g.name}? You won't be able to rejoin unless you are re-invited.`, 'Leave Group', () => send({ t: 'leave_group', group: g.id })), 'danger');
  openPop($('#group-head'), box, 'below');
  const r = $('#group-head').getBoundingClientRect(); $('#pop').style.left = r.left + 8 + 'px'; $('#pop').style.top = r.bottom + 4 + 'px';
};

function channelModal(kind) {
  const m = modal(`<form class="mb"><h2>Create Channel</h2><p>&nbsp;</p>
    <div class="kinds"><label><input type="radio" name="k" value="text" ${kind === 'text' ? 'checked' : ''}># Text</label><label><input type="radio" name="k" value="voice" ${kind === 'voice' ? 'checked' : ''}>🔊 Voice</label></div>
    <label>CHANNEL NAME<input id="m-name" maxlength="32" required placeholder="new-channel"></label></form>
    <div class="mf"><button class="btn link" id="m-x">Cancel</button><button class="btn primary" id="m-go">Create Channel</button></div>`);
  const go = () => { const v = m.querySelector('#m-name').value.trim(); if (!v) return; send({ t: 'create_channel', group: S.gid, name: v, kind: m.querySelector('input[name=k]:checked').value }); closeModal(); };
  m.querySelector('form').onsubmit = e => { e.preventDefault(); go(); };
  m.querySelector('#m-go').onclick = go; m.querySelector('#m-x').onclick = closeModal; m.querySelector('#m-name').focus();
}
function channelMenu(e, c) {
  const box = h('div', 'menu-pop');
  const item = (label, fn, cls = '') => { const b = h('button', cls, label); b.onclick = () => { closePop(); fn(); }; box.append(b); };
  item('Rename Channel', () => promptModal('Rename Channel', 'CHANNEL NAME', c.name, 'Save', v => send({ t: 'update_channel', channel: c.id, name: v })));
  item('Delete Channel', () => confirmModal('Delete Channel', `Delete #${c.name}? Its messages will be gone for everyone. This can't be undone.`, 'Delete Channel', () => send({ t: 'delete_channel', channel: c.id })), 'danger');
  openPop(e.currentTarget, box, 'right');
}

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2800); }

$('#toggle-members').innerHTML = I.users;
$('#toggle-members').onclick = () => { S.showMembers = !S.showMembers; localStorage.members = S.showMembers ? '1' : '0'; $('#members').hidden = !S.showMembers || S.gid === 'home'; if (S.showMembers) renderMembers(); };
$('#call-btn').innerHTML = I.phone;
$('#call-btn').onclick = () => { const g = S.groups.get(S.gid); const vc = g?.channels.find(c => c.kind === 'voice'); if (vc) joinVoice(vc.id); };

// incoming DM call
let ringTimer;
function ring(e) {
  if (S.voice?.channel === e.channel || S.me.status === 'dnd') return;
  const u = e.from; putUser(u);
  const m = modal(`<div class="mb ringing">${avatar(U(u.id), 'huge pulse')}<h2>${esc(u.name)}</h2><p>Incoming call…</p>
    <div class="ring-btns"><button class="round red" id="r-no" title="Decline">${I.hang}</button><button class="round green" id="r-yes" title="Accept">${I.phone}</button></div></div>`);
  let n = 0; clearInterval(ringTimer);
  const tone = () => { if (!S.deaf) Sfx.play('ring'); if (++n > 10) stop(); };
  const stop = () => { clearInterval(ringTimer); if ($('#modal').contains(m)) closeModal(); };
  tone(); ringTimer = setInterval(tone, 2600);
  m.querySelector('#r-no').onclick = stop;
  m.querySelector('#r-yes').onclick = () => { stop(); selectGroup(e.group); joinVoice(e.channel); };
}

// ---------- voice ----------
function audioConstraints() {
  return { deviceId: P.mic ? { exact: P.mic } : undefined, echoCancellation: P.ec, noiseSuppression: P.ns, autoGainControl: P.agc };
}
async function joinVoice(ch) {
  if (S.voice?.channel === ch) return showStage(true);
  if (S.voice) leaveVoice();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints() }); }
  catch { toast('No microphone access, you joined muted'); stream = new MediaStream(); S.mute = true; }
  const g = groupOfChannel(ch);
  S.voice = { channel: ch, group: g?.id, stream, peers: new Map(), screen: null, cam: null };
  updateMicGate(); watchSpeaking(S.me.id, stream);
  send({ t: 'voice_join', channel: ch, mute: S.mute, deaf: S.deaf });
  Sfx.play('join');
  $('#voice-panel').hidden = false;
  $('#vp-chan').textContent = isDM(g) ? `@${dmOther(g).name}` : `${g.channels.find(c => c.id === ch).name} / ${g.name}`;
  if (S.gid !== g.id) selectGroup(g.id);
  showStage(true); renderUser();
}

function leaveVoice(quiet) {
  if (!S.voice) return;
  if (!quiet) send({ t: 'voice_leave' });
  stopScreen(true); stopCam(true);
  for (const uid of [...S.voice.peers.keys()]) closePeer(uid, true);
  S.voice.stream.getTracks().forEach(t => t.stop());
  unwatchSpeaking(S.me.id);
  S.voice = null; Sfx.play('leave');
  $('#voice-panel').hidden = true;
  showStage(false); renderSide(); renderUser();
}
$('#vp-leave').innerHTML = I.hang; $('#st-leave').innerHTML = I.hang;
$('#vp-leave').onclick = () => leaveVoice(); $('#st-leave').onclick = () => leaveVoice();
$('#vp-open').innerHTML = I.expand; $('#vp-open').onclick = () => { if (S.voice) { selectGroup(S.voice.group); showStage(true); } };
$('#vp-screen').innerHTML = I.screen; $('#st-screen').innerHTML = I.screen; $('#vp-sound').innerHTML = I.sound; $('#st-sound').innerHTML = I.sound;
$('#vp-cam').innerHTML = I.cam; $('#st-cam').innerHTML = I.cam;
$('#vp-screen').onclick = $('#st-screen').onclick = () => S.voice?.screen ? stopScreen() : startScreen();
$('#vp-cam').onclick = $('#st-cam').onclick = () => S.voice?.cam ? stopCam() : startCam();

function showStage(on) {
  on = on && !!S.voice && S.voice.group === S.gid;
  $('#stage').hidden = !on; $('#chat').hidden = on || S.gid === 'home';
  if (on) {
    const g = groupOfChannel(S.voice.channel), ch = g.channels.find(c => c.id === S.voice.channel);
    $('#chan-icon').innerHTML = isDM(g) ? I.at : I.speaker; $('#chan-name').textContent = isDM(g) ? dmOther(g).name : ch.name;
    renderTiles();
  } else renderHeader();
  renderSide();
}

function sendFlags() { if (S.voice) send({ t: 'vflags', mute: S.mute, deaf: S.deaf, screen: !!S.voice.screen, video: !!S.voice.cam }); }
function updateMicGate() {
  const open = !S.mute && !S.deaf && (P.mode === 'ptt' ? S.pttDown : S.vadOpen);
  S.voice?.stream.getAudioTracks().forEach(t => t.enabled = open);
  applyVolumes();
  localStorage.mute = S.mute ? '1' : '0'; localStorage.deaf = S.deaf ? '1' : '0';
}
function applyVolumes() {
  document.querySelectorAll('audio.remote').forEach(a => {
    a.muted = S.deaf;
    a.volume = Math.min(1, (P.outVol / 100) * ((+localStorage['vol' + a.dataset.uid] || 100) / 100));
  });
}
function toggleMute() {
  if (S.deaf) { S.deaf = false; S.mute = false; } else S.mute = !S.mute;
  Sfx.play(S.mute ? 'mute' : 'unmute'); updateMicGate(); sendFlags(); renderUser();
}
function toggleDeaf() { S.deaf = !S.deaf; if (!S.deaf) S.mute = false; Sfx.play(S.deaf ? 'mute' : 'unmute'); updateMicGate(); sendFlags(); renderUser(); }
$('#btn-mute').onclick = $('#st-mute').onclick = toggleMute;
$('#btn-deaf').onclick = $('#st-deaf').onclick = toggleDeaf;

function applyOutput() {
  document.querySelectorAll('audio.remote').forEach(a => a.setSinkId?.(P.out || '').catch(() => { }));
}

const sig = (to, data) => send({ t: 'signal', to, data });

function peer(uid) {
  let p = S.voice.peers.get(uid); if (p) return p;
  const pc = new RTCPeerConnection(RTC_CFG);
  p = { pc, polite: S.me.id < uid, makingOffer: false, ignoreOffer: false, senders: { screen: [], cam: [] }, audios: [], kinds: {}, video: {} };
  S.voice.peers.set(uid, p);
  S.voice.stream.getTracks().forEach(t => pc.addTrack(t, S.voice.stream));
  if (!S.voice.stream.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' }); // listen-only (no mic)
  for (const k of ['screen', 'cam']) if (S.voice[k]) { sig(uid, { stream: S.voice[k].id, kind: k }); addTracks(p, k); }
  pc.onnegotiationneeded = async () => {
    try { p.makingOffer = true; await pc.setLocalDescription(); sig(uid, { sdp: pc.localDescription }); }
    catch (e) { console.warn(e); } finally { p.makingOffer = false; }
  };
  pc.onicecandidate = e => { if (e.candidate) sig(uid, { ice: e.candidate }); };
  pc.ontrack = e => {
    const st = e.streams[0] || new MediaStream([e.track]);
    const kind = p.kinds[st.id];
    if (e.track.kind === 'video') { p.video[kind || 'screen'] = st; e.track.onunmute = renderTiles; renderTiles(); return; }
    if (p.audios.some(a => a.srcObject === st)) return;
    const a = new Audio(); a.className = 'remote'; a.dataset.uid = uid; a.autoplay = true; a.srcObject = st;
    if (P.out) a.setSinkId?.(P.out).catch(() => { });
    document.body.append(a); p.audios.push(a); applyVolumes();
    if (!kind) watchSpeaking(uid, st);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') pc.restartIce?.();
    $('#vp-state').textContent = [...S.voice?.peers.values() || []].some(x => x.pc.connectionState === 'connecting') ? 'Connecting…' : 'Voice Connected';
  };
  return p;
}

async function onSignal(from, d) {
  if (!S.voice) return;
  const p = peer(from), pc = p.pc;
  try {
    if (d.stream !== undefined) { p.kinds[d.stream] = d.kind; return; }
    if (d.sdp) {
      const collision = d.sdp.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(d.sdp);
      if (d.sdp.type === 'offer') { await pc.setLocalDescription(); sig(from, { sdp: pc.localDescription }); }
    } else if (d.ice) {
      try { await pc.addIceCandidate(d.ice); } catch (e) { if (!p.ignoreOffer) console.warn(e); }
    }
  } catch (e) { console.warn('signal', e); }
}

function closePeer(uid, quiet) {
  const p = S.voice?.peers.get(uid); if (!p) return;
  p.pc.close(); p.audios.forEach(a => a.remove()); unwatchSpeaking(uid);
  S.voice.peers.delete(uid);
  if (!quiet) renderTiles();
}

function onVoiceState(ch, users) {
  const g = groupOfChannel(ch); if (!g) return;
  const before = (g.voice[ch] || []).map(u => u.id);
  g.voice[ch] = users;
  if (S.voice?.channel === ch) {
    const now = users.map(u => u.id);
    if (now.some(id => !before.includes(id) && id !== S.me.id)) Sfx.play('peer_join');
    if (before.some(id => !now.includes(id) && id !== S.me.id)) Sfx.play('peer_leave');
    for (const u of users) {
      const p = S.voice.peers.get(u.id);
      if (p) { if (!u.screen) delete p.video.screen; if (!u.video) delete p.video.cam; }
    }
    renderTiles();
  }
  if (g.id === S.gid || (S.gid === 'home' && isDM(g)) || isDM(S.groups.get(S.gid))) renderSide();
}

function addTracks(p, k) {
  for (const t of S.voice[k].getTracks()) {
    const s = p.pc.addTrack(t, S.voice[k]); p.senders[k].push(s);
    if (t.kind === 'video') {
      const prm = s.getParameters(); prm.encodings = prm.encodings?.length ? prm.encodings : [{}];
      prm.encodings[0].maxBitrate = k === 'screen' ? 4_500_000 : 1_500_000; prm.encodings[0].maxFramerate = k === 'screen' ? 60 : 30;
      s.setParameters(prm).catch(() => { });
    }
  }
}
function startStream(k, st) {
  S.voice[k] = st;
  st.getVideoTracks()[0].onended = () => k === 'screen' ? stopScreen() : stopCam();
  for (const [uid, p] of S.voice.peers) { sig(uid, { stream: st.id, kind: k }); addTracks(p, k); }
  sendFlags(); renderTiles(); renderUser();
}
function stopStream(k, quiet) {
  const st = S.voice?.[k]; if (!st) return;
  st.getTracks().forEach(t => t.stop());
  for (const p of S.voice.peers.values()) { p.senders[k].forEach(s => { try { p.pc.removeTrack(s); } catch { } }); p.senders[k] = []; }
  S.voice[k] = null;
  if (!quiet) { sendFlags(); renderTiles(); renderUser(); }
}
async function startScreen() {
  if (!S.voice) return;
  try {
    const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60 }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
    st.getVideoTracks()[0].contentHint = 'detail';
    startStream('screen', st);
  } catch { }
}
async function startCam() {
  if (!S.voice) return;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { deviceId: P.cam ? { exact: P.cam } : undefined, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    startStream('cam', st);
  } catch { toast("Couldn't start your camera"); }
}
const stopScreen = q => stopStream('screen', q), stopCam = q => stopStream('cam', q);

const videoEls = new Map();
function videoFor(key, stream, mirror) {
  let v = videoEls.get(key);
  if (!v) { v = h('video'); v.autoplay = true; v.muted = true; v.playsInline = true; v.ondblclick = () => v.requestFullscreen?.(); videoEls.set(key, v); }
  if (v.srcObject !== stream) v.srcObject = stream;
  v.classList.toggle('mirror', !!mirror);
  return v;
}
function renderTiles() {
  if (!S.voice || $('#stage').hidden) return;
  const box = $('#tiles'), g = groupOfChannel(S.voice.channel), users = g?.voice[S.voice.channel] || [];
  box.innerHTML = '';
  const used = new Set();
  for (const u of users) {
    const m = U(u.id), self = u.id === S.me.id, p = S.voice.peers.get(u.id);
    const shot = self ? S.voice.screen : (u.screen ? p?.video.screen : null);
    const cam = self ? S.voice.cam : (u.video ? p?.video.cam : null);
    if (shot) {
      const t = h('div', 'tile screen'), v = videoFor(u.id + 's', shot); used.add(u.id + 's');
      t.append(v, h('div', 'tag', `<span class="live">LIVE</span>${esc(m.name)}`)); box.prepend(t); v.play?.().catch(() => { });
    }
    const t = h('div', `tile${S.speaking.has(u.id) ? ' speaking' : ''}`);
    t.dataset.tile = u.id;
    if (cam) { const v = videoFor(u.id + 'c', cam, self); used.add(u.id + 'c'); t.append(v); v.play?.().catch(() => { }); }
    else t.innerHTML = avatar(m);
    t.append(h('div', 'tag', `${u.mute || u.deaf ? I.micOff : ''}${esc(m.name)}`));
    t.onclick = e => { if (!self) profileCard(e, u.id); };
    box.append(t);
  }
  for (const [k, v] of videoEls) if (!used.has(k)) { v.srcObject = null; videoEls.delete(k); }
}

// speaking detection + voice activity gate
let actx; const meters = new Map();
function watchSpeaking(uid, stream) {
  if (!stream.getAudioTracks().length) return;
  actx = actx || new AudioContext(); if (actx.state === 'suspended') actx.resume();
  unwatchSpeaking(uid);
  // for my own mic, analyse a clone so the gate can switch the real track off without blinding the meter
  const src = actx.createMediaStreamSource(uid === S.me?.id ? new MediaStream(stream.getAudioTracks().map(t => t.clone())) : stream);
  const an = actx.createAnalyser(); an.fftSize = 512; src.connect(an);
  meters.set(uid, { src, an, buf: new Float32Array(an.fftSize), hold: 0, gate: 0 });
}
function unwatchSpeaking(uid) {
  const m = meters.get(uid);
  if (m) { m.src.disconnect(); m.src.mediaStream?.getTracks?.().forEach(t => uid === S.me?.id && t.stop()); meters.delete(uid); }
  setSpeaking(uid, false);
}
function setSpeaking(uid, on) {
  if (S.speaking.has(uid) === on) return;
  on ? S.speaking.add(uid) : S.speaking.delete(uid);
  document.querySelectorAll(`.vuser .av[data-uid="${uid}"]`).forEach(a => a.classList.toggle('speaking', on));
  document.querySelector(`.tile[data-tile="${uid}"]`)?.classList.toggle('speaking', on);
}
function flashSpeaker(uid) { setSpeaking(uid, true); const m = meters.get(uid); if (m) m.hold = Date.now() + 900; else setTimeout(() => setSpeaking(uid, false), 900); }
function level(m) { m.an.getFloatTimeDomainData(m.buf); let s = 0; for (const x of m.buf) s += x * x; return Math.sqrt(s / m.buf.length); }
setInterval(() => {
  for (const [uid, m] of meters) {
    const lv = level(m), mine = uid === S.me?.id;
    if (mine) {
      // voice activity: manual sensitivity (0 = always open, rely on noise suppression)
      const th = P.sens > 0 ? P.sens : 0;
      if (lv > th) m.gate = Date.now() + 350;
      const open = th === 0 || Date.now() < m.gate;
      if (open !== S.vadOpen) { S.vadOpen = open; updateMicGate(); }
      const talking = lv > 0.02 && !S.mute && !S.deaf && (P.mode === 'ptt' ? S.pttDown : open);
      if (talking) m.hold = Date.now() + 250;
    } else if (lv > 0.02) m.hold = Date.now() + 250;
    setSpeaking(uid, Date.now() < m.hold);
  }
}, 60);

boot();
