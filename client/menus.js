// Right-click menus (messages, users, channels, groups, DMs, links, images, text), pins panel and local mutes.
const MUTED = new Set(JSON.parse(localStorage.mutedIds || '[]'));
const HIDDEN_DMS = new Set(JSON.parse(localStorage.hiddenDMs || '[]'));
function saveMutes() { localStorage.mutedIds = JSON.stringify([...MUTED]); }
function saveHidden() { localStorage.hiddenDMs = JSON.stringify([...HIDDEN_DMS]); }
function isMuted(ch, g) { return MUTED.has('c' + ch) || (g && MUTED.has('g' + g.id)); }
function toggleMute2(key) { MUTED.has(key) ? MUTED.delete(key) : MUTED.add(key); saveMutes(); renderSide(); renderRail(); }
const copy = (t, what = 'Copied') => { navigator.clipboard.writeText(String(t)); toast(what); };

// ---------- generic menu ----------
let ctxEl = null;
function closeCtx() { ctxEl?.remove(); ctxEl = null; }
function contextMenu(e, items) {
  e.preventDefault(); e.stopPropagation(); closeCtx(); closePop();
  const menu = h('div', 'ctx');
  const build = (box, list) => {
    for (const it of list) {
      if (!it) continue;
      if (it.sep) { if (box.lastChild && !box.lastChild.classList.contains('ctx-sep')) box.append(h('div', 'ctx-sep')); continue; }
      if (it.custom) { box.append(it.custom); continue; }
      const b = h('button', 'ctx-item' + (it.danger ? ' danger' : '') + (it.disabled ? ' disabled' : ''),
        `<span>${esc(it.label)}</span>${it.check !== undefined ? `<i class="ctx-check${it.check ? ' on' : ''}"></i>` : it.sub ? '<i class="ctx-arrow">›</i>' : it.hint ? `<small>${esc(it.hint)}</small>` : ''}`);
      if (it.sub) {
        const sub = h('div', 'ctx sub'); build(sub, it.sub); b.append(sub);
        b.onmouseenter = () => { const r = b.getBoundingClientRect(); sub.style.display = 'block'; const sr = sub.getBoundingClientRect(); sub.style.left = (r.right + sr.width > innerWidth ? -sr.width - 4 : r.width + 4) + 'px'; sub.style.top = Math.min(0, innerHeight - r.top - sr.height - 8) + 'px'; };
        b.onmouseleave = () => sub.style.display = 'none';
      } else if (!it.disabled) b.onclick = ev => { ev.stopPropagation(); closeCtx(); it.action?.(); };
      box.append(b);
    }
    while (box.lastChild?.classList.contains('ctx-sep')) box.lastChild.remove();
  };
  build(menu, items);
  if (!menu.childElementCount) return;
  document.body.append(menu); ctxEl = menu;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
}
document.addEventListener('mousedown', e => { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCtx(); });
window.addEventListener('blur', closeCtx);
document.addEventListener('scroll', closeCtx, true);

// ---------- menus ----------
function userItems(uid, { anchor } = {}) {
  const u = U(uid), me = uid === S.me.id, g = S.groups.get(S.gid), kind = S.friends.get(uid);
  const inCall = S.voice?.peers.has(uid);
  const items = [{ label: 'Profile', action: () => profileCard({ currentTarget: anchor || document.body, stopPropagation() { } }, uid) }];
  if (!me) {
    items.push({ label: 'Message', action: () => send({ t: 'open_dm', user: uid }) });
    items.push({ label: 'Call', action: () => { S.callAfterDm = uid; send({ t: 'open_dm', user: uid }); } });
    items.push({ sep: 1 });
    if (inCall) {
      const vol = h('div', 'ctx-vol', `<span>User Volume</span><input type="range" min="0" max="200" value="${+localStorage['vol' + uid] || 100}">`);
      vol.querySelector('input').oninput = ev => { localStorage['vol' + uid] = ev.target.value; applyVolumes(); };
      vol.onmousedown = ev => ev.stopPropagation();
      items.push({ custom: vol });
      items.push({ label: 'Mute', check: localStorage['lmute' + uid] === '1', action: () => { localStorage['lmute' + uid] = localStorage['lmute' + uid] === '1' ? '0' : '1'; applyVolumes(); } });
      items.push({ sep: 1 });
    }
    if (!kind) items.push({ label: 'Add Friend', action: () => send({ t: 'friend_add', name: u.name }) });
    if (kind === 'incoming') items.push({ label: 'Accept Friend Request', action: () => send({ t: 'friend_accept', user: uid }) });
    if (kind === 'outgoing') items.push({ label: 'Cancel Friend Request', action: () => send({ t: 'friend_remove', user: uid }) });
    if (kind === 'friend') items.push({ label: 'Remove Friend', danger: true, action: () => confirmModal(`Remove '${u.name}'`, `Are you sure you want to remove ${u.name} from your friends?`, 'Remove Friend', () => send({ t: 'friend_remove', user: uid })) });
    if (g && !isDM(g) && g.owner === S.me.id && g.members.includes(uid)) {
      items.push({ sep: 1 });
      items.push({ label: 'Transfer Ownership', danger: true, action: () => confirmModal('Transfer Ownership', `Make ${u.name} the owner of ${g.name}? You'll lose owner powers.`, 'Transfer', () => send({ t: 'transfer_group', group: g.id, user: uid })) });
      items.push({ label: `Kick ${u.name}`, danger: true, action: () => confirmModal(`Kick '${u.name}'`, `Remove ${u.name} from ${g.name}? They can rejoin with an invite code.`, 'Kick', () => send({ t: 'kick', group: g.id, user: uid })) });
    }
  } else {
    items.push({ label: 'Edit Profile', action: () => openSettings('profile') });
    items.push({ label: 'Set Status', sub: ['online', 'idle', 'dnd', 'invisible'].map(st => ({ label: STATUS_TEXT[st], check: S.me.status === st, action: () => send({ t: 'update_profile', status: st }) })) });
  }
  items.push({ sep: 1 }, { label: 'Copy Username', action: () => copy(u.name, 'Username copied') }, { label: 'Copy User ID', hint: 'ID', action: () => copy(uid, 'ID copied') });
  return items;
}

function messageItems(m, e) {
  const g = S.groups.get(S.gid), mine = m.uid === S.me.id, owner = g?.owner === S.me.id && !isDM(g);
  const canPin = owner || isDM(g), canDel = mine || owner;
  const sel = String(getSelection()).trim();
  const link = e.target.closest('a')?.href, img = e.target.closest('img.att');
  const items = [];
  if (sel) items.push({ label: 'Copy', action: () => copy(sel) }, { sep: 1 });
  items.push({ label: 'Add Reaction', sub: QUICK.map(q => ({ label: q, action: () => send({ t: 'react', id: m.id, emoji: q }) })).concat([{ sep: 1 }, { label: 'Other reactions…', action: () => reactPicker(document.querySelector(`.msg[data-id="${m.id}"] .tools`) || document.body, m.id) }]) });
  if (mine && m.text) items.push({ label: 'Edit Message', action: () => { const el = document.querySelector(`.msg[data-id="${m.id}"]`); if (el) startEdit(el, m); } });
  items.push({ label: 'Reply', action: () => setReply(m) });
  if (canPin) items.push({ label: m.pinned ? 'Unpin Message' : 'Pin Message', action: () => send({ t: 'pin', id: m.id }) });
  if (m.text) items.push({ label: 'Copy Text', action: () => copy(m.text, 'Text copied') });
  items.push({ label: 'Mark Unread', action: () => { S.unread.add(m.channel); renderSide(); renderRail(); toast('Marked as unread'); } });
  if (link || img) {
    items.push({ sep: 1 });
    if (img) {
      items.push({ label: 'Open Image', action: () => lightbox(img.src) }, { label: 'Copy Image Link', action: () => copy(img.src, 'Link copied') });
      if (img.classList.contains('gif')) items.push({ label: (S.favs || []).some(f => f.url === img.src) ? 'Remove from Favorites' : 'Add to Favorites', action: () => send({ t: 'fav_gif', url: img.src, preview: img.src, w: img.naturalWidth, h: img.naturalHeight }) });
    }
    if (link) items.push({ label: 'Open Link', action: () => window.open(link, '_blank', 'noopener') }, { label: 'Copy Link', action: () => copy(link, 'Link copied') });
  }
  if (canDel) items.push({ sep: 1 }, { label: 'Delete Message', danger: true, action: () => confirmModal('Delete Message', 'Are you sure you want to delete this message?', 'Delete', () => send({ t: 'delete', id: m.id })) });
  items.push({ sep: 1 }, { label: 'Copy Message ID', hint: 'ID', action: () => copy(m.id, 'ID copied') });
  return items;
}

function channelItems(c, g) {
  const owner = g.owner === S.me.id;
  const items = [];
  if (c.kind === 'text') items.push({ label: 'Mark As Read', disabled: !S.unread.has(c.id), action: () => { S.unread.delete(c.id); renderSide(); renderRail(); updateTitle(); } });
  else items.push({ label: S.voice?.channel === c.id ? 'Disconnect' : 'Join Voice', action: () => S.voice?.channel === c.id ? leaveVoice() : joinVoice(c.id) });
  items.push({ sep: 1 }, { label: 'Mute Channel', check: MUTED.has('c' + c.id), action: () => toggleMute2('c' + c.id) });
  if (owner) items.push({ sep: 1 },
    { label: 'Edit Channel', action: () => promptModal('Rename Channel', 'CHANNEL NAME', c.name, 'Save', v => send({ t: 'update_channel', channel: c.id, name: v })) },
    { label: 'Create Channel', action: () => channelModal(c.kind) },
    { label: 'Delete Channel', danger: true, action: () => confirmModal('Delete Channel', `Are you sure you want to delete ${c.kind === 'text' ? '#' : ''}${c.name}? This can't be undone.`, 'Delete Channel', () => send({ t: 'delete_channel', channel: c.id })) });
  items.push({ sep: 1 }, { label: 'Copy Channel Name', action: () => copy(c.name) }, { label: 'Copy Channel ID', hint: 'ID', action: () => copy(c.id, 'ID copied') });
  return items;
}

function groupItems(g) {
  const owner = g.owner === S.me.id, unread = g.channels.some(c => S.unread.has(c.id));
  return [
    { label: 'Mark As Read', disabled: !unread, action: () => { g.channels.forEach(c => S.unread.delete(c.id)); renderRail(); renderSide(); updateTitle(); } },
    { sep: 1 },
    { label: 'Invite People', action: () => inviteModal(g) },
    { label: 'Copy Invite Code', action: () => copy(g.code, 'Invite code copied') },
    { sep: 1 },
    { label: 'Mute Group', check: MUTED.has('g' + g.id), action: () => toggleMute2('g' + g.id) },
    owner && { sep: 1 },
    owner && { label: 'Group Settings', action: () => openGroupSettings(g) },
    owner && { label: 'Create Channel', action: () => { selectGroup(g.id); channelModal('text'); } },
    { sep: 1 },
    owner ? { label: 'Delete Group', danger: true, action: () => confirmModal(`Delete '${g.name}'`, `Are you sure you want to delete ${g.name}? This can't be undone.`, 'Delete Group', () => send({ t: 'delete_group', group: g.id })) }
      : { label: 'Leave Group', danger: true, action: () => confirmModal(`Leave '${g.name}'`, `Are you sure you want to leave ${g.name}?`, 'Leave Group', () => send({ t: 'leave_group', group: g.id })) },
    { sep: 1 },
    { label: 'Copy Group ID', hint: 'ID', action: () => copy(g.id, 'ID copied') },
  ];
}

function dmItems(g, anchor) {
  const o = dmOther(g), ch = g.channels.find(c => c.kind === 'text');
  const items = userItems(o.id, { anchor });
  items.splice(1, 0, { label: 'Mark As Read', disabled: !S.unread.has(ch?.id), action: () => { S.unread.delete(ch.id); renderSide(); renderRail(); updateTitle(); } });
  items.push({ sep: 1 }, { label: 'Mute Conversation', check: MUTED.has('g' + g.id), action: () => toggleMute2('g' + g.id) },
    { label: 'Close DM', action: () => { HIDDEN_DMS.add(g.id); saveHidden(); if (S.gid === g.id) selectGroup('home'); else renderSide(); } });
  return items;
}

// ---------- wiring (event delegation, so re-renders don't matter) ----------
document.addEventListener('contextmenu', e => {
  const t = e.target;
  if (t.closest('input, textarea')) return; // keep the native menu for typing (spellcheck, paste)
  if (t.closest('.ctx, #settings, #modal')) { if (!t.closest('#settings input')) e.preventDefault(); return; }
  const gif = t.closest('.gcell'); if (gif) return e.preventDefault();

  const msg = t.closest('.msg');
  if (msg) {
    const av = t.closest('.row > .av, .uname, .replyline .av');
    const m = (S.msgs.get(S.cid) || []).find(x => x.id === +msg.dataset.id);
    if (av && m) return contextMenu(e, userItems(av.closest('.replyline') ? m.reply.uid : m.uid, { anchor: av }));
    if (m) return contextMenu(e, messageItems(m, e));
  }
  const mem = t.closest('.mem, .vuser, .f-row, .tile[data-tile], .sr-row');
  if (mem) {
    const uid = +(mem.querySelector('.av')?.dataset.uid ?? mem.dataset.tile);
    if (uid) return contextMenu(e, userItems(uid, { anchor: mem }));
  }
  const chan = t.closest('#channels .chan');
  if (chan) {
    const dmEl = chan.classList.contains('dm');
    if (dmEl) { const g = S.groups.get(+chan.dataset.gid); if (g) return contextMenu(e, dmItems(g, chan)); }
    const g = S.groups.get(S.gid), c = g?.channels.find(x => x.id === +chan.dataset.cid);
    if (c) return contextMenu(e, channelItems(c, g));
  }
  const rail = t.closest('#rail-groups .rail-item');
  if (rail) { const g = S.groups.get(+rail.dataset.gid); if (g) return contextMenu(e, groupItems(g)); }
  if (t.closest('#rail-home')) return contextMenu(e, [{ label: 'Mark All DMs As Read', action: () => { for (const g of S.groups.values()) if (isDM(g)) g.channels.forEach(c => S.unread.delete(c.id)); renderRail(); renderSide(); updateTitle(); } }]);
  if (t.closest('#group-head')) { const g = S.groups.get(S.gid); if (g && !isDM(g)) return contextMenu(e, groupItems(g)); }
  if (t.closest('#me-box')) return contextMenu(e, userItems(S.me.id, { anchor: $('#me-box') }));
  const link = t.closest('a[href]');
  if (link) return contextMenu(e, [{ label: 'Open Link', action: () => window.open(link.href, '_blank', 'noopener') }, { label: 'Copy Link', action: () => copy(link.href, 'Link copied') }]);
  const sel = String(getSelection()).trim();
  if (sel) return contextMenu(e, [{ label: 'Copy', action: () => copy(sel) }]);
  e.preventDefault(); // no browser menu anywhere else, like a native app
});

// ---------- pins ----------
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.1 2.3a1 1 0 0 1 1.4 0l5.2 5.2a1 1 0 0 1 0 1.4l-1.4 1.4a1 1 0 0 1-1.1.2l-3.4 3.4.4 4.3a1 1 0 0 1-.3.8l-1.4 1.4a1 1 0 0 1-1.4 0L9 16.4l-5.3 5.3a1 1 0 0 1-1.4-1.4L7.6 15l-4.1-4.1a1 1 0 0 1 0-1.4l1.4-1.4a1 1 0 0 1 .8-.3l4.3.4 3.4-3.4a1 1 0 0 1 .2-1.1z"/></svg>';
$('#pins-btn').innerHTML = PIN_ICON;
$('#pins-btn').onclick = e => {
  if (S.popAnchor === e.currentTarget) return closePop();
  S.pinsAnchor = e.currentTarget;
  send({ t: 'pins', channel: S.cid });
};
function showPins(ev) {
  if (ev.channel !== S.cid || !S.pinsAnchor) return;
  const box = h('div', 'pins-pop', `<div class="pins-head">${PIN_ICON}<b>Pinned Messages</b></div>`);
  const list = h('div', 'pins-list'); box.append(list);
  if (!ev.messages.length) list.innerHTML = `<div class="g-empty">${PIN_ICON}<b>No pinned messages yet</b><span>Right-click a message and choose Pin Message to keep it here.</span></div>`;
  for (const m of ev.messages) {
    putUser(m.user);
    const u = U(m.uid);
    const r = h('div', 'pin-item', `<div class="sr-row">${avatar(u, 'xs')}<b>${esc(u.name)}</b><time>${fmtDay(m.ts)}</time></div><div class="sr-text">${m.text ? fmtText(m.text) : m.gif ? '<i>GIF</i>' : m.file ? `<i>${esc(m.file.name)}</i>` : ''}</div>`);
    r.onclick = () => { closePop(); jumpTo(m.id); };
    list.append(r);
  }
  openPop(S.pinsAnchor, box, 'below');
  const a = S.pinsAnchor.getBoundingClientRect(), p = $('#pop');
  p.style.left = Math.max(8, a.right - p.offsetWidth) + 'px'; p.style.top = a.bottom + 6 + 'px';
}
