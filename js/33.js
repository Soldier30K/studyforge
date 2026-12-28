/* Friend requests through Firebase. Load AFTER js/32.js. */
(function () {
  const OUT = 'studyforge_friend_requests_v092', IN = 'studyforge_friend_incoming_v092', FR = 'studyforge_friends_v092';
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const same = (a, b) => sfNameKeyV118(a) === sfNameKeyV118(b);
  const without = (k, name) => write(k, read(k).filter(r => !same(r.username, name)));
  const say = t => { const e = document.getElementById('friendStatus'); if (e) e.textContent = t; };
  const me = () => window._sfAuth && window._sfAuth.currentUser;
  const fb = () => import(SF_DB_MOD_V118);
  const redraw = () => { try { renderLeaderboardV092(); renderFriendRequestsV092(); } catch (e) {} };
  const uidOf = async name => {
    const m = await fb();
    return (await m.get(m.ref(window._sfDB, 'usernames/' + sfNameKeyV118(name)))).val()?.uid;
  };
  const record = (type, message) => ({
    type, message: currentUser + message, fromUid: me().uid, fromName: currentUser,
    grade: getGradeLevelV092(), avg: Math.round(getAvgScoreV092()) || 0, createdAt: Date.now()
  });
  const put = async (path, value) => { const m = await fb(); await m.set(m.ref(window._sfDB, path), value); };
  // small copy of the picture, so it fits inside a notification
  const thumb = src => new Promise(done => {
    if (!src) return done('');
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), s = Math.min(img.width, img.height);
      c.width = c.height = 128;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
      try { done(c.toDataURL('image/jpeg', 0.8)); } catch (e) { done(''); }
    };
    img.onerror = () => done('');
    img.src = src;
  });
  // the sender's theme colors, used for the ring on their profile (two colors for gradient themes)
  const themeColor = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  // if the database rules reject the profile fields, still deliver the request
  async function send(path, type, message) {
    const base = record(type, message), p = (typeof userProfile !== 'undefined' && userProfile) || {};
    const extra = { gmail: sfHasGmailLb(), pfp: await thumb(p.pfp), about: String(p.about || '').slice(0, 300), website: String(p.website || '').slice(0, 200), ringA: themeColor('--brand-custom'), ringB: themeColor('--sf-logo-b'), dark: document.documentElement.classList.contains('dark') };
    try { await put(path, { ...base, ...extra }); } catch (e) { await put(path, base); }
  }
  const addFriend = n => {
          const old = read(FR).find(f => same(f.username, n.fromName));
    write(FR, [...read(FR).filter(f => f !== old && !same(f.username, n.fromName)), { gmail: n.gmail === true, username: n.fromName, grade: n.grade || 1, avg: n.avg || 0, firstLearned: old?.firstLearned || Date.now(), pfp: n.pfp || '', about: n.about || '', website: n.website || '', ringA: n.ringA || '', ringB: n.ringB || '', dark: n.dark ?? null }]);
  };

  window.sendFriendRequestV092 = window.addFriendV092 = async function () {
    const inp = document.getElementById('friendSearchInput'), name = (inp?.value || '').trim();
    if (!name) return say('Type a username to search.');
    if (!me()) return say('Sign in with Google first.');
    if (same(name, currentUser)) return say("That's you.");
    if (read(FR).some(f => same(f.username, name) && f.gmail)) return say('Already friends with ' + name);
    try {
      const claim = await sfUsernameClaimV118(currentUser);
      if (!claim.ok) return say(sfNameClaimMessageV118(currentUser, claim));
      const to = await uidOf(name);
      if (!to) return say('User not found.');
      await send(`notifications/${to}/friend_${me().uid}`, 'friend_request', ' wants to be friends');
      write(queue(), read(queue()).filter(x => !same(x.username, name)));
      without(OUT, name);
      write(OUT, [...read(OUT), { username: name, at: Date.now(), status: 'pending' }]);
      inp.value = ''; say('Request sent to ' + name); redraw();
    } catch (e) { say('Not sent (it may already be pending): ' + e.message); }
  };

  async function answer(name, accept) {
    const r = read(IN).find(x => same(x.username, name));
    if (!r || !me()) return;
    try {
      if (accept) {
        await send(`notifications/${r.uid}/accept_${me().uid}`, 'friend_accept', ' accepted your request');
        addFriend(r.data);
      }
      await put(`notifications/${me().uid}/friend_${r.uid}`, null);
      without(IN, name); drop('friend_' + r.uid); redraw();
    } catch (e) { say('Failed: ' + e.message); }
  }
  window.acceptFriendRequestV092 = i => answer(read(IN)[i]?.username, true);
  window.declineFriendRequestV092 = i => answer(read(IN)[i]?.username, false);
  window.acceptFriendV092 = name => answer(name, true);
  window.ignoreFriendV092 = name => answer(name, false);

  // Cancel: remove it here at once, then take it back from the other person (retried until it works)
  const queue = () => 'sf_friend_cancel_' + sfNameKeyV118(currentUser);
  async function flushCancels() {
    if (!me()) return;
    for (const r of read(queue())) {
      try {
        const to = await uidOf(r.username);
        if (to) await put(`notifications/${to}/friend_${me().uid}`, null);
        write(queue(), read(queue()).filter(x => !same(x.username, r.username)));
      } catch (e) { console.warn('friends: cancel will retry', e); }
    }
  }
  window.cancelFriendRequestV092 = function (i) {
    const r = read(OUT)[i];
    if (!r) return;
    without(OUT, r.username);
    write(queue(), [...read(queue()), { username: r.username }]);
    say('Request to ' + r.username + ' cancelled');
    redraw();
    flushCancels().then(() => { try { saveUserToServerV092(); } catch (e) {} });
  };

  function drop(id) {
    notifications = notifications.filter(x => x.id !== id);
    saveNotifications(); renderNotifications();
  }

  // Accept / Decline buttons on friend request notifications
  const draw = window.renderNotifications;
  window.renderNotifications = function () {
    draw.apply(this, arguments);
    const list = document.getElementById('notificationsList');
    if (!list) return;
    for (const r of read(IN)) {
      const card = list.querySelector(`[onclick="openNotification('friend_${r.uid}')"]`);
      if (!card) continue;
      const row = document.createElement('div');
      row.className = 'flex gap-2 mt-2';
      for (const [text, yes, cls] of [['Accept', true, 'bg-brand-500 text-white'], ['Ignore', false, 'border']]) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text;
        b.className = 'px-3 py-1 rounded-lg text-[11px] font-bold ' + cls;
        b.onclick = e => { e.stopPropagation(); b.disabled = true; answer(r.username, yes).finally(() => { b.disabled = false; }); };
        row.append(b);
      }
      card.children[1].append(row);
    }
  };

  function ring(id, n) {
    const key = 'sf_seen_friend_' + me().uid;
    const seen = JSON.parse(localStorage.getItem(key) || '{}');
    if (seen[id] === n.createdAt) return; // already shown, even if dismissed
    seen[id] = n.createdAt; write(key, seen);
    notifications = notifications.filter(x => x.id !== id);
    addNotification({ id, category: 'System', emoji: '🤝', title: n.message,
      description: n.type === 'friend_request' ? 'Accept or ignore this request' : 'You are now friends',
      date: new Date(n.createdAt).toLocaleDateString() });
    renderNotifications();
  }

  async function handle(all) {
    const incoming = [];
    for (const [id, n] of Object.entries(all)) {
      // ignore anyone using a name they do not own
      if (await uidOf(n.fromName) !== n.fromUid) continue;
      if (n.type === 'friend_request') {
        incoming.push({ username: n.fromName, uid: n.fromUid, data: n });
        ring(id, n);
      } else if (n.type === 'friend_accept') {
        if (read(OUT).some(r => same(r.username, n.fromName))) { // only if we really asked
          addFriend(n); without(OUT, n.fromName); ring(id, n);
        }
        await put(`notifications/${me().uid}/${id}`, null);
      }
    }
    write(IN, incoming);
    // remove notifications for requests that were cancelled or already answered
    notifications = notifications.filter(x => !String(x.id).startsWith('friend_') || all[x.id]);
    saveNotifications(); renderNotifications(); redraw();
  }

  let tries = 0;
  const wait = setInterval(async () => {
    if (!window._sfAuth || !window._sfDB) { if (++tries > 60) clearInterval(wait); return; }
    clearInterval(wait);
    const m = await fb();
    let stop;
    window._sfAuth.onAuthStateChanged(user => {
      if (stop) { stop(); stop = null; }
      if (!user) return;
      flushCancels();
      stop = m.onValue(m.ref(window._sfDB, 'notifications/' + user.uid),
        snap => handle(snap.val() || {}).catch(e => console.warn('friends', e)),
        e => console.warn('friends: check database rules', e));
    });
  }, 1500);
})();
