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
  const addFriend = n => {
    if (!read(FR).some(f => same(f.username, n.fromName)))
      write(FR, [...read(FR), { username: n.fromName, grade: n.grade || 1, avg: n.avg || 0, firstLearned: Date.now() }]);
  };

  window.sendFriendRequestV092 = window.addFriendV092 = async function () {
    const inp = document.getElementById('friendSearchInput'), name = (inp?.value || '').trim();
    if (!name) return say('Type a username to search.');
    if (!me()) return say('Sign in with Google first.');
    if (same(name, currentUser)) return say("That's you.");
    if (read(FR).some(f => same(f.username, name))) return say('Already friends with ' + name);
    try {
      const claim = await sfUsernameClaimV118(currentUser);
      if (!claim.ok) return say(sfNameClaimMessageV118(currentUser, claim));
      const to = await uidOf(name);
      if (!to) return say('User not found.');
      await put(`notifications/${to}/friend_${me().uid}`, record('friend_request', ' wants to be friends'));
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
        await put(`notifications/${r.uid}/accept_${me().uid}`, record('friend_accept', ' accepted your request'));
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

  window.cancelFriendRequestV092 = async function (i) {
    const r = read(OUT)[i];
    if (!r || !me()) return;
    try {
      const to = await uidOf(r.username);
      if (to) await put(`notifications/${to}/friend_${me().uid}`, null);
    } catch (e) {} // already answered or gone
    without(OUT, r.username); redraw();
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
      for (const [text, yes, cls] of [['Accept', true, 'bg-brand-500 text-white'], ['Decline', false, 'border']]) {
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
      description: n.type === 'friend_request' ? 'Accept or decline this request' : 'You are now friends',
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
      stop = m.onValue(m.ref(window._sfDB, 'notifications/' + user.uid),
        snap => handle(snap.val() || {}).catch(e => console.warn('friends', e)),
        e => console.warn('friends: check database rules', e));
    });
  }, 1500);
})();
