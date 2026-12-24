
/* ===== Guest mode: profile limits + "Connect Google" turns the guest into a real account ===== */
(function(){
  var A = function(){ return window._sfAuth; }, F = function(){ return window._sfFB; };

  // Storage hiccups ("Internal error opening backing store for indexedDB.open"): reopen the database and retry the write once.
  (function(){
    var bad = /backing store|indexeddb|databaseclosed|invalidstate|unknownerror/i;
    ['materials','decks','profiles','settings'].forEach(function(tn){
      var t = db[tn]; if (!t) return;
      ['add','put'].forEach(function(m){
        var orig = t[m].bind(t);
        t[m] = async function(){
          var args = arguments;
          try { return await orig.apply(null, args); }
          catch (e) {
            if (!bad.test(String(e && e.name) + ' ' + String(e && e.message))) throw e;
            try { if (db.isOpen()) db.close(); await db.open(); } catch (_) {}
            return await orig.apply(null, args);
          }
        };
      });
    });
  })();

  // Guests cannot rename (it would break the guest session) - the upgrade below renames AFTER the guest flag is removed.
  var origRename = window.sfRenameUserV153;
  if (typeof origRename === 'function') window.sfRenameUserV153 = function(){
    if (sfIsGuestV2()) return Promise.resolve({ ok:false, message:'Guests cannot change their username. Connect Google first to create an account.' });
    return origRename.apply(this, arguments);
  };

  // Edit-profile modal: username + password are locked for guests; picture, about, website and country still work.
  var origOpen = window.openEditProfileModal;
  if (typeof origOpen === 'function') window.openEditProfileModal = function(){
    var r = origOpen.apply(this, arguments);
    try {
      var u = document.getElementById('editProfileUsername'), pw = document.getElementById('editProfilePassword'), st = document.getElementById('editProfilePasswordStatus');
      if (sfIsGuestV2()) {
        u.disabled = true; pw.disabled = true; pw.value = '';
        st.textContent = 'Guests cannot change username or password. Connect Google in your profile to create an account.';
      } else { u.disabled = false; }
    } catch (e) {}
    return r;
  };

  async function loginEmail(name){
    var d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sfNameKeyV118(name)));
    var hex = Array.from(new Uint8Array(d)).map(function(b){ return b.toString(16).padStart(2,'0'); }).join('');
    return 'u' + hex.slice(0,40) + '@studyforge-d79bc.firebaseapp.com';
  }
  function backOut(){   // leave the guest exactly as it was
    try { localStorage.removeItem('studyforge_local_gmail'); } catch (e) {}
    try { if (userProfile) delete userProfile.googleEmail; } catch (e) {}
  }

  async function guestConnectGoogle(){
    if (location.protocol === 'file:') { alert('Google sign-in does not work when the HTML file is opened directly. Open StudyForge from a web address (https://, or http://localhost).'); return; }
    if (!A() || !F()) { alert('Firebase has not loaded. Check your internet connection or ad blocker, then reload.'); return; }
    var user;
    try { user = (await F().signInWithPopup(A(), window._sfGoogleProvider)).user; }   // first statement: the popup must come straight from the click
    catch (e) { if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') alert('Google sign-in failed: ' + e.message); return; }

    var gmail = window.sfGmailOf(user), norm = function(x){ return String(x||'').toLowerCase().trim(); };
    try {
      // Does this Google account already own a StudyForge account? Then it must be opened by logging in, not by upgrading a guest.
      var m = await import(SF_DB_MOD_V118);
      var snap = await m.get(m.ref(window._sfDB, 'users/' + user.uid));
      var local = (await db.profiles.toArray()).find(function(pr){ return !pr.isGuest && norm(pr.googleEmail) === norm(gmail); });
      if (snap.exists()) {
        if (await window.sfLinkGoogleV(user)) { try { sessionStorage.removeItem(SF_GUEST_KEY); localStorage.removeItem(SF_GUEST_ALIVE + currentUser); } catch (e) {} } else backOut();
        return;
      }
      if (local) {
        try { await F().signOut(A()); } catch (e) {}
        backOut();
        alert('That Google account already has a StudyForge account.\n\nTo open it: log out of Guest mode (your guest data will be deleted), then press "Continue with Google".');
        return;
      }
    } catch (e) {
      try { await F().signOut(A()); } catch (_) {}
      backOut();
      alert('Could not check your Google account right now: ' + e.message + '\n\nNothing was changed. Try again in a moment.');
      return;
    }

    // 1) username (free to pick now; the guest name is not kept)
    var base = String(user.displayName || gmail.split('@')[0] || 'Student').replace(/[.$#\[\]\/]/g, '').trim().slice(0, 40) || 'Student';
    var name = null, tries = 0;
    while (!name && tries++ < 20) {
      var input = prompt('Google connected! Choose a username for your new account (2-40 characters):', base);
      if (input === null) break;
      input = input.trim();
      if (input.length < 2 || input.length > 40 || /[.$#\[\]\/]/.test(input)) { alert('Username must be 2-40 characters and cannot contain . $ # [ ] /'); continue; }
      if (await db.profiles.get(input)) { alert('"' + input + '" is already used on this device. Choose another.'); continue; }
      var c = await sfUsernameClaimV118(input);
      if (!c.ok && c.reason === 'taken') { alert(sfNameClaimMessageV118(input, c)); continue; }
      name = input;
    }
    if (!name) {
      try { await F().signOut(A()); } catch (e) {}
      backOut();
      alert('No account was created. You are still a guest, and your guest data is still temporary.');
      return;
    }

    // 2) password, asked right away: the guest password was random, so nobody knows it
    var pw = '';
    while (!pw) {
      var ans = ((await window.sfAskSecretV117('Set a password (8+ characters) for "' + name + '" so you can log in without Google:')) || '').trim();
      if (!ans) { if (confirm('Skip the password? You will only be able to log in with Google. You can set one later in Edit Profile.')) break; else continue; }
      if (ans.length < 8) { alert('Password must be at least 8 characters.'); continue; }
      pw = ans;
    }
    if (pw) {
      try { await F().linkWithCredential(user, F().EmailAuthProvider.credential(await loginEmail(name), pw)); }
      catch (e) { alert('Password login for other devices could not be turned on: ' + e.message); }
    }

    // 3) the guest becomes a normal account: stop being a guest FIRST so saving, cloud sync and renaming behave normally
    var old = currentUser;
    try { sessionStorage.removeItem(SF_GUEST_KEY); localStorage.removeItem(SF_GUEST_ALIVE + old); } catch (e) {}
    userProfile.isGuest = false;
    userProfile.googleEmail = gmail;
    if (pw) { userProfile.passwordHash = await sfHashPasswordV117(pw); delete userProfile.password; try { localStorage.setItem('studyforge_password_last_change', String(Date.now())); } catch (e) {} }
    try { localStorage.setItem('studyforge_session', old); localStorage.setItem('studyforge_local_gmail', gmail.toLowerCase()); } catch (e) {}
    await saveAccountData();
    var rr = await sfRenameUserV153(old, name);   // still a local account here, so no Rename Token is needed
    if (!rr.ok) {
      // roll back to a normal local account under the guest name rather than losing anything
      try { await sfUsernameReleaseV118(name); } catch (e) {}
      alert('Your account was created as "' + old + '" because the rename failed: ' + rr.message + '\n\nYou can rename it later from Edit Profile.');
    }
    userProfile.cloudUid = user.uid;
    await saveAccountData();
    try { await saveUserToServerV092(); } catch (e) {}
    try {
      document.getElementById('loggedInUserDisplay').textContent = currentUser;
      document.getElementById('profileUsernameDisplay').textContent = currentUser;
      updateStats();
    } catch (e) {}
    sfUpdateGuestBadgeV2();
    alert('All set! "' + currentUser + '" is now a saved account. Your work is no longer temporary.');
  }

  // "Leave site?" warning, guests only. It only warns: nothing is deleted here (cleanup happens on logout or at the next visit).
  window.addEventListener('beforeunload', function guestLeaveWarn(e){
    if (!sfIsGuestV2()) return;
    e.preventDefault();
    e.returnValue = '';   // required by some browsers; the browser shows its own generic text
  });

  ['signInWithGoogleProfile', 'signInWithGoogle'].forEach(function(n){
    var orig = window[n];
    if (typeof orig !== 'function') return;
    window[n] = function(){ if (sfIsGuestV2()) return guestConnectGoogle(); return orig.apply(this, arguments); };
  });
})();
