
/* ===== Guest mode: final wrappers. Guests never touch the cloud; logging out deletes the guest. ===== */
(function(){
  var cloudFns = ['saveUserToServerV092','syncBeforeCloseV092','restoreFromCloudOnLoginV092','loadUserFromServerV092'];
  cloudFns.forEach(function(n){
    var orig = window[n];
    if (typeof orig !== 'function') return;
    window[n] = function(){ if (sfIsGuestV2()) return Promise.resolve(false); return orig.apply(this, arguments); };
  });

  var origLogout = window.logout;
  window.logout = async function(){
    if (!sfIsGuestV2()) return origLogout.apply(this, arguments);
    if (!confirm('You are in Guest mode. Logging out will permanently delete everything you made as a guest.\n\nLog out and delete it?')) return;
    var name = currentUser;
    try { sessionStorage.removeItem('sf_guest_session'); localStorage.removeItem('studyforge_session'); localStorage.removeItem('studyforge_plain_pass'); } catch (e) {}
    currentUser = null; currentUserPlainPass = '';
    try { sfClearSecretsV(); } catch (e) {}
    try { hideFnfBanner(); } catch (e) {}
    document.getElementById('appContainer').classList.add('hidden');
    document.getElementById('authModal').classList.remove('hidden');
    document.getElementById('loginUser').value = ''; document.getElementById('loginPass').value = '';
    sfUpdateGuestBadgeV2();
    await sfDeleteGuestDataV2(name);
  };

  var origShowApp = window.showApp;
  window.showApp = function(){ var r = origShowApp.apply(this, arguments); try { sfUpdateGuestBadgeV2(); } catch (e) {} return r; };
})();
