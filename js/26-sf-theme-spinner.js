
(function(){
  var COOLDOWN_MS = 10 * 60 * 1000, COST = 150, CARD = 140, GAP = 10, WIN_IDX = 60, TOTAL = 72, SPIN_MS = 9000, FANFARE_MS = 2000;
  var RAR = {
    uncommon: { label: 'Uncommon', color: '#60a5fa', bg: 'linear-gradient(180deg,#1e3a5f,#0f172a)' },
    common: { label: 'Common', color: '#94a3b8', bg: 'linear-gradient(180deg,#334155,#0f172a)' },
    rare: { label: 'Rare', color: '#a78bfa', bg: 'linear-gradient(180deg,#4c1d95,#1e1b4b)' },
    legendary: { label: 'Legendary', color: '#fbbf24', bg: 'linear-gradient(180deg,#78350f,#1c1917)' },
    mythical: { label: 'Mythical', color: '#f87171', bg: 'linear-gradient(180deg,#7f1d1d,#1c0a0a)' }
  };
  var THEMES = [
    { id: 'blue', name: 'Ocean Blue', type: 'plain', a: '#3b82f6', w: 12, r: 'uncommon' },
    { id: 'red', name: 'Ruby Red', type: 'plain', a: '#ef4444', w: 12, r: 'uncommon' },
    { id: 'purple', name: 'Royal Purple', type: 'plain', a: '#8b5cf6', w: 12, r: 'uncommon' },
    { id: 'orange', name: 'Tangerine', type: 'plain', a: '#f97316', w: 12, r: 'uncommon' },
    { id: 'pink', name: 'Hot Pink', type: 'plain', a: '#ec4899', w: 12, r: 'uncommon' },
    { id: 'sunset', name: 'Sunset', type: 'grad', a: '#f97316', b: '#ec4899', angle: 135, w: 5, r: 'rare' },
    { id: 'deepsea', name: 'Deep Sea', type: 'grad', a: '#06b6d4', b: '#3b82f6', angle: 135, w: 5, r: 'rare' },
    { id: 'aurora', name: 'Aurora', type: 'grad', a: '#34d399', b: '#8b5cf6', angle: 135, w: 5, r: 'rare' },
    { id: 'candy', name: 'Cotton Candy', type: 'grad', a: '#f472b6', b: '#60a5fa', angle: 135, w: 5, r: 'rare' },
    { id: 'inferno', name: 'Inferno', type: 'grad', a: '#facc15', b: '#ef4444', angle: 135, w: 5, r: 'rare' },
    { id: 'custom-plain', name: 'Custom Color', type: 'cplain', w: 10, r: 'legendary' },
    { id: 'custom-grad', name: 'Custom Gradient', type: 'cgrad', w: 5, r: 'mythical' }
  ];
  var BYID = {}; THEMES.forEach(function(t){ BYID[t.id] = t; });
  var TOTAL_W = THEMES.reduce(function(n, t){ return n + t.w; }, 0);
  /* Sound files: drop your own into the assets/audio folder (same names). .mp3 is tried first, then .wav. Missing files = silent. */
  var SFX = {
    tick: { files: ['assets/audio/spin-tick.mp3', 'assets/audio/spin-tick.wav'], vol: 0.35 },
    win:  { files: ['assets/audio/spin-win.mp3',  'assets/audio/spin-win.wav'],  vol: 0.8 }
  };
  var busy = false, sfxSrc = {}, sfxAudio = {}, sfxLoadPromise = {}, lastTickAt = 0, cdTimer = null;

  function P(){ try { return userProfile; } catch (e) { return null; } }
  function ensure(p){
    if (!Array.isArray(p.themeOwned)) p.themeOwned = [];
    if (!p.themeActive) p.themeActive = 'default';
    return p;
  }
  function owns(id){ var p = P(); return !!(p && Array.isArray(p.themeOwned) && p.themeOwned.indexOf(id) !== -1); }
  function swatchCss(t){
    if (t.type === 'plain') return t.a;
    if (t.type === 'grad') return 'linear-gradient(' + (t.angle || 135) + 'deg,' + t.a + ',' + t.b + ')';
    if (t.type === 'cplain') return 'conic-gradient(#ef4444,#facc15,#4ade80,#22d3ee,#3b82f6,#d946ef,#ef4444)';
    return 'linear-gradient(135deg,#f43f5e,#8b5cf6,#06b6d4)';
  }
  function resolve(id){
    var p = P() || {};
    if (id === 'custom-plain') return { t: 'plain', a: p.themeCustomPlain || '#8b5cf6' };
    if (id === 'custom-grad'){ var g = p.themeCustomGrad || { a: '#f43f5e', b: '#8b5cf6', angle: 135 }; return { t: 'grad', a: g.a, b: g.b, angle: g.angle }; }
    var t = BYID[id];
    if (t) return t.type === 'plain' ? { t: 'plain', a: t.a } : { t: 'grad', a: t.a, b: t.b, angle: t.angle || 135 };
    return { t: 'plain', a: '#10b981' };
  }
  function darken(hex){
    try {
      var m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
      var n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      var f = function(x){ return Math.max(0, Math.round(x * 0.85)).toString(16).padStart(2, '0'); };
      return '#' + f(r) + f(g) + f(b);
    } catch (e) { return hex; }
  }

  function sfLogoFilter(hex){
    try {
      hex = String(hex || '#13c42e').replace('#','');
      if (hex.length === 3) hex = hex.split('').map(function(c){ return c + c; }).join('');
      var r = parseInt(hex.slice(0,2),16)/255, g = parseInt(hex.slice(2,4),16)/255, b = parseInt(hex.slice(4,6),16)/255;
      var max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
      var h = 0;
      if (d){
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60; if (h < 0) h += 360;
      }
      var l = (max + min) / 2;
      var s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      // source file is #13C42E ≈ hue 128, sat 0.82, light 0.42
      var hue = h - 128;
      var sat = Math.max(0, Math.min(220, (s / 0.82) * 100));
      var bri = Math.max(0.45, Math.min(1.7, l / 0.42));
      return 'hue-rotate(' + hue.toFixed(1) + 'deg) saturate(' + sat.toFixed(0) + '%) brightness(' + bri.toFixed(2) + ')';
    } catch (e) { return 'none'; }
  }
  function apply(){
    var p = P(), root = document.documentElement;
    var id = 'default';
    if (p){ ensure(p); id = p.themeActive; if (id !== 'default' && !owns(id)) id = 'default'; }
    var r = resolve(id);
    root.style.setProperty('--brand-custom', r.a);
    root.style.setProperty('--brand-600', darken(r.a));
    if (r.t === 'grad'){
      var g = 'linear-gradient(' + (r.angle == null ? 135 : r.angle) + 'deg,' + r.a + ',' + r.b + ')';
      root.style.setProperty('--sf-grad', g);
      // Gradient themes: button uses the theme gradient, bar uses a vertical version of it
      root.style.setProperty('--sf-theme-bg', g);
      root.style.setProperty('--sf-theme-bar', 'linear-gradient(0deg,' + r.a + ',' + r.b + ')');
      root.style.setProperty('--sf-logo-b', r.b);
      root.classList.add('sf-grad');
    } else {
      root.classList.remove('sf-grad');
      root.style.removeProperty('--sf-grad');
      // Plain / custom solid themes: button is the solid color, bar is a darker->color vertical gradient
      root.style.setProperty('--sf-theme-bg', r.a);
      root.style.setProperty('--sf-theme-bar', 'linear-gradient(0deg,' + darken(r.a) + ',' + r.a + ')');
      root.style.setProperty('--sf-logo-b', r.a);
    }
    return r;
  }
  function saveWithTimeout(promise, ms){
    return Promise.race([
      Promise.resolve(promise).catch(function(){}),
      new Promise(function(resolve){ setTimeout(resolve, ms); })
    ]);
  }
  async function save(waitForCloud){
    var p = P(); if (!p) return;
    p.themeAt = Date.now();
    try { p.customColor = resolve(p.themeActive === 'default' || !owns(p.themeActive) ? 'default' : p.themeActive).a; } catch (e) {}
    try { await saveWithTimeout(saveAccountData(), 3000); } catch (e) {}
    try {
      if (typeof saveUserToServerV092 === 'function'){
        var cloudSave = saveUserToServerV092();
        if (waitForCloud === false){ if (cloudSave && cloudSave.catch) cloudSave.catch(function(){}); }
        else await saveWithTimeout(cloudSave, 3000);
      }
    } catch (e) {}
  }
  /* Run after login and after a cloud restore: fixes missing fields, gives old "Custom Accent Color" buyers the Custom Color theme, applies the theme */
  function boot(){
    var p = P(); if (!p) return;
    var fresh = !Array.isArray(p.themeOwned);
    ensure(p);
    if (p.unlockedItems && p.unlockedItems.color && p.themeOwned.indexOf('custom-plain') === -1){
      p.themeOwned.push('custom-plain');
      if (!p.themeCustomPlain) p.themeCustomPlain = p.customColor || '#10b981';
      if (fresh && p.customColor) p.themeActive = 'custom-plain';
    }
    apply();
    try { renderSettings(); refreshUI(); } catch (e) {}
  }
  function refreshUI(){
    var p = P(); if (!p) return; ensure(p);
    var el = document.getElementById('themeShopProgress');
    if (el) el.textContent = 'Collected ' + p.themeOwned.length + '/' + THEMES.length;
    var left = pool(), tw = left.reduce(function(n, t){ return n + t.w; }, 0);
    var od = document.getElementById('themeShopOdds');
    if (od){
      if (!left.length) od.textContent = 'Every theme collected!';
      else {
        var g = { plain: [0, 0], grad: [0, 0] }, parts = [];
        left.forEach(function(t){ if (g[t.type]){ g[t.type][0]++; g[t.type][1] = Math.round(t.w / tw * 1000) / 10; } });
        if (g.plain[0]) parts.push('plain ' + g.plain[1] + '% each (' + g.plain[0] + ' left)');
        if (g.grad[0]) parts.push('gradient ' + g.grad[1] + '% each (' + g.grad[0] + ' left)');
        left.forEach(function(t){ if (t.type === 'cplain') parts.push('Custom Color ' + Math.round(t.w / tw * 1000) / 10 + '%'); if (t.type === 'cgrad') parts.push('Custom Gradient ' + Math.round(t.w / tw * 1000) / 10 + '%'); });
        od.textContent = 'Odds: ' + parts.join(' · ') + ' (owned themes are removed)';
      }
    }
    var btn = document.getElementById('shopBtn-color');
    var wait = Math.max(0, (p.themeSpinReadyAt || 0) - Date.now());
    if (btn){
      if (!left.length){ btn.textContent = 'All Themes Collected'; btn.disabled = true; btn.style.opacity = '.6'; btn.style.cursor = 'default'; }
      else if (wait > 0){ btn.textContent = 'Next spin in ' + fmt(wait); btn.disabled = true; btn.style.opacity = '.6'; btn.style.cursor = 'default'; }
      else { btn.textContent = 'Spin for a Theme'; btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; }
    }
    if (wait > 0 && left.length && !cdTimer){
      cdTimer = setInterval(function(){
        var q = P(); var w = q ? Math.max(0, (q.themeSpinReadyAt || 0) - Date.now()) : 0;
        if (w <= 0){ clearInterval(cdTimer); cdTimer = null; }
        try { refreshUI(); } catch (e) {}
      }, 1000);
    }
  }
  function fmt(ms){ var t = Math.ceil(ms / 1000), m = Math.floor(t / 60), sec = t % 60; return m + ':' + (sec < 10 ? '0' : '') + sec; }
  function renderSettings(){
    var p = P(); var box = document.getElementById('themeCollectionGrid'); if (!p || !box) return;
    ensure(p);
    var items = [{ id: 'default', name: 'Default Emerald', type: 'plain', a: '#10b981' }].concat(THEMES);
    box.innerHTML = '';
    items.forEach(function(t){
      var isOwned = t.id === 'default' || owns(t.id);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sf-theme-sw' + (p.themeActive === t.id ? ' active' : '') + (isOwned ? '' : ' locked');
      b.style.background = (t.id === 'custom-plain' && isOwned) ? (p.themeCustomPlain || swatchCss(t)) : (t.id === 'custom-grad' && isOwned && p.themeCustomGrad ? 'linear-gradient(' + p.themeCustomGrad.angle + 'deg,' + p.themeCustomGrad.a + ',' + p.themeCustomGrad.b + ')' : swatchCss(t));
      b.title = isOwned ? t.name : t.name + ' (locked - win it in the Theme Spinner)';
      if (isOwned) b.onclick = function(){ window.sfThemeEquip(t.id); };
      box.appendChild(b);
    });
    var st = document.getElementById('colorThemeStatus');
    if (st){ st.textContent = 'Collected ' + p.themeOwned.length + '/' + THEMES.length; st.className = p.themeOwned.length ? 'text-emerald-500 text-[10px]' : 'text-slate-400 text-[10px]'; }
    var hint = document.getElementById('themeLockedHint'); if (hint) hint.classList.toggle('hidden', p.themeOwned.length > 0);
    var rp = document.getElementById('themeCustomPlainRow'), rg = document.getElementById('themeCustomGradRow');
    if (rp){ rp.classList.toggle('hidden', !owns('custom-plain')); var ci = document.getElementById('settingsCustomColor'); if (ci) ci.value = p.themeCustomPlain || '#8b5cf6'; }
    if (rg){
      rg.classList.toggle('hidden', !owns('custom-grad'));
      var g = p.themeCustomGrad || { a: '#f43f5e', b: '#8b5cf6', angle: 135 };
      var ga = document.getElementById('themeGradA'), gb = document.getElementById('themeGradB'), gr = document.getElementById('themeGradAngle');
      if (ga) ga.value = g.a; if (gb) gb.value = g.b; if (gr) gr.value = g.angle;
      window.sfThemeGradPreview();
    }
  }
  window.sfThemeGradPreview = function(){
    var a = document.getElementById('themeGradA'), b = document.getElementById('themeGradB'), r = document.getElementById('themeGradAngle'), pv = document.getElementById('themeGradPreview');
    if (a && b && r && pv) pv.style.background = 'linear-gradient(' + r.value + 'deg,' + a.value + ',' + b.value + ')';
  };
  window.sfThemeEquip = async function(id){
    var p = P(); if (!p) return; ensure(p);
    if (id !== 'default' && !owns(id)) return;
    p.themeActive = id; apply(); renderSettings(); await save();
  };
  window.sfThemeSetCustomPlain = async function(hex){
    var p = P(); if (!p || !owns('custom-plain')) return alert('Win the Custom Color theme in the Theme Spinner first.');
    p.themeCustomPlain = hex; p.themeActive = 'custom-plain'; apply(); renderSettings(); await save();
  };
  window.sfThemeApplyCustomGrad = async function(){
    var p = P(); if (!p || !owns('custom-grad')) return alert('Win the Custom Gradient theme in the Theme Spinner first.');
    p.themeCustomGrad = { a: document.getElementById('themeGradA').value, b: document.getElementById('themeGradB').value, angle: parseInt(document.getElementById('themeGradAngle').value, 10) || 0 };
    p.themeActive = 'custom-grad'; apply(); renderSettings(); await save();
  };
  window.sfThemeBoot = boot; window.sfThemeApply = apply; window.sfThemeRefreshUI = function(){ renderSettings(); refreshUI(); };

  /* ---------- spinner ---------- */
  /* Themes you already own are removed from the pool, so every remaining theme gets a higher chance */
  function pool(){ return THEMES.filter(function(t){ return !owns(t.id); }); }
  function roll(list){
    list = (list && list.length) ? list : THEMES;
    var tw = list.reduce(function(n, t){ return n + t.w; }, 0);
    var a = new Uint32Array(1); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : (a[0] = Math.random() * 4294967296);
    var x = (a[0] / 4294967296) * tw;
    for (var i = 0; i < list.length; i++){ x -= list[i].w; if (x < 0) return list[i]; }
    return list[0];
  }
  function cardHtml(t){
    var r = RAR[t.r];
    return '<div class="sfsp-card" style="background:' + r.bg + '"><div class="sfsp-sw" style="background:' + swatchCss(t) + '"></div><div class="sfsp-name">' + t.name + '</div><div class="sfsp-rar" style="color:' + r.color + '">' + r.label + '</div></div>';
  }
  function loadSfx(name){
    if (sfxSrc[name]) return Promise.resolve(true);
    if (sfxLoadPromise[name]) return sfxLoadPromise[name];
    sfxSrc[name] = null;
    var list = SFX[name].files.slice();
    sfxLoadPromise[name] = new Promise(function(resolve){
      (function next(){
        if (!list.length){ resolve(false); return; }
        var u = list.shift(), a = new Audio(), done = false;
        function ready(){
          if (done) return; done = true;
          sfxSrc[name] = u; sfxAudio[name] = a;
          resolve(true);
        }
        function fail(){
          if (done) return; done = true;
          next();
        }
        a.preload = 'auto';
        a.addEventListener('canplay', ready, { once: true });
        a.addEventListener('canplaythrough', ready, { once: true });
        a.addEventListener('error', fail, { once: true });
        a.src = u;
        try { a.load(); } catch (e) { fail(); return; }
        if (a.readyState >= 3) ready();
      })();
    });
    return sfxLoadPromise[name];
  }
  function prepareSpinSfx(){
    try { return Promise.all([loadSfx('tick'), loadSfx('win')]); }
    catch (e) { return Promise.resolve([false, false]); }
  }
  window.sfPrepareSpinSfx = prepareSpinSfx;
  function playSfx(name){
    var src = sfxSrc[name]; if (!src) return;
    try {
      var base = sfxAudio[name];
      var a = base ? base.cloneNode() : new Audio(src);
      a.preload = 'auto'; a.volume = SFX[name].vol;
      var pr = a.play(); if (pr && pr.catch) pr.catch(function(){});
    } catch (e) {}
  }
  function tick(){ var n = Date.now(); if (n - lastTickAt < 45) return; lastTickAt = n; playSfx('tick'); }
  function fanfare(){ playSfx('win'); }
  function confetti(t){
    var box = document.getElementById('sfSpConfetti'); if (!box) return; box.innerHTML = '';
    var cols = [t.a || '#facc15', t.b || '#fde047', '#ffffff', '#facc15', '#f472b6', '#38bdf8'];
    for (var i = 0; i < 70; i++){
      var el = document.createElement('i');
      el.style.left = Math.random() * 100 + '%'; el.style.background = cols[i % cols.length];
      el.style.animationDelay = (Math.random() * 0.5) + 's'; el.style.animationDuration = (1.6 + Math.random() * 0.8) + 's';
      box.appendChild(el);
    }
    setTimeout(function(){ box.innerHTML = ''; }, 2900);
  }
  function themeOpts(){
    return {
      title: 'Theme Spinner', pool: pool, card: cardHtml, apply: apply,
      result: function(win){
        var r = RAR[win.r], p = P(), dup = window._sfThemeLastDup;
        return '<div style="font-size:24px;font-weight:800">🎉 ' + win.name + '</div><div style="font-weight:700;color:' + r.color + '">' + r.label + (dup ? ' · duplicate - re-equipped' : ' · new theme equipped!') + '</div><div style="font-size:12px;opacity:.7;margin-top:4px">Collected ' + ((p && p.themeOwned) ? p.themeOwned.length : 0) + '/' + THEMES.length + (win.type === 'cplain' || win.type === 'cgrad' ? ' · pick your own in Settings → Theme' : '') + '</div>';
      },
      done: function(){ renderSettings(); refreshUI(); updateStats(); }
    };
  }
  function runSpin(win, o){
    o = o || themeOpts();
    var modal = document.getElementById('sfSpinModal'), track = document.getElementById('sfSpTrack'), vp = document.getElementById('sfSpViewport');
    var res = document.getElementById('sfSpResult'), done = document.getElementById('sfSpDone'), wrap = modal.querySelector('.sfsp-wrap');
    wrap.classList.remove('sfsp-done'); res.classList.remove('show'); res.innerHTML = ''; done.style.display = 'none'; done.className = 'bg-brand-500';
    var tt = modal.querySelector('.sfsp-title'); if (tt) tt.textContent = o.title;
    var html = '';
    var fill = o.pool(); if (!fill.some(function(t){ return t.id === win.id; })) fill.push(win);
    for (var i = 0; i < TOTAL; i++) html += o.card(i === WIN_IDX ? win : roll(fill));
    track.innerHTML = html;
    modal.classList.add('sfsp-open');
    track.style.transition = 'none'; track.style.transform = 'translateX(0px)'; void track.offsetWidth;
    var vpW = vp.clientWidth, jitter = (Math.random() - 0.5) * CARD * 0.6;
    var target = WIN_IDX * (CARD + GAP) + CARD / 2 - vpW / 2 + jitter;
    var finished = false, last = -1, running = true;
    function loop(){
      if (!running) return;
      try { var x = -new DOMMatrix(getComputedStyle(track).transform).m41, idx = Math.floor((x + vpW / 2) / (CARD + GAP)); if (idx !== last){ last = idx; tick(); } } catch (e) {}
      requestAnimationFrame(loop);
    }
    track.style.transition = 'transform ' + SPIN_MS + 'ms cubic-bezier(0.08,0.62,0.12,1)';
    track.style.transform = 'translateX(' + (-target) + 'px)';
    requestAnimationFrame(loop);
    function reveal(){
      if (finished) return; finished = true; running = false;
      try {
        track.style.transition = 'none';
        track.children[WIN_IDX].classList.add('sfsp-win'); wrap.classList.add('sfsp-done');
        o.apply(); fanfare(); confetti(win);
        res.innerHTML = o.result(win);
        res.classList.add('show');
      } catch (e) { console.error('Spin reveal failed:', e); }
      setTimeout(function(){ done.style.display = 'inline-block'; busy = false; try { o.done(); } catch (e) {} }, FANFARE_MS);
    }
    track.addEventListener('transitionend', function h(e){ if (e.target === track){ track.removeEventListener('transitionend', h); reveal(); } });
    setTimeout(reveal, SPIN_MS + 120);
  }
  window.sfThemeCloseSpin = function(){ if (busy) return; document.getElementById('sfSpinModal').classList.remove('sfsp-open'); try { renderSettings(); refreshUI(); renderFontSettings(); refreshFontUI(); } catch (e) {} };
  window.sfThemeBuySpin = async function(){
    if (busy) return;
    var p = P(); if (!p) return; ensure(p);
    var left = pool();
    if (!left.length) return alert('You have already collected every theme!');
    var wait = (p.themeSpinReadyAt || 0) - Date.now();
    if (wait > 0) return alert('Theme spin is on cooldown. Next spin in ' + fmt(wait) + '.');
    if ((p.coins || 0) < COST) return alert('Insufficient coins! A theme spin costs ' + COST + ' coins.');
    var prevCoins = p.coins, prevReady = p.themeSpinReadyAt, prevActive = p.themeActive, prevOwned = p.themeOwned.slice(), spinStarted = false;
    busy = true;
    try {
    try { await sfShowPurchaseLoading(prepareSpinSfx()); } catch (e) {}
    var win = roll(left);
    p.themeSpinReadyAt = Date.now() + COOLDOWN_MS;
    p.coins -= COST;
    window._sfThemeLastDup = owns(win.id);
    if (!window._sfThemeLastDup) p.themeOwned.push(win.id);
    if (win.id === 'custom-plain' && !p.themeCustomPlain) p.themeCustomPlain = '#8b5cf6';
    if (win.id === 'custom-grad' && !p.themeCustomGrad) p.themeCustomGrad = { a: '#f43f5e', b: '#8b5cf6', angle: 135 };
    p.themeActive = win.id;
    /* saved BEFORE the animation, so the prize can never be lost if the page closes mid-spin; the look changes when the reel stops */
    await save(false);
    try { updateStats(); } catch (e) {}
    try { playPurchaseSfx(); } catch (e) {}
    runSpin(win, themeOpts());
    spinStarted = true;
    } catch (e) {
      if (!spinStarted){
        p.coins = prevCoins; p.themeSpinReadyAt = prevReady; p.themeActive = prevActive; p.themeOwned = prevOwned;
        try { updateStats(); refreshUI(); } catch (_) {}
      }
      busy = false;
      try { document.getElementById('sfSpinModal').classList.remove('sfsp-open'); } catch (_) {}
      console.error('Theme spin could not start:', e);
      alert('Spin could not start. Please try again.');
    }
  };
  document.addEventListener('DOMContentLoaded', function(){ try { refreshUI(); } catch (e) {} });

  /* ================= FONT SPINNER ================= */
  /* The 3 rarest fonts are the 3 most popular Google Fonts (by all-time views): Roboto, Open Sans, Lato. */
  var FONTS = [
    { id: 'raleway', name: 'Raleway', css: "'Raleway', sans-serif", w: 11, r: 'common' },
    { id: 'merriweather', name: 'Merriweather', css: "'Merriweather', serif", w: 11, r: 'common' },
    { id: 'playfair', name: 'Playfair Display', css: "'Playfair Display', serif", w: 11, r: 'common' },
    { id: 'pacifico', name: 'Pacifico', css: "'Pacifico', cursive", w: 11, r: 'common' },
    { id: 'lobster', name: 'Lobster', css: "'Lobster', cursive", w: 11, r: 'common' },
    { id: 'pressstart2p', name: 'Press Start 2P', css: "'Press Start 2P', cursive", w: 11, r: 'common' },
    { id: 'poppins', name: 'Poppins', css: "'Poppins', sans-serif", w: 8, r: 'rare' },
    { id: 'montserrat', name: 'Montserrat', css: "'Montserrat', sans-serif", w: 8, r: 'rare' },
    { id: 'oswald', name: 'Oswald', css: "'Oswald', sans-serif", w: 8, r: 'rare' },
    { id: 'lato', name: 'Lato', css: "'Lato', sans-serif", w: 4, r: 'mythical' },
    { id: 'opensans', name: 'Open Sans', css: "'Open Sans', sans-serif", w: 3, r: 'mythical' },
    { id: 'roboto', name: 'Roboto', css: "'Roboto', sans-serif", w: 2, r: 'mythical' }
  ];
  var FBYID = {}; FONTS.forEach(function(f){ FBYID[f.id] = f; });
  var LEGACY_FONTS = ['poppins', 'montserrat', 'roboto', 'oswald', 'playfair', 'pacifico', 'pressstart2p'];
  var fcdTimer = null;
  /* Apply the last used font immediately on open (profile load then confirms/overrides it) */
  (function(){ try { var c = localStorage.getItem('studyforge_custom_font'); if (c){ document.documentElement.style.setProperty('--app-font', c); document.documentElement.classList.add('sf-font-on'); } } catch (e) {} })();

  function fensure(p){ if (!Array.isArray(p.fontOwned)) p.fontOwned = []; if (!p.fontActive) p.fontActive = 'default'; return p; }
  function fowns(id){ var p = P(); return !!(p && Array.isArray(p.fontOwned) && p.fontOwned.indexOf(id) !== -1); }
  function fpool(){ return FONTS.filter(function(f){ return !fowns(f.id); }); }
  function fcss(id){ return FBYID[id] ? FBYID[id].css : "'Inter', sans-serif"; }
  function fontApply(){
    var p = P(), id = 'default';
    if (p){ fensure(p); id = p.fontActive; if (id !== 'default' && !fowns(id)) id = 'default'; }
    var css = fcss(id);
    document.documentElement.style.setProperty('--app-font', css);
    document.documentElement.classList.add('sf-font-on');
    /* clear inline fonts left over from the old Custom Font feature, so the CSS rule controls everything (also later-rendered pages) */
    try { document.querySelectorAll('h1, h2, h3, h4, .font-black, .font-extrabold, #loggedInUserDisplay, #profileUsernameDisplay').forEach(function(el){ if (el.style.fontFamily) el.style.removeProperty('font-family'); }); } catch (e) {}
    try { localStorage.setItem('studyforge_custom_font', css); } catch (e) {}
    if (p) p.customFont = css;
  }
  async function fsave(waitForCloud){
    var p = P(); if (!p) return;
    p.fontAt = Date.now();
    try { await saveWithTimeout(saveAccountData(), 3000); } catch (e) {}
    try {
      if (typeof saveUserToServerV092 === 'function'){
        var cloudSave = saveUserToServerV092();
        if (waitForCloud === false){ if (cloudSave && cloudSave.catch) cloudSave.catch(function(){}); }
        else await saveWithTimeout(cloudSave, 3000);
      }
    } catch (e) {}
  }
  /* Runs after login / cloud restore. People who bought the old "Custom Font" keep the 7 fonts it gave them. */
  function fontBoot(){
    var p = P(); if (!p) return;
    var fresh = !Array.isArray(p.fontOwned);
    fensure(p);
    if (fresh && p.unlockedItems && p.unlockedItems.customFont){
      LEGACY_FONTS.forEach(function(id){ if (p.fontOwned.indexOf(id) === -1) p.fontOwned.push(id); });
      var m = FONTS.filter(function(f){ return f.css === p.customFont; })[0];
      p.fontActive = m ? m.id : 'default';
    }
    fontApply();
    try { renderFontSettings(); refreshFontUI(); } catch (e) {}
  }
  function fontOddsText(left){
    if (!left.length) return 'Every font collected!';
    var tw = left.reduce(function(n, f){ return n + f.w; }, 0), parts = [];
    ['common', 'rare', 'mythical'].forEach(function(k){
      var g = left.filter(function(f){ return f.r === k; }); if (!g.length) return;
      var pc = function(f){ return Math.round(f.w / tw * 1000) / 10; };
      var same = g.every(function(f){ return f.w === g[0].w; });
      parts.push(RAR[k].label + ' ' + (same ? pc(g[0]) + '% each (' + g.length + ' left)' : g.map(function(f){ return f.name + ' ' + pc(f) + '%'; }).join(', ')));
    });
    return 'Odds: ' + parts.join(' · ') + ' (owned fonts are removed)';
  }
  function refreshFontUI(){
    var p = P(); if (!p) return; fensure(p);
    var el = document.getElementById('fontShopProgress');
    if (el) el.textContent = 'Collected ' + p.fontOwned.length + '/' + FONTS.length;
    var left = fpool();
    var od = document.getElementById('fontShopOdds'); if (od) od.textContent = fontOddsText(left);
    var st = document.getElementById('fontCollectedStatus'); if (st) st.textContent = 'Collected ' + p.fontOwned.length + '/' + FONTS.length;
    var btn = document.getElementById('shopBtn-customFont');
    var wait = Math.max(0, (p.fontSpinReadyAt || 0) - Date.now());
    if (btn){
      if (!left.length){ btn.textContent = 'All Fonts Collected'; btn.disabled = true; btn.style.opacity = '.6'; btn.style.cursor = 'default'; }
      else if (wait > 0){ btn.textContent = 'Next spin in ' + fmt(wait); btn.disabled = true; btn.style.opacity = '.6'; btn.style.cursor = 'default'; }
      else { btn.textContent = 'Spin for a Font'; btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; }
    }
    if (wait > 0 && left.length && !fcdTimer){
      fcdTimer = setInterval(function(){
        var q = P(); var w = q ? Math.max(0, (q.fontSpinReadyAt || 0) - Date.now()) : 0;
        if (w <= 0){ clearInterval(fcdTimer); fcdTimer = null; }
        try { refreshFontUI(); } catch (e) {}
      }, 1000);
    }
  }
  function renderFontSettings(){
    var p = P(); var box = document.getElementById('fontCollectionGrid'); if (!p || !box) return;
    fensure(p);
    var items = [{ id: 'default', name: 'Inter (Default)', css: "'Inter', sans-serif" }].concat(FONTS);
    box.innerHTML = '';
    items.forEach(function(f){
      var isOwned = f.id === 'default' || fowns(f.id);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sf-font-tile' + (p.fontActive === f.id ? ' active' : '') + (isOwned ? '' : ' locked');
      b.title = isOwned ? f.name : f.name + ' (locked - win it in the Font Spinner)';
      b.innerHTML = '<span class="sf-font-aa" style="font-family:' + f.css + '">Aa</span><span class="sf-font-nm">' + f.name.replace(' (Default)', '') + '</span>';
      if (isOwned) b.onclick = function(){ window.sfFontEquip(f.id); };
      box.appendChild(b);
    });
  }
  window.sfFontEquip = async function(id){
    var p = P(); if (!p) return; fensure(p);
    if (id !== 'default' && !fowns(id)) return;
    p.fontActive = id; fontApply(); renderFontSettings(); await fsave();
  };
  window.sfFontBoot = fontBoot; window.sfFontApply = fontApply; window.sfFontRefreshUI = function(){ renderFontSettings(); refreshFontUI(); };
  function fcard(f){
    var r = RAR[f.r];
    return '<div class="sfsp-card" style="background:' + r.bg + '"><div class="sfsp-sw" style="background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;font-family:' + f.css + ';font-size:38px;font-weight:700;color:#fff">Aa</div><div class="sfsp-name" style="font-family:' + f.css + '">' + f.name + '</div><div class="sfsp-rar" style="color:' + r.color + '">' + r.label + '</div></div>';
  }
  function fontOpts(){
    return {
      title: 'Font Spinner', pool: fpool, card: fcard, apply: fontApply,
      result: function(win){
        var r = RAR[win.r], p = P();
        return '<div style="font-size:24px;font-weight:800;font-family:' + win.css + '">🎉 ' + win.name + '</div><div style="font-weight:700;color:' + r.color + '">' + r.label + ' · new font equipped!</div><div style="font-size:12px;opacity:.7;margin-top:4px">Collected ' + ((p && p.fontOwned) ? p.fontOwned.length : 0) + '/' + FONTS.length + (win.r === 'mythical' ? ' · one of the 3 most popular Google Fonts!' : '') + '</div>';
      },
      done: function(){ renderFontSettings(); refreshFontUI(); updateStats(); }
    };
  }
  window.sfFontBuySpin = async function(){
    if (busy) return;
    var p = P(); if (!p) return; fensure(p);
    var left = fpool();
    if (!left.length) return alert('You have already collected every font!');
    var wait = (p.fontSpinReadyAt || 0) - Date.now();
    if (wait > 0) return alert('Font spin is on cooldown. Next spin in ' + fmt(wait) + '.');
    if ((p.coins || 0) < COST) return alert('Insufficient coins! A font spin costs ' + COST + ' coins.');
    var prevCoins = p.coins, prevReady = p.fontSpinReadyAt, prevActive = p.fontActive, prevOwned = p.fontOwned.slice(), spinStarted = false;
    busy = true;
    try {
    try { await sfShowPurchaseLoading(prepareSpinSfx()); } catch (e) {}
    try { FONTS.forEach(function(f){ document.fonts.load('700 28px ' + f.css); }); } catch (e) {}
    var win = roll(left);
    p.fontSpinReadyAt = Date.now() + COOLDOWN_MS;
    p.coins -= COST;
    p.fontOwned.push(win.id);
    p.fontActive = win.id;
    /* saved BEFORE the animation, so the prize can never be lost; the font changes when the reel stops */
    await fsave(false);
    try { updateStats(); } catch (e) {}
    try { playPurchaseSfx(); } catch (e) {}
    runSpin(win, fontOpts());
    spinStarted = true;
    } catch (e) {
      if (!spinStarted){
        p.coins = prevCoins; p.fontSpinReadyAt = prevReady; p.fontActive = prevActive; p.fontOwned = prevOwned;
        try { updateStats(); refreshFontUI(); } catch (_) {}
      }
      busy = false;
      try { document.getElementById('sfSpinModal').classList.remove('sfsp-open'); } catch (_) {}
      console.error('Font spin could not start:', e);
      alert('Spin could not start. Please try again.');
    }
  };
  document.addEventListener('DOMContentLoaded', function(){ try { refreshFontUI(); } catch (e) {} });
  window.addEventListener('load', function(){ try { var p = P(); if (p && (typeof currentUser !== 'undefined') && currentUser){ fontBoot(); boot(); } } catch (e) {} });
})();
