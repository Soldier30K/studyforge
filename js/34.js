/* Forced update: change the number in the sfVersionLabel line of index.html and every open app saves, then reloads. */
(function () {
  const TAB = 'sf_after_update_tab';
  let base = null, updating = false;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const limit = (p, ms) => Promise.race([Promise.resolve(p), wait(ms).then(() => { throw new Error('timeout'); })]);
  const loggedIn = () => typeof currentUser !== 'undefined' && currentUser && window._sfLoadedUser === currentUser;

  function popup() {
    const o = document.createElement('div');
    o.setAttribute('role', 'alertdialog');
    o.style.cssText = 'position:fixed;inset:0;z-index:200000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,.85)';
    const card = document.createElement('div');
    card.style.cssText = 'max-width:340px;width:100%;padding:22px;border-radius:20px;background:#1e293b;color:#f1f5f9;text-align:center;font:13px system-ui';
    const title = document.createElement('h3');
    title.style.cssText = 'font-size:16px;font-weight:800;margin-bottom:8px';
    title.textContent = 'StudyForge is updating';
    const msg = document.createElement('p');
    const retry = document.createElement('button');
    retry.textContent = 'Try again';
    retry.style.cssText = 'display:none;margin-top:14px;padding:8px 18px;border-radius:10px;background:#10b981;color:#fff;font-weight:700';
    card.append(title, msg, retry); o.append(card); document.body.append(o);
    document.activeElement?.blur();
    // block keyboard use of the page behind the popup
    addEventListener('keydown', e => { if (e.target !== retry) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    return { msg, retry };
  }

  async function update() {
    updating = true;
    const ui = popup();
    ui.msg.textContent = 'Saving your progress. Please keep this page open. You will be back after the refresh.';
    await wait(1500);
    try {
      if (loggedIn()) {
        try { sfMirrorAnalytics(); } catch (e) {}
        await limit(saveAccountData(), 15000);
        if (window._sfAuth?.currentUser) {
          try { await limit(saveUserToServerV092(), 8000); } catch (e) {} // the device copy is already saved
        }
        window._sfDirty = false;
      }
    } catch (e) {
      ui.msg.textContent = 'Your progress could not be saved, so the app has not refreshed.';
      ui.retry.style.display = 'inline-block';
      ui.retry.onclick = () => { ui.msg.closest('[role=alertdialog]').remove(); update(); };
      return;
    }
    const tab = document.querySelector('[id^="content-"]:not(.hidden)');
    if (tab) sessionStorage.setItem(TAB, tab.id.slice(8));
    ui.msg.textContent = 'Saved ✓ Refreshing now…';
    await wait(1500);
    // replace cached copies, so the refresh really loads the new files
    const files = [location.href, ...[...document.querySelectorAll('script[src], link[rel=stylesheet]')]
      .map(el => el.src || el.href).filter(u => u.startsWith(location.origin))];
    try { await limit(Promise.allSettled(files.map(u => fetch(u, { cache: 'reload' }))), 15000); } catch (e) {}
    location.reload();
  }

  async function check() {
    if (updating) return;
    try {
      // 'no-cache' asks the server each time, but only downloads the page again if it changed
      const r = await fetch(location.pathname, { cache: 'no-cache' });
      if (!r.ok) return;
      const v = (await r.text()).match(/id="sfVersionLabel">V\. ([\d.]+)</)?.[1];
      if (!v) return;
      if (base === null) {
        base = v;
        const label = document.getElementById('sfVersionLabel');
        if (label) label.textContent = 'V. ' + v;
      }
      else if (v !== base) update();
    } catch (e) {} // offline: try again later
  }
  check();
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

  // bring the user back to the tab they were on
  const back = sessionStorage.getItem(TAB);
  if (back) {
    let tries = 0;
    const t = setInterval(() => {
      if (loggedIn()) { clearInterval(t); sessionStorage.removeItem(TAB); try { switchTab(back); } catch (e) {} }
      else if (++tries > 60) { clearInterval(t); sessionStorage.removeItem(TAB); }
    }, 500);
  }
})();
