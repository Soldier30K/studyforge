
/* ===== V1.34 cloud login (username + password) and Google sign-in fix ===== */
(function(){
  const norm = s => String(s || '').toLowerCase().trim();
  const A = () => window._sfAuth, F = () => window._sfFB;
  const hasProvider = (u, id) => !!(u && u.providerData.some(p => p.providerId === id));
  async function loginEmail(name){
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sfNameKeyV118(name)));
    const hex = Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2,'0')).join('');
    return 'u' + hex.slice(0,40) + '@studyforge-d79bc.firebaseapp.com';
  }
  function newProfile(name){
    return { username: name, level: 1, xp: 0, coins: 50, quizzesCompleted: 0, streak: 0, lastGameDate: null, pfp: null, customBg: null, customColor: null,
      unlockedItems: { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false },
      customWinAudio: null, customLoseAudio: null, customWinAudioName: null, customLoseAudioName: null,
      quizHistoryRecords: [], activityRecords: [], userGrade: '9', equippedTitle: '🌱 Novice Scholar' };
  }
  async function cloudData(){
    const m = await import(SF_DB_MOD_V118);
    const s = await m.get(m.ref(window._sfDB, 'users/' + A().currentUser.uid));
    return s.exists() ? s.val() : null;
  }
  /* Create the on-device copy of an account (new device, or brand-new account). */
  async function createLocal(name, val, extra){
    const profile = Object.assign(newProfile(name), val && val.profile ? sfPublicProfileV117(val.profile) : {}, extra, { username: name });
    await db.profiles.put(profile);
    if (!(await db.settings.get(name))) await db.settings.put({ username: name, apiKey: '' });
    for (const table of ['materials','decks']) {
      await db[table].where('username').equals(name).delete();
      for (const item of Object.values((val && val[table]) || {})) {
        if (!item) continue;
        const copy = Object.assign({}, item, { username: name }); delete copy.id;
        await db[table].add(copy);
      }
    }
    if (val && val.apiVault && val.apiVault.ct) localStorage.setItem('studyforge_vault', JSON.stringify(val.apiVault));
  }
  async function enter(name, pass, pushNow){
    await loginUserSession(name, pass);
    window._sfAuthBusy = false;
    if (!(A() && A().currentUser)) return;
    if (!pushNow) await window.restoreFromCloudOnLoginV092();
    await saveUserToServerV092();
  }
  async function remember(rec, pass){
    rec.passwordHash = await sfHashPasswordV117(pass); delete rec.password;
    rec.cloudUid = A().currentUser.uid;
    await db.profiles.put(rec);
  }

  async function signUp(name, pass){
    if (pass.length < 8) { alert('Password must be at least 8 characters.'); return; }
    if (await db.profiles.get(name)) { alert('That username already exists on this device.'); return; }
    let uid = null;
    if (A() && F() && navigator.onLine) {
      if (A().currentUser) await F().signOut(A());
      try {
        uid = (await F().createUserWithEmailAndPassword(A(), await loginEmail(name), pass)).user.uid;
        const c = await sfUsernameClaimV118(name);
        if (!c.ok && c.reason === 'taken') { await F().deleteUser(A().currentUser); alert(sfNameClaimMessageV118(name, c)); return; }
      } catch (e) {
        if (e.code === 'auth/email-already-in-use') { alert('That username is already taken. If it is yours, use the Login tab.'); return; }
        alert('The account will be saved on this device only for now. Cloud error: ' + e.message);
      }
    }
    await createLocal(name, null, Object.assign({ passwordHash: await sfHashPasswordV117(pass) }, uid ? { cloudUid: uid } : {}));
    await db.decks.add({ username: name, title: 'Introduction to Study Habits', desc: 'Core fundamentals of active recall and spaced repetition.', cards: [
      { q: 'What is active recall?', a: 'A principle of learning that forces the brain to retrieve information actively.' },
      { q: 'Why is spaced repetition effective?', a: 'It combats the forgetting curve by reviewing concepts at increasing intervals.' } ] });
    await enter(name, pass, true);
  }

  async function logIn(name, pass){
    const rec = await db.profiles.get(name);
    const localOk = rec ? await sfVerifyPasswordV117(pass, rec) : false;
    const localOnly = async (note) => {
      if (!localOk) { alert(rec ? 'Incorrect password.' : (note || 'Account not found on this device.')); return; }
      if (note) alert(note);
      await enter(name, pass);
    };
    if (!A() || !F() || !navigator.onLine) return localOnly(rec ? '' : 'Account not found on this device, and the cloud cannot be reached. Check your internet connection and reload.');

    const cur = A().currentUser;
    if (cur && localOk && rec.googleEmail && norm(window.sfGmailOf(cur)) === norm(rec.googleEmail)) {
      if (!hasProvider(cur, 'password')) {
        try { await F().linkWithCredential(cur, F().EmailAuthProvider.credential(await loginEmail(name), pass)); await remember(rec, pass); }
        catch (e) { alert('Logged in, but password login for other devices could not be turned on: ' + e.message); }
      }
      return enter(name, pass);
    }
    if (cur) await F().signOut(A());

    const email = await loginEmail(name);
    try {
      await F().signInWithEmailAndPassword(A(), email, pass);
    } catch (e) {
      if (e.code === 'auth/operation-not-allowed') return localOnly('Cloud password login is off. Enable Email/Password in Firebase Console > Authentication > Sign-in method.');
      if (!['auth/invalid-credential','auth/user-not-found','auth/wrong-password'].includes(e.code)) return localOnly('Could not reach cloud login: ' + e.message);
      if (!localOk) return localOnly('Wrong username or password. If this account uses Google, press "Continue with Google" once and set a password.');
      if (rec.googleEmail) return localOnly('Logged in on this device. To use this password on other devices, log out, press "Continue with Google" and set a password.');
      if (pass.length < 6) return localOnly('Logged in on this device. Change your password to 8+ characters, then log in again to sync it.');
      try {
        await F().createUserWithEmailAndPassword(A(), email, pass);   // first login of an older, device-only account
        const c = await sfUsernameClaimV118(name);
        if (!c.ok && c.reason === 'taken') { await F().deleteUser(A().currentUser); return localOnly(sfNameClaimMessageV118(name, c)); }
        await remember(rec, pass);
        return enter(name, pass, true);
      } catch (err) {
        return localOnly(err.code === 'auth/email-already-in-use'
          ? 'Logged in on this device only. The cloud account with this username has a different password.'
          : 'Logged in on this device only: ' + err.message);
      }
    }
    if (rec) {
      if (!localOk && rec.cloudUid !== A().currentUser.uid) { await F().signOut(A()); alert('Incorrect password.'); return; }
      await remember(rec, pass);
    } else {
      const val = await cloudData();
      await createLocal(name, val, { passwordHash: await sfHashPasswordV117(pass), cloudUid: A().currentUser.uid });
    }
    await enter(name, pass);
  }

  window.handleAuthSubmit = async function(event){
    event.preventDefault();
    const name = document.getElementById('loginUser').value.trim();
    const pass = document.getElementById('loginPass').value.trim();
    if (!name || !pass || window._sfAuthBusy) return;
    const btn = document.getElementById('authSubmitBtn'), label = btn.textContent;
    window._sfAuthBusy = true; btn.disabled = true; btn.textContent = 'Please wait...';
    try { await (authMode === 'signup' ? signUp(name, pass) : logIn(name, pass)); }
    catch (e) { alert('Login error: ' + e.message); }
    finally { window._sfAuthBusy = false; btn.disabled = false; btn.textContent = label; }
  };

  /* ----- Google ----- */
  function googleProblem(){
    if (location.protocol === 'file:') return 'Google sign-in does not work when the HTML file is opened directly. Open StudyForge from a web address (https://, or http://localhost).';
    if (/FBAN|FBAV|Instagram|Line\/|; wv\)/i.test(navigator.userAgent)) return 'Google blocks sign-in inside in-app browsers. Open this page in Chrome or Safari.';
    if (!A() || !F()) return 'Firebase has not loaded. Check your internet connection or ad blocker, then reload.';
    return '';
  }
  function googleError(e){
    const m = {
      'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
      'auth/unauthorized-domain': 'Add "' + location.hostname + '" in Firebase Console > Authentication > Settings > Authorized domains.',
      'auth/operation-not-allowed': 'Enable Google in Firebase Console > Authentication > Sign-in method.',
      'auth/credential-already-in-use': 'That Gmail already has its own StudyForge cloud account. Log out and use "Continue with Google" to open it.',
      'auth/popup-closed-by-user': 'Google window closed. Press the button to try again.',
      'auth/cancelled-popup-request': 'Press the button to try again.'
    };
    return m[e.code] || ('Google sign-in failed: ' + e.message);
  }
  async function finishGoogle(user){
    const gmail = window.sfGmailOf(user), val = await cloudData();
    let name = val && val.profile && val.profile.username;
    let rec = name ? await db.profiles.get(name) : null;
    if (!name) {
      rec = (await db.profiles.toArray()).find(p => norm(p.googleEmail) === norm(gmail)) || null;
      if (rec) name = rec.username;
    }
    if (rec && norm(rec.googleEmail) !== norm(gmail)) {
      const pw = await sfAskSecretV117('Enter the password for "' + name + '" on this device:');
      if (!pw || !(await sfVerifyPasswordV117(pw, rec))) { await F().signOut(A()); alert('Incorrect password.'); return; }
    }
    if (!name) {   // brand-new Google account
      const base = (user.displayName || gmail.split('@')[0] || 'Student').trim().slice(0, 40);
      name = base;
      for (let i = 2; i < 50; i++) {
        if (!(await db.profiles.get(name))) {
          const c = await sfUsernameClaimV118(name);
          if (c.ok || c.reason !== 'taken') break;
        }
        name = base + i;
      }
    }
    if (!rec) await createLocal(name, val, { googleEmail: gmail, cloudUid: user.uid });
    else { rec.googleEmail = gmail; rec.cloudUid = user.uid; await db.profiles.put(rec); }
    localStorage.setItem('studyforge_local_gmail', gmail.toLowerCase());

    let pass = '';
    if (!hasProvider(user, 'password')) {
      const pw = ((await sfAskSecretV117('Optional: set a password (8+ characters) so you can log in as "' + name + '" without Google. If this account already has one, enter it.')) || '').trim();
      const saved = await db.profiles.get(name);
      if (pw && (saved.passwordHash || saved.password) && !(await sfVerifyPasswordV117(pw, saved))) alert('That does not match this account\'s password, so password login was not turned on.');
      else if (pw && pw.length < 8) alert('Password too short, so password login was not turned on.');
      else if (pw) {
        try { await F().linkWithCredential(user, F().EmailAuthProvider.credential(await loginEmail(name), pw)); await remember(saved, pw); pass = pw; }
        catch (e) { alert('Password login could not be turned on: ' + e.message); }
      }
    }
    await enter(name, pass);
  }
  window.signInWithGoogleAuthModalV092 = function(){
    const st = document.getElementById('authGoogleStatus');
    const bad = googleProblem(); if (bad) { st.textContent = bad; alert(bad); return; }
    window._sfAuthBusy = true; st.textContent = 'Opening Google sign-in...';
    const slow = setTimeout(() => { st.textContent = 'No Google window? Allow pop-ups, turn off ad blockers, then reload and try again.'; }, 8000);
    // no await before this line: browsers only allow the popup directly from the click
    F().signInWithPopup(A(), window._sfGoogleProvider)
      .then(r => { clearTimeout(slow); st.textContent = 'Signed in. Loading your account...'; return finishGoogle(r.user); })
      .catch(e => { st.textContent = googleError(e); })
      .finally(() => { clearTimeout(slow); window._sfAuthBusy = false; });
  };
  function pickData(){ return new Promise(res=>{
    const w=document.createElement('div'); w.style.cssText='position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px';
    const b=document.createElement('div'); b.style.cssText='background:#0f172a;color:#e2e8f0;border-radius:16px;padding:20px;max-width:420px;display:grid;gap:10px';
    const t=document.createElement('p'); t.textContent='This Gmail already has StudyForge data. Which do you want to use? A backup file of the other one will be downloaded.'; b.appendChild(t);
    [['gmail','Use the Gmail\u2019s data'],['device','Use this device\u2019s data (replaces the Gmail\u2019s)'],['','Cancel']].forEach(x=>{ const k=document.createElement('button'); k.textContent=x[1]; k.style.cssText='padding:10px;border-radius:10px;background:#4f46e5;color:#fff;font-weight:700'; k.onclick=()=>{w.remove();res(x[0]);}; b.appendChild(k); });
    w.appendChild(b); document.body.appendChild(w);
  }); }
  async function linkGoogle(user){
    window._sfAuthBusy = true; let pick;
    try {
      const val = await cloudData(), gmail = window.sfGmailOf(user);
      if (val && userProfile.cloudUid !== user.uid) {
        pick = await pickData();
        if (!pick) { await F().signOut(A()); return false; }
        if (pick === 'gmail') {
          await saveAccountData();
          await sfSaveBackupV(null, 'device');
          oldLogout(); await finishGoogle(user); return true;
        }
        await sfSaveBackupV(val, 'gmail'); await sfMarkV(user.uid, val, val.rev);
      }
      const c = await sfUsernameClaimV118(currentUser);
      if (!c.ok && c.reason === 'taken') { alert(sfNameClaimMessageV118(currentUser, c)); await F().signOut(A()); return false; }
      userProfile.cloudUid = user.uid; userProfile.googleEmail = gmail; userProfile.isGuest = false;
      localStorage.setItem('studyforge_local_gmail', gmail.toLowerCase());
      await saveAccountData();
    } catch (e) { try { await F().signOut(A()); } catch (_) {} alert('Nothing was replaced: ' + e.message); return false; }
    finally { window._sfAuthBusy = false; }
    await saveUserToServerV092(); return true;
  }
  window.sfLinkGoogleV = linkGoogle;
  window.signInWithGoogleProfile = async function(){   // connect Google while logged in
    const bad = googleProblem(); if (bad) { alert(bad); return; }
    try {
      const cur = A().currentUser;
      if (cur && hasProvider(cur, 'password') && !hasProvider(cur, 'google.com')) await F().linkWithPopup(cur, window._sfGoogleProvider);
      else await F().signInWithPopup(A(), window._sfGoogleProvider);
      await linkGoogle(A().currentUser);
    } catch (e) { alert(googleError(e)); }
  };

  window.signInWithGoogle = window.signInWithGoogleProfile;   // Settings button: same safe flow

  /* ----- keep cloud data tied to the logged-in account ----- */
  const restore = restoreFromCloudOnLoginV092;
  window.restoreFromCloudOnLoginV092 = async function(){ if (currentUser && !window._sfAuthBusy) return restore(); };
  const save = saveUserToServerV092;
  window.saveUserToServerV092 = async function(){ if (!currentUser || window._sfAuthBusy || window._sfProgressChoicePendingV131) return false; return save(); };
  const closeSync = syncBeforeCloseV092;
  window.syncBeforeCloseV092 = async function(){ if (!currentUser || window._sfAuthBusy || window._sfProgressChoicePendingV131) return; return closeSync(); };

  const oldLogout = logout;
  let leaving = false;
  window.logout = async function(){
    if (leaving) return; leaving = true;
    try {
      const owner = userProfile.cloudUid || currentUser;
      let saved = false;
      try {
        saved = (await saveAccountData()) !== false;
        if (saved && userProfile.cloudUid) saved = (await Promise.race([saveUserToServerV092(), new Promise(r => setTimeout(r, 10000))])) === true;
      } catch (e) { saved = false; }
      if (!saved && !confirm('Your latest changes could not be saved' + (userProfile.cloudUid ? ' to the cloud' : '') + '. Log out anyway?')) return;
      // Set this account's key vault aside so the next account can't use or upload it
      const v = localStorage.getItem('studyforge_vault');
      if (v) { localStorage.setItem('studyforge_vault_parked_' + owner, v); localStorage.removeItem('studyforge_vault'); }
      oldLogout();
      localStorage.removeItem('studyforge_local_gmail'); localStorage.removeItem('studyforge_google_linked');
      window._sfNameBlockedV118 = false;
      try { if (A() && F()) await F().signOut(A()); } catch (e) {}
    } finally { leaving = false; }
  };

  const oldEdit = confirmEditProfile;
  window.confirmEditProfile = async function(){
    const u = A() && A().currentUser, nameBox = document.getElementById('editProfileUsername'), passBox = document.getElementById('editProfilePassword');
    if (userProfile.cloudUid && nameBox.value.trim() !== currentUser) {
      // V1.53 BETA: cloud rename is allowed with a Rename Token. Old username is overwritten / freed in sfRenameUserV153.
      const _owned = (userProfile && userProfile.usernameChangers) || 0;
      if (_owned <= 0) { alert('Cloud accounts need a Rename Token from the Reward Shop (25 Coins, restocks tomorrow). Buy one, then rename.'); nameBox.value = currentUser; return; }
    }
    const np = passBox.value.trim(), last = +localStorage.getItem('studyforge_password_last_change') || 0;
    if (userProfile.cloudUid && np.length >= 8 && Date.now() - last >= 3*86400000) {
      try {
        if (!u || u.uid !== userProfile.cloudUid) throw new Error('not signed in to the cloud');
        if (hasProvider(u, 'password')) await F().updatePassword(u, np);
      } catch (e) { alert('Password not changed. Log out, log in again, then retry. (' + e.message + ')'); passBox.value = ''; return; }
    }
    return oldEdit();
  };
})();
