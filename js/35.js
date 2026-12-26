/* Roblox-style friend request cards and the profile popup. Load AFTER js/33.js. */
(function () {
  const OUT = 'studyforge_friend_requests_v092', IN = 'studyforge_friend_incoming_v092', FR = 'studyforge_friends_v092';
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (tag === 'button') e.type = 'button';
    return e;
  };

  const style = el('style');
  style.textContent = `
.sffr{background:#272930;color:#fff;border-radius:12px;padding:14px;max-width:360px;cursor:pointer}
.sffr-top{background:transparent;border:0;padding:0;cursor:pointer;display:flex;gap:14px;align-items:flex-start;width:100%;text-align:left;color:inherit}
.sffr-pic{width:96px;height:96px;flex:none;border-radius:50%;background:#3c3e47 center/cover}
.sffr-name{display:block;font-size:17px;font-weight:700;overflow-wrap:anywhere}
.sffr-row{display:flex;gap:12px;margin-top:16px}
.sffr-row button{flex:1;padding:9px;border-radius:8px;border:1px solid #d0d2d8;font-size:15px;font-weight:600;color:#d0d2d8;background:transparent}
.sffr-row button.yes{background:#f7f7f8;border-color:#f7f7f8;color:#111216}
.sfpp{position:fixed;inset:0;z-index:100002;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,.35)}
.sfpp-card.dark{background:rgba(15,23,42,.6);color:#f1f5f9;border-color:rgba(255,255,255,.14)}
.sfpp-card{position:relative;width:100%;max-width:340px;min-height:430px;max-height:90vh;overflow-y:auto;border-radius:20px;background:rgba(255,255,255,.65);color:#0f172a;border:1px solid rgba(255,255,255,.6);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);text-align:center;padding:14px 24px 28px}
.sfpp-ring{width:128px;height:128px;margin:0 auto 12px;border-radius:50%;padding:10px}
.sfpp-pic{width:100%;height:100%;border-radius:50%;background:#c9d0da center/cover;color:#0f172a;display:flex;align-items:center;justify-content:center;font-size:12px}
.sfpp-h{font-size:18px;font-weight:800;margin-top:8px;overflow-wrap:anywhere}
.sfpp-about{font-size:22px;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0 12px}
.sfpp-link{display:block;color:inherit;text-decoration:underline;font-size:13px;overflow-wrap:anywhere}
.sfpp-x{background:transparent;border:0;cursor:pointer;position:absolute;top:8px;right:12px;font-size:24px;color:inherit}
#friendsListV092>div{cursor:pointer}`;
  document.head.append(style);

  const setPic = (node, src) => {
    const safe = sfSafeImgV117(src);
    if (safe) { node.style.backgroundImage = `url("${safe}")`; node.textContent = ''; }
  };

  function popup(u) {
    document.querySelector('.sfpp')?.remove();
    const back = el('div', 'sfpp'), card = el('div', 'sfpp-card'), pic = el('div', 'sfpp-pic', 'PFP');
    // their light or dark mode; if it was never sent, use the viewer's
    card.classList.toggle('dark', u.dark ?? document.documentElement.classList.contains('dark'));
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Profile of ' + u.username);
    setPic(pic, u.pfp);
    const ring = el('div', 'sfpp-ring');
    const hex = (c, other) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : other;
    const a = hex(u.ringA, '#10b981'); // the app's default theme color
    ring.style.background = `linear-gradient(135deg, ${a}, ${hex(u.ringB, a)})`;
    ring.append(pic);
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => { back.remove(); removeEventListener('keydown', onKey); };
    const x = el('button', 'sfpp-x', '×');
    x.setAttribute('aria-label', 'Close'); x.onclick = close;
    card.append(x, ring, el('div', 'sfpp-h', u.username), el('div', 'sfpp-h', 'About'),
      el('p', 'sfpp-about', u.about || 'Nothing written yet.'), el('div', 'sfpp-h', 'Social link'));
    // only real web addresses become clickable
    const site = String(u.website || '').trim();
    if (/^https?:\/\/\S+$/i.test(site)) {
      const a = el('a', 'sfpp-link', site);
      a.href = site; a.target = '_blank'; a.rel = 'noopener noreferrer';
      card.append(a);
    } else card.append(el('span', 'sfpp-link', 'No link added'));
    back.append(card);
    back.onclick = e => { if (e.target === back) close(); };
    addEventListener('keydown', onKey);
    document.body.append(back);
    x.focus();
  }

  const find = name => {
    if (typeof currentUser !== 'undefined' && name === currentUser) {
      const css = getComputedStyle(document.documentElement);
      return { ...userProfile, username: name, dark: document.documentElement.classList.contains('dark'), ringA: css.getPropertyValue('--brand-custom').trim(), ringB: css.getPropertyValue('--sf-logo-b').trim() };
    }
    const asking = read(IN).find(r => r.username === name);
    if (asking) return { ...asking.data, username: name };
    return read(FR).find(f => f.username === name) || { username: name };
  };
  window.showUserProfileV092 = name => popup(find(name));

  window.renderFriendRequestsV092 = function () {
    const box = document.getElementById('friendRequestsList');
    if (!box) return;
    const out = read(OUT), inc = read(IN);
    box.textContent = '';
    if (!out.length && !inc.length) return box.append(el('p', 'text-[11px] text-slate-400', 'No requests.'));
    inc.forEach((r, i) => {
      const card = el('div', 'sffr'), top = el('button', 'sffr-top'), pic = el('span', 'sffr-pic'), who = el('span');
      setPic(pic, r.data?.pfp);
      who.append(el('span', 'sffr-name', r.username));
      top.append(pic, who);
      const row = el('div', 'sffr-row'), no = el('button', '', 'Ignore'), yes = el('button', 'yes', 'Accept');
      no.onclick = e => { e.stopPropagation(); declineFriendRequestV092(i); };
      yes.onclick = e => { e.stopPropagation(); acceptFriendRequestV092(i); };
      row.append(no, yes);
      card.append(top, row);
      card.onclick = () => popup(find(r.username));
      box.append(card);
    });
    out.forEach((r, i) => {
      const line = el('div', 'flex justify-between items-center p-2 rounded-xl bg-slate-100 dark:bg-slate-800');
      const cancel = el('button', 'px-2 py-1 rounded-lg border text-[11px]', 'Cancel');
      cancel.onclick = () => cancelFriendRequestV092(i);
      line.append(el('span', 'text-xs', 'To ' + r.username + ' • Pending...'), cancel);
      box.append(line);
    });
  };

  document.addEventListener('click', e => {
    const row = e.target.closest?.('#friendsListV092 > div');
    if (row) showUserProfileV092(row.firstElementChild.textContent);
  });
  renderFriendRequestsV092();
})();
