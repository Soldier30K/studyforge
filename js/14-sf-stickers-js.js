
/* Answer stickers: NICE -> NICE -> SICK on correct streak, OOF -> BAD on wrong streak.
   Put assets/images/NICE.png, assets/images/SICK.png, assets/images/OOF.png, assets/images/BAD.png in the same folder as this HTML file. */
(function(){
  const streak = { quiz:{good:0,bad:0}, flash:{good:0,bad:0} };
  const FALLBACK = { 'assets/images/NICE.png':'👍', 'assets/images/SICK.png':'🔥', 'assets/images/OOF.png':'😬', 'assets/images/BAD.png':'💀' };
  let layer = null, live = 0, raf = 0;

  function getLayer(){
    if (!layer){ layer = document.createElement('div'); layer.id = 'sfStickerLayer'; document.body.appendChild(layer); }
    return layer;
  }
  // Keep the layer glued to the content box: right of the sidebar, under the header.
  function syncLayer(){
    const l = getLayer();
    const aside = document.querySelector('aside.sticky');
    const header = document.querySelector('header');
    let left = 0;
    if (aside){
      const r = aside.getBoundingClientRect();
      if (r.width > 0 && getComputedStyle(aside).display !== 'none') left = Math.max(0, r.right);
    }
    const top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 65;
    l.style.left = left + 'px';
    l.style.top = top + 'px';
  }
  function loop(){
    syncLayer();
    raf = live > 0 ? requestAnimationFrame(loop) : 0;
  }
  window.addEventListener('resize', syncLayer);

  function spawn(file){
    syncLayer();
    const l = getLayer();
    const el = document.createElement('img');
    el.className = 'sf-sticker';
    el.alt = '';
    el.src = file;
    el.onerror = function(){
      const sp = document.createElement('div');
      sp.className = 'sf-sticker sf-sticker-fallback';
      sp.textContent = FALLBACK[file] || '';
      el.replaceWith(sp);
      setTimeout(()=>sp.remove(), 900);
    };
    l.appendChild(el);
    live++;
    if (!raf) raf = requestAnimationFrame(loop);
    setTimeout(()=>{ el.remove(); live = Math.max(0, live-1); }, 900); // under 1 second
  }

  window.sfSticker = function(correct, mode, index){
    const s = streak[mode] || (streak[mode] = {good:0,bad:0});
    if (index === 0){ s.good = 0; s.bad = 0; }   // new quiz / deck starts fresh
    let file;
    if (correct){
      s.good++; s.bad = 0;
      file = s.good >= 3 ? 'assets/images/SICK.png' : 'assets/images/NICE.png';
    } else {
      s.bad++; s.good = 0;
      file = s.bad >= 2 ? 'assets/images/BAD.png' : 'assets/images/OOF.png';
    }
    spawn(file);
  };
})();
