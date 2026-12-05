// Full-screen settings: user settings (account, profile, privacy, voice & video,
// notifications, appearance, keybinds, advanced) and group settings for owners.
const KEY_NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ControlLeft: 'Left Ctrl', AltLeft: 'Left Alt', CapsLock: 'Caps Lock', Backquote: '`' };
const keyName = c => KEY_NAMES[c] || c.replace(/^Key|^Digit/, '');

function closeSettings() {
  const s = $('#settings'); if (s.hidden) return;
  s.classList.add('out');
  setTimeout(() => { s.hidden = true; s.classList.remove('out'); s.innerHTML = ''; stopMicTest(); }, 180);
}
function settingsShell(sections, active, render, title) {
  const s = $('#settings'); s.hidden = false;
  s.innerHTML = `<div class="st-side"><nav></nav></div><div class="st-main"><div class="st-content"></div>
    <div class="st-close"><button class="icon-btn" title="Close (Esc)">${I.x}</button><span>ESC</span></div></div>`;
  const nav = s.querySelector('nav');
  const show = id => {
    stopMicTest();
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.id === id));
    const c = s.querySelector('.st-content'); c.innerHTML = ''; c.scrollTop = 0;
    render(id, c);
  };
  for (const sec of sections) {
    if (sec.head) { nav.append(h('div', 'st-head', esc(sec.head))); continue; }
    if (sec.sep) { nav.append(h('div', 'st-sep')); continue; }
    const b = h('button', sec.cls || '', esc(sec.label)); b.dataset.id = sec.id;
    b.onclick = () => sec.action ? sec.action() : show(sec.id);
    nav.append(b);
  }
  s.querySelector('.st-close button').onclick = closeSettings;
  show(active);
}

// ---------- user settings ----------
function openSettings(tab = 'account') {
  closePop();
  settingsShell([
    { head: 'User Settings' }, { id: 'account', label: 'My Account' }, { id: 'profile', label: 'Profiles' }, { id: 'privacy', label: 'Privacy & Safety' },
    { sep: 1 }, { head: 'App Settings' }, { id: 'voice', label: 'Voice & Video' }, { id: 'notif', label: 'Notifications' },
    { id: 'appearance', label: 'Appearance' }, { id: 'keybinds', label: 'Keybinds' }, { id: 'advanced', label: 'Advanced' },
    { sep: 1 }, { id: 'about', label: 'About Echora' },
    { sep: 1 }, { id: 'logout', label: 'Log Out', cls: 'danger', action: () => confirmModal('Log Out', 'Are you sure you want to log out?', 'Log Out', logout) },
  ], tab, renderUserSetting);
}
$('#btn-settings').innerHTML = I.gear;
$('#btn-settings').onclick = () => openSettings();

function toggleRow(label, desc, val, onChange) {
  const r = h('label', 'st-toggle', `<div><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div><input type="checkbox" ${val ? 'checked' : ''}><i class="sw"></i>`);
  r.querySelector('input').onchange = e => onChange(e.target.checked);
  return r;
}

function renderUserSetting(id, c) {
  const me = U(S.me.id);
  switch (id) {
    case 'account': {
      c.innerHTML = `<h1>My Account</h1>
        <div class="acct-card"><div class="sp-banner" style="background:${COLORS[me.color % 8]}"></div>
          <div class="acct-top">${avatar({ ...me, status: S.me.status === 'invisible' ? 'offline' : S.me.status }, 'big', true)}<b>${esc(me.name)}</b><button class="btn primary small" id="a-edit">Edit User Profile</button></div>
          <div class="acct-box"><div class="acct-field"><small>USERNAME</small><span>${esc(me.name)}</span></div>
          <div class="acct-field"><small>ACCOUNT ID</small><span>${me.id}</span></div></div></div>
        <div class="st-sep big"></div>
        <h2>Password and Authentication</h2>
        <form id="pw-form" class="st-form"><label>CURRENT PASSWORD<input type="password" id="pw-old" autocomplete="current-password" required></label>
        <label>NEW PASSWORD<input type="password" id="pw-new" autocomplete="new-password" minlength="8" required></label>
        <label>CONFIRM NEW PASSWORD<input type="password" id="pw-new2" autocomplete="new-password" minlength="8" required></label>
        <div class="err" id="pw-err"></div><button class="btn primary">Change Password</button></form>
        <p class="st-note">Changing your password signs you out everywhere else.</p>`;
      c.querySelector('#a-edit').onclick = () => openSettings('profile');
      c.querySelector('#pw-form').onsubmit = async e => {
        e.preventDefault();
        const err = c.querySelector('#pw-err'); err.textContent = '';
        if (c.querySelector('#pw-new').value !== c.querySelector('#pw-new2').value) return err.textContent = "New passwords don't match";
        try { await api('/api/password', { old: c.querySelector('#pw-old').value, new: c.querySelector('#pw-new').value }); e.target.reset(); toast('Password changed'); }
        catch (x) { err.textContent = x.message; }
      };
      break;
    }
    case 'profile': {
      let draft = { avatar: me.avatar || '', bio: me.bio || '', color: me.color || 0 };
      c.innerHTML = `<h1>Profiles</h1><div class="prof-grid"><div class="st-form">
        <label>AVATAR</label><div class="row-btns"><button class="btn primary small" id="p-up">Change Avatar</button><button class="btn link small" id="p-rm">Remove Avatar</button><input type="file" id="p-file" accept="image/*" hidden></div>
        <label>PROFILE COLOR</label><div class="swatches"></div>
        <label>ABOUT ME<textarea id="p-bio" maxlength="190" rows="4" placeholder="Tell people a bit about yourself"></textarea></label>
        <small class="st-note" id="p-count"></small>
        <div class="row-btns"><button class="btn primary" id="p-save">Save Changes</button></div></div>
        <div><label class="lbl">PREVIEW</label><div class="profile-pop preview" id="p-prev"></div></div></div>`;
      const prev = () => {
        const u = { ...me, ...draft, status: S.me.status === 'invisible' ? 'offline' : S.me.status };
        c.querySelector('#p-prev').innerHTML = `<div class="sp-banner" style="background:${COLORS[u.color % 8]}"></div>${avatar(u, 'big', true)}<div class="sp-name">${esc(u.name)}</div>${u.bio ? `<div class="sp-sep"></div><h5>ABOUT ME</h5><div class="sp-bio">${esc(u.bio)}</div>` : ''}`;
        c.querySelector('#p-count').textContent = `${draft.bio.length}/190`;
      };
      const sw = c.querySelector('.swatches');
      COLORS.forEach((col, i) => { const b = h('button', 'swatch' + (i === draft.color ? ' on' : '')); b.style.background = col; b.onclick = () => { draft.color = i; sw.querySelectorAll('.swatch').forEach((x, j) => x.classList.toggle('on', j === i)); prev(); }; sw.append(b); });
      const bio = c.querySelector('#p-bio'); bio.value = draft.bio; bio.oninput = () => { draft.bio = bio.value; prev(); };
      c.querySelector('#p-up').onclick = () => c.querySelector('#p-file').click();
      c.querySelector('#p-rm').onclick = () => { draft.avatar = ''; prev(); };
      c.querySelector('#p-file').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 4 * 1048576) return toast('Avatars can be up to 4 MB');
        try {
          const small = await shrinkImage(f, 256);
          const r = await fetch(SERVER + '/api/upload?name=avatar.' + (small.type === 'image/gif' ? 'gif' : 'png'), { method: 'POST', headers: { authorization: 'Bearer ' + token() }, body: small });
          const j = await r.json(); if (!r.ok) throw new Error(j.error);
          draft.avatar = j.url; prev();
        } catch (x) { toast(x.message || 'Upload failed'); }
      };
      c.querySelector('#p-save').onclick = () => { send({ t: 'update_profile', ...draft }); toast('Profile saved'); };
      prev();
      break;
    }
    case 'privacy': {
      c.innerHTML = `<h1>Privacy & Safety</h1>
        <div class="info-card"><b>🔒 How Echora protects you</b><ul>
        <li>Every connection to the server is encrypted with TLS when the server runs on HTTPS.</li>
        <li>Calls, video and screen shares go directly between people (peer to peer) and are always encrypted with DTLS-SRTP. The server never hears your call.</li>
        <li>Passwords are stored only as Argon2id hashes. Nobody, including the server owner, can read them.</li>
        <li>Login attempts are rate-limited, and uploads that could run code (HTML, SVG, EXE…) are only served as downloads.</li>
        <li>Echora is open source, so anyone can check this for themselves.</li></ul></div>
        <h2>Devices</h2><p class="st-note">Signed in somewhere you don't recognise? Sign out of every other device.</p>
        <button class="btn red" id="pv-all">Log Out All Other Devices</button>
        <div class="st-sep big"></div><h2>Direct Messages</h2>
        <p class="st-note">Only your friends and people who share a group with you can message you.</p>`;
      c.querySelector('#pv-all').onclick = async () => { try { const j = await api('/api/logout_all'); toast(`Signed out of ${j.removed} other session${j.removed === 1 ? '' : 's'}`); } catch (x) { toast(x.message); } };
      break;
    }
    case 'voice': renderVoiceSettings(c); break;
    case 'notif': {
      c.innerHTML = '<h1>Notifications</h1>';
      c.append(
        toggleRow('Enable Desktop Notifications', 'Show a popup for DMs and mentions when Echora is in the background.', P.notif, async v => {
          P.notif = v; savePrefs();
          if (v && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
        }),
        toggleRow('Message Sounds', 'Play a sound for new messages.', P.sounds, v => { P.sounds = v; savePrefs(); }),
        toggleRow('Only Mentions and DMs', 'Stay quiet for regular group messages.', P.mentionsOnly, v => { P.mentionsOnly = v; savePrefs(); }),
      );
      const vol = h('label', 'st-form', `<b class="lbl">SOUNDBOARD VOLUME</b><input type="range" class="range" min="0" max="100" value="${+localStorage.sbVol || 60}">`);
      vol.querySelector('input').oninput = e => localStorage.sbVol = e.target.value;
      vol.querySelector('input').onchange = () => Sfx.play('ding');
      c.append(vol, h('p', 'st-note', 'Do Not Disturb (click your avatar at the bottom left) silences everything.'));
      break;
    }
    case 'appearance': {
      c.innerHTML = `<h1>Appearance</h1><h2>Theme</h2><div class="themes"></div><h2>Chat Font Scaling</h2>
        <input type="range" class="range" min="12" max="20" step="1" value="${P.fontSize}" id="ap-fs"><div class="ticks"><span>12px</span><span>15px</span><span>20px</span></div>`;
      const th = c.querySelector('.themes');
      for (const [k, label] of [['dark', 'Dark'], ['midnight', 'Midnight'], ['light', 'Light']]) {
        const b = h('button', 'theme t-' + k + (P.theme === k ? ' on' : ''), `<i></i><span>${label}</span>`);
        b.onclick = () => { P.theme = k; savePrefs(); th.querySelectorAll('.theme').forEach(x => x.classList.toggle('on', x === b)); };
        th.append(b);
      }
      c.querySelector('#ap-fs').oninput = e => { P.fontSize = +e.target.value; savePrefs(); };
      c.append(toggleRow('Compact Mode', 'Fit more messages on screen.', P.compact, v => { P.compact = v; savePrefs(); }));
      break;
    }
    case 'keybinds': {
      c.innerHTML = `<h1>Keybinds</h1><table class="kb"><tr><th>ACTION</th><th>KEYBIND</th></tr>
        <tr><td>Toggle Mute</td><td><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>M</kbd></td></tr>
        <tr><td>Toggle Deafen</td><td><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>D</kbd></td></tr>
        <tr><td>Push to Talk</td><td><kbd>${esc(keyName(P.pttKey))}</kbd> ${P.mode === 'ptt' ? '' : '<small>(turn on in Voice & Video)</small>'}</td></tr>
        <tr><td>Edit your last message</td><td><kbd>↑</kbd></td></tr>
        <tr><td>New line in a message</td><td><kbd>Shift</kbd><kbd>Enter</kbd></td></tr>
        <tr><td>Close popups / settings</td><td><kbd>Esc</kbd></td></tr>
        <tr><td>Delete without asking</td><td><kbd>Shift</kbd> + click 🗑</td></tr></table>`;
      break;
    }
    case 'advanced': {
      c.innerHTML = `<h1>Advanced</h1><form class="st-form" id="adv"><label>SERVER ADDRESS<input id="adv-s" value="${esc(SERVER)}"></label>
        <p class="st-note">Echora is open source: anyone can run their own server. Point the app at a different one here. Changing it logs you out.</p>
        <div class="row-btns"><button class="btn primary">Save & Reload</button><button type="button" class="btn link" id="adv-reset">Reset to default</button></div></form>`;
      c.querySelector('#adv').onsubmit = e => {
        e.preventDefault();
        const v = c.querySelector('#adv-s').value.trim().replace(/\/$/, '');
        if (v && v !== SERVER) { localStorage.echoraServer = v; localStorage.removeItem('echoraToken'); location.reload(); }
      };
      c.querySelector('#adv-reset').onclick = () => { localStorage.removeItem('echoraServer'); localStorage.removeItem('echoraToken'); location.reload(); };
      break;
    }
    case 'about': {
      c.innerHTML = `<h1>About Echora</h1><div class="about"><img src="logo.svg" alt=""><div><h2>Echora ${esc(S.config.version || '')}</h2>
        <p>Fast, light voice and chat for groups. Free and open source under the MIT license.</p>
        <p><a href="https://github.com/Adamgsvs/echora" target="_blank" rel="noopener">Source code on GitHub</a></p>
        <p class="st-note">${IS_DESKTOP ? 'Desktop app' : 'Web app'} • Server: ${esc(SERVER)}</p></div></div>`;
      break;
    }
  }
}

async function shrinkImage(file, max) {
  if (file.type === 'image/gif') return file;
  const img = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const side = Math.min(img.width, img.height); // square crop from the centre
  const cv = document.createElement('canvas'); cv.width = cv.height = Math.round(side * s);
  cv.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, cv.width, cv.height);
  return await new Promise(r => cv.toBlob(r, 'image/png'));
}

// ---------- voice & video ----------
let micTest = null;
function stopMicTest() { if (micTest) { clearInterval(micTest.timer); micTest.stream.getTracks().forEach(t => t.stop()); micTest.ctx.close(); micTest = null; } }
async function renderVoiceSettings(c) {
  let devs = [];
  try { devs = await navigator.mediaDevices.enumerateDevices(); } catch { }
  const opts = (kind, cur) => '<option value="">Default</option>' + devs.filter(d => d.kind === kind && d.deviceId && d.deviceId !== 'default')
    .map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === cur ? 'selected' : ''}>${esc(d.label || kind)}</option>`).join('');
  c.innerHTML = `<h1>Voice & Video</h1><h2>Voice Settings</h2>
    <div class="two"><label class="st-form">INPUT DEVICE<select id="v-mic">${opts('audioinput', P.mic)}</select></label>
    <label class="st-form">OUTPUT DEVICE<select id="v-out">${opts('audiooutput', P.out)}</select></label></div>
    <div class="two"><label class="st-form">OUTPUT VOLUME<input type="range" class="range" id="v-outvol" min="0" max="100" value="${P.outVol}"></label><div></div></div>
    <h2>Mic Test</h2><p class="st-note">Having mic trouble? Start a test and say something.</p>
    <div class="mictest"><button class="btn primary" id="v-test">Let's Check</button><div class="meter"><i id="v-lvl"></i><b id="v-th"></b></div></div>
    <div class="st-sep big"></div><h2>Input Mode</h2>
    <div class="radios"><label><input type="radio" name="mode" value="vad" ${P.mode === 'vad' ? 'checked' : ''}> Voice Activity</label>
    <label><input type="radio" name="mode" value="ptt" ${P.mode === 'ptt' ? 'checked' : ''}> Push to Talk</label></div>
    <div id="v-modebox"></div>
    <div class="st-sep big"></div><h2>Voice Processing</h2><div id="v-proc"></div>
    <div class="st-sep big"></div><h2>Video Settings</h2>
    <div class="two"><label class="st-form">CAMERA<select id="v-cam">${opts('videoinput', P.cam)}</select></label><div></div></div>
    <div class="campreview"><video id="v-camv" autoplay muted playsinline></video><button class="btn primary" id="v-camtest">Test Video</button></div>`;
  c.querySelector('#v-mic').onchange = e => { P.mic = e.target.value; savePrefs(); toast('Rejoin the call to switch microphones'); };
  c.querySelector('#v-out').onchange = e => { P.out = e.target.value; savePrefs(); applyOutput(); };
  c.querySelector('#v-cam').onchange = e => { P.cam = e.target.value; savePrefs(); };
  c.querySelector('#v-outvol').oninput = e => { P.outVol = +e.target.value; savePrefs(); applyVolumes(); };
  const modebox = c.querySelector('#v-modebox');
  const drawMode = () => {
    if (P.mode === 'ptt') {
      modebox.innerHTML = `<label class="st-form">SHORTCUT</label><button class="btn keybtn" id="v-key">${esc(keyName(P.pttKey))}</button><p class="st-note">Hold this key while you talk. Click to change it.</p>`;
      modebox.querySelector('#v-key').onclick = e => {
        const b = e.currentTarget; b.textContent = 'Press any key…'; b.classList.add('rec');
        const grab = ev => { ev.preventDefault(); P.pttKey = ev.code; savePrefs(); document.removeEventListener('keydown', grab, true); drawMode(); };
        document.addEventListener('keydown', grab, true);
      };
    } else {
      modebox.innerHTML = '';
      modebox.append(toggleRow('Automatically determine input sensitivity', 'Leave this on unless people hear background noise from you.', P.sens === 0, v => { P.sens = v ? 0 : 0.03; savePrefs(); drawMode(); }));
      if (P.sens > 0) {
        const r = h('label', 'st-form', `INPUT SENSITIVITY<input type="range" class="range" min="0.005" max="0.15" step="0.005" value="${P.sens}">`);
        r.querySelector('input').oninput = e => { P.sens = +e.target.value; savePrefs(); const th = c.querySelector('#v-th'); if (th) th.style.left = Math.min(100, P.sens / 0.15 * 100) + '%'; };
        modebox.append(r, h('p', 'st-note', 'Use the mic test above: the bar must pass the white line for people to hear you.'));
      }
    }
    const th = c.querySelector('#v-th'); th.style.display = P.mode === 'vad' && P.sens > 0 ? 'block' : 'none'; th.style.left = Math.min(100, P.sens / 0.15 * 100) + '%';
  };
  c.querySelectorAll('input[name=mode]').forEach(r => r.onchange = () => { P.mode = r.value; savePrefs(); S.pttDown = false; updateMicGate(); drawMode(); });
  drawMode();
  c.querySelector('#v-proc').append(
    toggleRow('Noise Suppression', 'Removes background noise like fans and keyboards.', P.ns, v => { P.ns = v; savePrefs(); reapplyMic(); }),
    toggleRow('Echo Cancellation', 'Stops people hearing themselves through your speakers.', P.ec, v => { P.ec = v; savePrefs(); reapplyMic(); }),
    toggleRow('Automatic Gain Control', 'Keeps your volume steady.', P.agc, v => { P.agc = v; savePrefs(); reapplyMic(); }),
  );
  c.querySelector('#v-test').onclick = async e => {
    if (micTest) { stopMicTest(); e.target.textContent = "Let's Check"; c.querySelector('#v-lvl').style.width = '0'; return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints() });
      const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
      const loop = ctx.createMediaStreamDestination(); src.connect(ctx.destination); // hear yourself
      const buf = new Float32Array(512);
      micTest = { stream, ctx, timer: setInterval(() => {
        an.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x;
        const lv = Math.sqrt(s / buf.length); const el = c.querySelector('#v-lvl'); if (el) el.style.width = Math.min(100, lv / 0.15 * 100) + '%';
      }, 50) };
      e.target.textContent = 'Stop Testing';
    } catch { toast('No microphone access'); }
  };
  c.querySelector('#v-camtest').onclick = async e => {
    const v = c.querySelector('#v-camv');
    if (v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; e.target.textContent = 'Test Video'; return; }
    try { v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { deviceId: P.cam ? { exact: P.cam } : undefined } }); e.target.textContent = 'Stop Video'; }
    catch { toast("Couldn't start your camera"); }
  };
}
async function reapplyMic() {
  const t = S.voice?.stream.getAudioTracks()[0];
  if (t) t.applyConstraints({ echoCancellation: P.ec, noiseSuppression: P.ns, autoGainControl: P.agc }).catch(() => { });
}

// ---------- group settings ----------
function openGroupSettings(g, tab = 'overview') {
  closePop();
  settingsShell([
    { head: g.name }, { id: 'overview', label: 'Overview' }, { id: 'channels', label: 'Channels' }, { id: 'members', label: 'Members' }, { id: 'invites', label: 'Invites' },
    { sep: 1 }, { id: 'delete', label: 'Delete Group', cls: 'danger', action: () => confirmModal(`Delete '${g.name}'`, `Are you sure you want to delete ${g.name}? All channels and messages will be gone for everyone. This can't be undone.`, 'Delete Group', () => { send({ t: 'delete_group', group: g.id }); closeSettings(); }) },
  ], tab, (id, c) => {
    g = S.groups.get(g.id) || g;
    if (id === 'overview') {
      c.innerHTML = `<h1>Group Overview</h1><form class="st-form" id="go"><div class="gicon">${esc(initials(g.name))}</div>
        <label>GROUP NAME<input id="go-n" maxlength="40" value="${esc(g.name)}" required></label>
        <label>OWNER</label><div class="own">${avatar(U(g.owner), 'xs')}${esc(U(g.owner).name)}</div>
        <div class="row-btns"><button class="btn primary">Save Changes</button></div></form>`;
      c.querySelector('#go').onsubmit = e => { e.preventDefault(); send({ t: 'update_group', group: g.id, name: c.querySelector('#go-n').value.trim() }); toast('Saved'); };
    }
    if (id === 'channels') {
      c.innerHTML = '<h1>Channels</h1><div class="row-btns"><button class="btn primary small" id="ch-add">Create Channel</button></div><div class="ch-list"></div>';
      c.querySelector('#ch-add').onclick = () => channelModal('text');
      const list = c.querySelector('.ch-list');
      for (const ch of g.channels) {
        const r = h('div', 'ch-row', `${ch.kind === 'text' ? I.hash : I.speaker}<span>${esc(ch.name)}</span><div class="grow"></div>`);
        const ren = h('button', 'btn link small', 'Rename'); ren.onclick = () => promptModal('Rename Channel', 'CHANNEL NAME', ch.name, 'Save', v => { send({ t: 'update_channel', channel: ch.id, name: v }); setTimeout(() => openGroupSettings(g, 'channels'), 300); });
        const del = h('button', 'btn red small', 'Delete'); del.onclick = () => confirmModal('Delete Channel', `Delete ${ch.kind === 'text' ? '#' : ''}${ch.name}? This can't be undone.`, 'Delete', () => { send({ t: 'delete_channel', channel: ch.id }); setTimeout(() => openGroupSettings(g, 'channels'), 300); });
        r.append(ren, del); list.append(r);
      }
    }
    if (id === 'members') {
      c.innerHTML = `<h1>Members</h1><p class="st-note">${g.members.length} member${g.members.length === 1 ? '' : 's'}</p><div class="ch-list"></div>`;
      const list = c.querySelector('.ch-list');
      for (const uid of g.members) {
        const u = U(uid);
        const r = h('div', 'ch-row', `${avatar(u, '', true)}<span>${esc(u.name)}${uid === g.owner ? ' <span class="crown">👑 Owner</span>' : ''}</span><div class="grow"></div>`);
        if (uid !== g.owner) {
          const tr = h('button', 'btn link small', 'Make Owner');
          tr.onclick = () => confirmModal('Transfer Ownership', `Make ${u.name} the owner of ${g.name}? You'll lose owner powers.`, 'Transfer', () => { send({ t: 'transfer_group', group: g.id, user: uid }); closeSettings(); });
          const k = h('button', 'btn red small', 'Kick');
          k.onclick = () => confirmModal(`Kick ${u.name}`, `Remove ${u.name} from ${g.name}?`, 'Kick', () => { send({ t: 'kick', group: g.id, user: uid }); setTimeout(() => openGroupSettings(g, 'members'), 300); });
          r.append(tr, k);
        }
        list.append(r);
      }
    }
    if (id === 'invites') {
      c.innerHTML = `<h1>Invites</h1><p class="st-note">Anyone with this code can join. Make a new one to stop the old code from working.</p>
        <div class="code-box"><span>${esc(g.code)}</span><button class="btn primary" id="iv-copy">Copy</button></div>
        <div class="row-btns" style="margin-top:16px"><button class="btn red" id="iv-new">Reset Invite Code</button></div>`;
      c.querySelector('#iv-copy').onclick = () => { navigator.clipboard.writeText(g.code); toast('Copied'); };
      c.querySelector('#iv-new').onclick = () => { send({ t: 'new_invite', group: g.id }); setTimeout(() => openGroupSettings(g, 'invites'), 300); };
    }
  });
}
