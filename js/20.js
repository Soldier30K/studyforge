
(function(){
  var COLORS = { yellow:'#fef08a', pink:'#fbcfe8', blue:'#bfdbfe' };
  var sdb = new Dexie('StudyForgeAI_Sticky');
  sdb.version(1).stores({ notes: '++id, username, status' });

  var notes = [], loadedFor = null, loading = false, zTop = 10, layer = null, saveTimers = {};

  function getLayer(){
    if (!layer){ layer = document.createElement('div'); layer.id = 'sfStickyLayer'; document.body.appendChild(layer); }
    return layer;
  }
  function user(){ return (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null; }
  function toast(m, t){ try{ if (typeof showToastV092 === 'function') showToastV092(m, t||'success'); }catch(e){} }
  function esc(v){ return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function byId(id){ for (var i=0;i<notes.length;i++) if (notes[i].id===id) return notes[i]; return null; }
  function flashSave(n){
    var ic = layer && layer.querySelector('.sfsn[data-id="' + n.id + '"] .sfsn-save');
    if (!ic) return null;
    ic.classList.add('on'); clearTimeout(ic._t);
    return function(){ ic._t = setTimeout(function(){ ic.classList.remove('on'); }, 800); };
  }
  function persist(n){
    var done = flashSave(n);
    return sdb.notes.put(n).catch(function(e){ console.warn('Sticky save failed', e); }).then(function(r){ if (done) done(); return r; });
  }
  function persistSoon(n){ clearTimeout(saveTimers[n.id]); saveTimers[n.id] = setTimeout(function(){ persist(n); }, 350); }

  function clampPos(el, x, y){
    var w = el.offsetWidth || 240;
    return { x: Math.max(0, Math.min(x, window.innerWidth - w)), y: Math.max(14, Math.min(y, window.innerHeight - 50)) };
  }
  function bringFront(el){ el.style.zIndex = ++zTop; }

  function autoGrow(ta){ var min = parseInt(ta.dataset.min || '90', 10); ta.style.height = 'auto'; ta.style.height = Math.max(min, ta.scrollHeight) + 'px'; }

  function renderImgs(n, box){
    var tx = box.previousElementSibling;
    if (tx){ tx.dataset.min = (n.images && n.images.length) ? '24' : '90'; autoGrow(tx); }
    box.innerHTML = '';
    (n.images || []).forEach(function(src, i){
      var w = document.createElement('div'); w.className = 'sfsn-imgw';
      var im = document.createElement('img'); im.src = src; im.alt = '';
      var x = document.createElement('button'); x.className = 'sfsn-imgx'; x.textContent = '✕'; x.title = 'Remove image';
      x.onclick = function(){ n.images.splice(i, 1); renderImgs(n, box); persist(n); };
      w.appendChild(im); w.appendChild(x); box.appendChild(w);
    });
  }

  function shrinkImage(file){
    return new Promise(function(res, rej){
      var fr = new FileReader();
      fr.onerror = function(){ rej(new Error('read failed')); };
      fr.onload = function(){
        var im = new Image();
        im.onerror = function(){ rej(new Error('not an image')); };
        im.onload = function(){
          var max = 1280, s = Math.min(1, max / Math.max(im.width, im.height));
          var c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.78));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function buildNote(n){
    var el = document.createElement('div');
    el.className = 'sfsn'; el.dataset.id = n.id; el.tabIndex = -1;
    el.style.background = COLORS[n.color] || COLORS.yellow;
    var p = clampPos(el, n.x, n.y); el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    bringFront(el);
    el.innerHTML =
      '<div class="sfsn-tape" title="Drag"></div>' +
      '<div class="sfsn-head"><i class="fa-solid fa-floppy-disk sfsn-save" title="Saved"></i>' +
        Object.keys(COLORS).map(function(k){ return '<button class="sfsn-dot" data-c="'+k+'" title="'+k+'" style="background:'+COLORS[k]+';filter:saturate(1.6) brightness(.93)"></button>'; }).join('') +
      '</div>' +
      '<div class="sfsn-body"><textarea class="sfsn-text" rows="1" placeholder="Type your note..." spellcheck="false"></textarea><div class="sfsn-imgs"></div></div>' +
      '<div class="sfsn-foot">' +
        '<button class="sfsn-btn add" title="Add image"><i class="fa-solid fa-image"></i></button>' +
        '<button class="sfsn-btn del" title="Delete or save"><i class="fa-solid fa-trash"></i></button>' +
      '</div>' +
      '<input type="file" accept="image/*" multiple style="display:none">' +
      '<div class="sfsn-ask"><p>What do you want to do with this note?</p>' +
        '<button class="a-del">🗑 Delete it</button><button class="a-save">📌 Save in notes</button><button class="a-no">Cancel</button></div>';

    var ta = el.querySelector('.sfsn-text'), imgs = el.querySelector('.sfsn-imgs'),
        file = el.querySelector('input[type=file]'), ask = el.querySelector('.sfsn-ask');
    ta.value = n.text || '';
    renderImgs(n, imgs);
    setTimeout(function(){ autoGrow(ta); }, 0);

    function setColor(c){
      n.color = c; el.style.background = COLORS[c];
      el.querySelectorAll('.sfsn-dot').forEach(function(d){ d.classList.toggle('on', d.dataset.c === c); });
    }
    setColor(n.color || 'yellow');
    el.querySelectorAll('.sfsn-dot').forEach(function(d){ d.onclick = function(e){ e.stopPropagation(); setColor(d.dataset.c); persist(n); }; });

    ta.addEventListener('input', function(){ n.text = ta.value; autoGrow(ta); persistSoon(n); });
    ta.addEventListener('focus', function(){ bringFront(el); });
    el.addEventListener('pointerdown', function(){ bringFront(el); el.classList.add('pressed'); });
    document.addEventListener('pointerdown', function(ev){ if (!el.contains(ev.target)) el.classList.remove('pressed'); });

    el.querySelector('.add').onclick = function(){ file.click(); };
    async function addFiles(list){
      for (var i = 0; i < list.length; i++){
        try { n.images = n.images || []; n.images.push(await shrinkImage(list[i])); } catch(e){ toast('Could not add that image', 'error'); }
      }
      renderImgs(n, imgs); persist(n);
    }
    file.onchange = async function(){ await addFiles(Array.prototype.slice.call(file.files || [])); file.value = ''; };
    // Paste an image (Ctrl/Cmd+V) while typing in the note; plain text pastes as usual.
    ta.addEventListener('paste', function(e){
      var items = (e.clipboardData && e.clipboardData.items) || [], pics = [];
      for (var i = 0; i < items.length; i++){
        if (items[i].kind === 'file' && items[i].type.indexOf('image/') === 0){ var f = items[i].getAsFile(); if (f) pics.push(f); }
      }
      if (pics.length){ e.preventDefault(); addFiles(pics); }
    });

    el.querySelector('.del').onclick = function(){ ask.classList.add('show'); };
    el.querySelector('.a-no').onclick = function(){ ask.classList.remove('show'); };
    el.querySelector('.a-del').onclick = async function(){
      await sdb.notes.delete(n.id); notes = notes.filter(function(x){ return x.id !== n.id; });
      el.remove(); renderSaved();
    };
    el.querySelector('.a-save').onclick = async function(){
      n.text = ta.value; n.status = 'saved'; await persist(n);
      el.remove(); renderSaved();
    };

    // Dragging (mouse + touch) from the tape or the header strip
    function startDrag(e){
      if (e.target.closest('button')) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = parseFloat(el.style.left), oy = parseFloat(el.style.top);
      el.classList.add('dragging'); bringFront(el); el.classList.add('pressed'); try{ el.focus({preventScroll:true}); }catch(_){}
      function mv(ev){
        var q = clampPos(el, ox + ev.clientX - sx, oy + ev.clientY - sy);
        el.style.left = q.x + 'px'; el.style.top = q.y + 'px';
      }
      function up(){
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
        el.classList.remove('dragging');
        n.x = parseFloat(el.style.left); n.y = parseFloat(el.style.top); persist(n);
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    }
    el.querySelector('.sfsn-tape').addEventListener('pointerdown', startDrag);
    el.querySelector('.sfsn-head').addEventListener('pointerdown', startDrag);

    getLayer().appendChild(el);
    return el;
  }

  function renderBoard(){
    getLayer().innerHTML = '';
    notes.filter(function(n){ return n.status === 'board'; }).forEach(buildNote);
  }

  function renderSaved(){
    var box = document.getElementById('sfStickySaved'); if (!box) return;
    var saved = notes.filter(function(n){ return n.status === 'saved'; });
    if (!saved.length){ box.innerHTML = '<p class="text-[11px] text-slate-400 sm:col-span-2">No saved sticky notes yet. Press the trash button on a note and choose “Save in notes”.</p>'; return; }
    box.innerHTML = saved.map(function(n){
      var imgs = (n.images || []).slice(0, 6).map(function(s){ return '<img src="'+esc(s)+'" alt="">'; }).join('');
      var matLabel = n.materialId ? '✓ Update material' : '📚 Use as material';
      return '<div class="sfsv" data-id="'+n.id+'" style="background:'+(COLORS[n.color]||COLORS.yellow)+'">' +
        '<div class="sfsv-text">'+(n.text ? esc(n.text) : '<i style="opacity:.55">(no text)</i>')+'</div>' +
        (imgs ? '<div class="sfsv-imgs">'+imgs+'</div>' : '') +
        '<div class="sfsv-row"><button data-act="board">📌 Put back on screen</button><button class="mat" data-act="mat">'+matLabel+'</button><button data-act="del">🗑</button></div></div>';
    }).join('');
  }

  async function load(u){
    if (loading) return; loading = true;
    try {
      notes = await sdb.notes.where('username').equals(u).toArray();
      loadedFor = u; renderBoard(); renderSaved();
    } catch(e){ console.warn('Sticky load failed', e); }
    loading = false;
  }

  function dataUrlToFile(src, name){
    var parts = src.split(','), mime = (parts[0].match(/:(.*?);/) || [,'image/jpeg'])[1];
    var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], name, { type: mime });
  }

  // Reads each image with the app's own OCR (same as uploading an image on the Materials page).
  async function ocrImages(n, btn){
    var out = [], failed = 0, imgs = n.images || [];
    n.ocrCache = n.ocrCache || {};
    for (var i = 0; i < imgs.length; i++){
      var src = imgs[i], key = src.length + ':' + src.slice(-40), t = n.ocrCache[key];
      if (t === undefined){
        if (btn) btn.textContent = '⏳ Reading image ' + (i+1) + '/' + imgs.length + '...';
        try {
          if (typeof extractTextFromImage !== 'function') throw new Error('OCR unavailable');
          if (typeof window._sfOcrLastCallAt === 'number'){
            var wait = 6000 - (Date.now() - window._sfOcrLastCallAt);
            if (wait > 0) await new Promise(function(r){ setTimeout(r, wait); });
          }
          window._sfOcrLastCallAt = Date.now();
          t = ((await extractTextFromImage(dataUrlToFile(src, 'sticky-image-' + (i+1) + '.jpg'))) || '').trim();
          n.ocrCache[key] = t;
        } catch(e){ failed++; continue; }
      }
      if (t) out.push('[Image ' + (i+1) + ']\n' + t);
    }
    return { text: out.join('\n\n'), failed: failed };
  }

  async function toMaterial(n, btn){
    var txt = (n.text || '').trim(), hasImgs = (n.images || []).length > 0;
    if (!txt && !hasImgs){ toast('This note is empty', 'error'); return; }
    if (btn){ btn.disabled = true; }
    try {
      var ocr = hasImgs ? await ocrImages(n, btn) : { text: '', failed: 0 };
      var content = [txt, ocr.text].filter(Boolean).join('\n\n');
      if (content.length < 2){
        await persist(n);
        toast(ocr.failed ? 'Could not read the image(s). Check your API key in Settings.' : 'No readable text found in this note', 'error');
        renderSaved(); return;
      }
      var base = (txt || ocr.text).replace(/\[Image \d+\]\n?/g, '').replace(/\s+/g, ' ').trim();
      var name = 'Sticky note - ' + base.slice(0, 32) + (base.length > 32 ? '...' : '');
      var size = (content.length / 1024).toFixed(1) + ' KB';
      var existing = n.materialId ? await db.materials.get(n.materialId) : null;
      if (existing){
        await db.materials.update(n.materialId, { name: name, content: content, size: size });
      } else {
        n.materialId = await db.materials.add({ username: currentUser, name: name, size: size, content: content });
      }
      await persist(n);
      materials = await db.materials.where('username').equals(currentUser).toArray();
      if (typeof renderMaterials === 'function') renderMaterials();
      toast(ocr.failed ? (existing ? 'Material updated' : 'Added to Materials') + ' (' + ocr.failed + ' image(s) could not be read)' : (existing ? 'Material updated' : 'Added to your Materials'));
    } catch(e){ toast('Could not add as material', 'error'); }
    renderSaved();
  }

  document.addEventListener('click', async function(e){
    var b = e.target.closest && e.target.closest('#sfStickySaved [data-act]'); if (!b) return;
    var card = b.closest('.sfsv'), n = byId(Number(card.dataset.id)); if (!n) return;
    var act = b.dataset.act;
    if (act === 'board'){
      n.status = 'board'; n.x = Math.max(20, window.innerWidth - 280); n.y = 110; await persist(n); buildNote(n); renderSaved();
    } else if (act === 'mat'){
      toMaterial(n, b);
    } else if (act === 'del'){
      if (!confirm('Delete this saved sticky note permanently?')) return;
      await sdb.notes.delete(n.id); notes = notes.filter(function(x){ return x.id !== n.id; }); renderSaved();
    }
  });

  window.sfStickyCreate = async function(){
    var u = user(); if (!u){ toast('Please log in first', 'error'); return; }
    if (loadedFor !== u) await load(u);
    var count = notes.filter(function(n){ return n.status === 'board'; }).length;
    var n = { username: u, text: '', color: 'yellow', images: [], status: 'board',
              x: Math.max(20, window.innerWidth - 290 - (count % 6) * 26), y: 120 + (count % 6) * 26, created: Date.now() };
    n.id = await sdb.notes.add(n);
    notes.push(n);
    var el = buildNote(n);
    var ta = el.querySelector('.sfsn-text'); if (ta) ta.focus();
  };

  // Notes only show while the Note Maker tab is visible and someone is logged in.
  function tick(){
    var tab = document.getElementById('content-notemaker');
    var u = user();
    var vis = !!(tab && tab.offsetParent !== null && u);
    getLayer().style.display = vis ? 'block' : 'none';
    if (vis && loadedFor !== u) load(u);
    if (!u && loadedFor){ loadedFor = null; notes = []; getLayer().innerHTML = ''; renderSaved(); }
  }
  setInterval(tick, 400);
  window.addEventListener('resize', function(){
    getLayer().querySelectorAll('.sfsn').forEach(function(el){
      var p = clampPos(el, parseFloat(el.style.left), parseFloat(el.style.top)); el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    });
  });
})();
