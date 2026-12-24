
/* ===== V1.31 Guided spotlight tour: the screen dims except the current step; Back / Next / Skip on every step ===== */
(function(){
  const $ = s => document.querySelector(s);
  const panel = t => document.querySelector('#content-' + t + ' .glass-panel') || document.getElementById('content-' + t);
  const shown = el => !!el && el.offsetParent !== null && !el.closest('.hidden');
  const name = g => g === 'quiz' ? 'AI Quiz' : 'Flashcards';
  // V1.60: the deck card created after this step opened (newest deck is the last card in the grid)
  const newDeckCard = () => {
    try {
      if (typeof decks === 'undefined' || decks.length <= (S.deckBase || 0)) return null;
      const g = document.getElementById('deckGrid'); if (!g) return null;
      const btns = g.querySelectorAll('button[onclick^="openReviewDeck"]'); if (!btns.length) return null;
      const b = btns[btns.length - 1];
      return b.closest('.glass-panel') || b.parentElement;
    } catch(e){ return null; }
  };
  // V1.60: where the person is inside the flashcard step: create -> open -> study -> done
  const fcPhase = () => {
    if (S.scored.flashcards) return 'done';
    if (shown(document.getElementById('deckReviewView')) || shown(document.getElementById('deckResultContainer'))) return 'study';
    return newDeckCard() ? 'open' : 'create';
  };
  const syncPulse = () => {
    let btn = null;
    try { if (S.on && S.id === 'play' && S.game === 'flashcards' && fcPhase() === 'open') { const c = newDeckCard(); btn = c && c.querySelector('button[onclick^="openReviewDeck"]'); } } catch(e){}
    document.querySelectorAll('.sf-tour-pulse').forEach(e => { if (e !== btn) e.classList.remove('sf-tour-pulse'); });
    if (btn) btn.classList.add('sf-tour-pulse');
  };
  const S = { on: false, id: null, hist: [], game: null, played: [], scored: {}, enteredAt: 0, raf: 0, els: null };

  // know when a quiz / flashcard round is finished
  const orig = window._sfFoldScore;
  if (typeof orig === 'function') window._sfFoldScore = function(kind){ try { if (S.on) S.scored[kind] = true; } catch(e){} return orig.apply(this, arguments); };

  const STEPS = {
    intro:   { hero: true, title: '', text: 'This tour walks you through studying with StudyForge, one step at a time. You can go Back, or Skip whenever you like.', next: 'guideChoose' },
    guideChoose: { tab: 'guide', target: () => panel('guide'),
               onEnter: () => { window._sfTourGuideOpened = false; },
               title: 'How to get an API key', text: 'Before we set up your key, open one of the two Guide cards below (Gemini or Groq) to see how to get a free key. Next unlocks after you choose one.',
               wait: () => !!window._sfTourGuideOpened, waitText: 'Open a Guide card (Gemini or Groq)…', next: 'keys' },
    keys:    { above: true, target: () => { const k = $('#settingsApiKey'); return k ? k.closest('.grid') : $('#settingsModal'); },
               onEnter: () => { try { openSettingsModal(); S.settings = true; } catch(e){} },
               title: 'Set up your AI key', text: 'StudyForge’s AI features run on your own API key. Paste a key into one of these fields, for example a free Gemini key. The Guide page explains how to get one.',
               wait: () => typeof sfHasAnyAiKeyV126 === 'function' ? sfHasAnyAiKeyV126() : true, waitText: 'Waiting for a key…', next: 'keyTest' },
    keyTest: { above: true, target: () => { const r = $('#_sfKeyTestResult'); return r ? r.parentElement : null; },
               onEnter: () => { const r = $('#_sfKeyTestResult'); if (r) r.textContent = ''; },
               title: 'Test your key', text: 'Press the Test button for the key you added. Next unlocks once the test works.',
               wait: () => { const r = $('#_sfKeyTestResult'); return !!r && r.style.color === 'green' && r.textContent.trim() !== ''; }, waitText: 'Waiting for a successful test…', next: 'upload' },
    upload:  { tab: 'upload', target: () => ($('#manualMaterialTextV118') || {}).closest ? $('#manualMaterialTextV118').closest('.grid') : panel('upload'),
               title: '1. Add a study material', text: 'Upload a file, or describe a topic / paste your own text and save it. Next unlocks once you have a material.',
               wait: () => typeof materials !== 'undefined' && materials.length > 0, waitText: 'Waiting for a material…', next: 'notesGen' },
    notesGen:{ tab: 'notemaker', target: () => panel('notemaker'), title: '2. Make notes', text: 'Pick your material and press Generate. The AI writes notes for you, so wait until they appear.',
               wait: () => { const o = $('#noteMakerOutput'); return shown(o) && o.innerText.trim().length > 200; }, waitText: 'Waiting for your notes…', next: 'notesRead' },
    notesRead:{ tab: 'notemaker', target: () => $('#noteMakerOutput'), title: '3. Read your notes', text: 'Take your time and read through them.', cooldown: 5000, next: 'understand' },
    understand:{ title: 'Do you understand the topic?', text: 'Be honest, it only changes what we show you next.',
               choices: [ ['Yes, I understand', () => go('pick')], ['Not yet', () => go('mindGen')] ] },
    mindGen: { tab: 'mindmap', target: () => panel('mindmap'), title: '4. Make a mind map', text: 'A mind map shows how the ideas connect. Press Generate and wait for it to appear.',
               wait: () => { const o = $('#mindMapOutput'), c = $('#mindMapCanvas'); return shown(o) && !!c && c.children.length > 0; }, waitText: 'Waiting for the mind map…', next: 'mindRead' },
    mindRead:{ tab: 'mindmap', target: () => $('#mindMapOutput'), title: '5. Explore the mind map', text: 'Follow the branches from the main idea outward.', cooldown: 5000, next: 'pick' },
    pick:    { title: 'Time to practise', text: 'Test what you learned. Which one do you want to try?',
               choices: [ ['AI Quiz', () => { S.game = 'quiz'; go('play'); }], ['Flashcards', () => { S.game = 'flashcards'; go('play'); }] ] },
    play:    { tab: () => S.game === 'quiz' ? 'quizzes' : 'decks', followScroll: true,
               // V1.60: while a deck is open (or its result is showing) get out of the way: no dimming, slim banner at the top
               compact: () => S.game === 'flashcards' && (shown($('#deckReviewView')) || shown($('#deckResultContainer'))),
               target: () => {
                 if (S.game === 'quiz') return panel('quizzes');
                 const nd = newDeckCard();
                 return nd || $('#content-decks button[onclick="openCreateDeckModal()"]') || panel('decks');
               },
               title: () => {
                 if (S.game === 'quiz') return 'Play ' + name(S.game);
                 return { create: '1/3 · Generate a deck', open: '2/3 · Deck ready! Open it', study: '3/3 · Flip each card, then rate it', done: '✅ Deck finished! Press Next to continue' }[fcPhase()];
               },
               text: () => {
                 if (S.game === 'quiz') return 'Start a quiz from your material and answer all the questions.';
                 return { create: 'Press the highlighted Generate AI Deck button, choose your material, then wait while the AI builds your deck.',
                          open: 'Your new deck is the highlighted card. Press its pulsing Review Deck button to start studying.',
                          study: '', done: 'Great job! Press Next to continue.' }[fcPhase()];
               },
               wait: () => !!S.scored[S.game], waitText: () => S.game === 'flashcards' && fcPhase() === 'study' ? 'Tap the card to flip it, then press Retry, Good or Mastered. Finish every card to continue.' : 'The tour continues when you finish a round…',
               onEnter: () => { S.scored[S.game] = false; if (S.deckBase == null) { try { S.deckBase = (typeof decks !== 'undefined') ? decks.length : 0; } catch(e){ S.deckBase = 0; } } },
               next: () => { if (S.played.indexOf(S.game) < 0) S.played.push(S.game); return S.played.length < 2 ? 'other' : 'quests'; } },
    other:   { title: () => 'Nice work! Try ' + name(S.game === 'quiz' ? 'flashcards' : 'quiz') + ' too?', text: 'Each one helps you remember in a different way.',
               choices: [ [() => 'Yes, play ' + name(S.game === 'quiz' ? 'flashcards' : 'quiz'), () => { S.game = S.game === 'quiz' ? 'flashcards' : 'quiz'; go('play'); }], ['No, continue', () => go('quests')] ] },
    quests:  { tab: 'quests', target: () => { const d = $('#questDisplayV079'); return shown(d) ? d : panel('quests'); }, title: 'Quest & Mission', text: 'Daily quests and harder missions give you XP and coins for studying. Check here every day.', next: 'customQuest' },
    customQuest: { tab: 'quests',
               targets: () => { const l = $('#customQuestListV095'), plus = $('#content-quests button[onclick="openCustomQuestModalV095()"]'); return [l && l.closest('.space-y-4'), plus, plus && plus.nextElementSibling]; },
               scrollEl: () => { const plus = $('#content-quests button[onclick="openCustomQuestModalV095()"]'); return (plus && plus.nextElementSibling) || plus; }, scrollBlock: 'end',
               title: 'My Quests: make your own', text: 'Scroll down brought you to your custom quests. Press the + button to add your own quest with a due date. Each one gives 70 coins and 70 EXP when you check it off.', next: 'wordgame' },
    wordgame:{ tab: 'wordgame', target: () => panel('wordgame'), title: 'Guess the Word', text: 'A word game built from your materials, a fun way to review key terms.', next: 'code' },
    code:    { tab: 'code', target: () => panel('code'), title: 'Code Practice', text: 'The AI gives you a coding task. Write it, run it, and let the AI check it.', next: 'shop' },
    shop:    { tab: 'shop', target: () => panel('shop'), title: 'Reward Shop', text: 'Spend the coins you earn on themes, badges and extras.', next: 'help' },
    help:    { tab: 'guide', target: () => panel('guide'), title: 'Help', text: 'The Guide explains every feature and how to get an API key. Use Report if something goes wrong.', next: 'done' },
    done:    { title: 'You’re all set! 🎉', text: 'Replay this tour any time from Settings → Replay tutorial.', finish: true }
  };
  const val = v => typeof v === 'function' ? v() : v;

  function build(){
    const dims = [0,1,2,3].map(() => { const d = document.createElement('div'); d.className = 'sf-tour-dim'; document.body.appendChild(d); return d; });
    const ring = document.createElement('div'); ring.className = 'sf-tour-ring'; document.body.appendChild(ring);
    const box = document.createElement('div'); box.className = 'sf-tour-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box);
    S.els = { dims, ring, box };
  }
  function place(){
    if (!S.on) return;
    const st = STEPS[S.id], el = st.target ? st.target() : null, W = innerWidth, H = innerHeight, { dims, ring, box } = S.els;
    let r = (el && shown(el)) ? el.getBoundingClientRect() : null;
    if (st.targets) {   // V1.60: spotlight several elements as one box
      const list = (st.targets() || []).filter(e => e && shown(e));
      r = null;
      if (list.length) { const rs = list.map(e => e.getBoundingClientRect()); r = { left: Math.min(...rs.map(x => x.left)), top: Math.min(...rs.map(x => x.top)), right: Math.max(...rs.map(x => x.right)), bottom: Math.max(...rs.map(x => x.bottom)) }; }
    }
    // V1.60: when the target switches to a different element (e.g. a deck was just created), bring it into view
    if (st.followScroll && el && el !== S.curEl && shown(el)) { S.curEl = el; try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch(e){} }
    if (r) { const p = 6; r = { l: Math.max(0, r.left - p), t: Math.max(0, r.top - p), r: Math.min(W, r.right + p), b: Math.min(H, r.bottom + p) }; if (r.r <= r.l || r.b <= r.t) r = null; }
    const set = (d, x, y, w, h) => { d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + Math.max(0, w) + 'px;height:' + Math.max(0, h) + 'px'; };
    const compact = !!(st.compact && st.compact());
    box.classList.toggle('compact', compact);
    if (compact) {
      dims.forEach(d => set(d, 0, 0, 0, 0)); ring.style.display = 'none';
      box.style.top = '8px'; box.style.bottom = '';
      tick(); S.raf = requestAnimationFrame(place); return;
    }
    if (!r) { set(dims[0], 0, 0, W, H); [1,2,3].forEach(i => set(dims[i], 0, 0, 0, 0)); ring.style.display = 'none'; }
    else {
      set(dims[0], 0, 0, W, r.t); set(dims[1], 0, r.b, W, H - r.b); set(dims[2], 0, r.t, r.l, r.b - r.t); set(dims[3], r.r, r.t, W - r.r, r.b - r.t);
      ring.style.cssText = 'display:block;left:' + r.l + 'px;top:' + r.t + 'px;width:' + (r.r - r.l) + 'px;height:' + (r.b - r.t) + 'px';
    }
    const low = !r || (r.t + r.b) / 2 < H / 2;   // target in the top half -> box at the bottom
    box.style.top = low ? '' : '12px'; box.style.bottom = low ? '12px' : '';
    tick();
    S.raf = requestAnimationFrame(place);
  }
  function tick(){
    const st = STEPS[S.id], next = S.els.box.querySelector('[data-t="next"]'), info = S.els.box.querySelector('[data-t="info"]');
    syncPulse();
    const tx = S.els.box.querySelector('.sf-tour-text'), tt = S.els.box.querySelector('.sf-tour-title');   // V1.60: dynamic text
    if (tx && tx.textContent !== val(st.text)) tx.textContent = val(st.text);
    if (tt && tt.textContent !== val(st.title)) tt.textContent = val(st.title);
    if (!next) return;
    let ok = true, msg = '';
    if (st.wait && !st.wait()) { ok = false; msg = '⏳ ' + val(st.waitText); }
    if (ok && st.cooldown) { const left = Math.ceil((st.cooldown - (Date.now() - S.enteredAt)) / 1000); if (left > 0) { ok = false; msg = 'You can continue in ' + left + 's'; } }
    next.disabled = !ok; info.textContent = msg;
  }
  function render(){
    const st = STEPS[S.id], box = S.els.box, keys = Object.keys(STEPS);
    box.classList.toggle('hero', !!st.hero);
    box.innerHTML = (st.hero ? '<div class="sf-tour-hero"><div class="sf-tour-welcome">Welcome to</div><img src="assets/images/StudyForge_Icon.svg" alt="StudyForge logo" class="sf-tour-logo"><div class="sf-tour-brand">Study<span>Forge</span></div></div>' : '') + '<div class="sf-tour-title"></div><div class="sf-tour-text"></div><div class="sf-tour-info" data-t="info"></div><div class="sf-tour-choices"></div>' +
      '<div class="sf-tour-row"><button type="button" data-t="skip" class="sf-tour-link">Skip tour</button><span style="flex:1"></span>' +
      (S.hist.length ? '<button type="button" data-t="back" class="sf-tour-btn ghost">Back</button>' : '') +
      (st.choices ? '' : '<button type="button" data-t="next" class="sf-tour-btn">' + (st.finish ? 'Finish' : 'Next') + '</button>') + '</div>';
    box.querySelector('.sf-tour-title').textContent = val(st.title);
    box.querySelector('.sf-tour-text').textContent = val(st.text);
    const ch = box.querySelector('.sf-tour-choices');
    (st.choices || []).forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sf-tour-btn'; b.textContent = val(c[0]); b.onclick = c[1]; ch.appendChild(b); });
    box.querySelector('[data-t="skip"]').onclick = stop;
    const bk = box.querySelector('[data-t="back"]'); if (bk) bk.onclick = () => { const prev = S.hist.pop(); show(prev); };
    const nx = box.querySelector('[data-t="next"]'); if (nx) nx.onclick = () => { if (nx.disabled) return; if (st.finish) return stop(); go(val(st.next)); };
    tick();
    const f = box.querySelector('.sf-tour-choices button, [data-t="next"]:not([disabled])'); if (f) try { f.focus({ preventScroll: true }); } catch(e){}
  }
  function show(id){
    S.id = id; S.enteredAt = Date.now(); S.curEl = null;
    try { localStorage.setItem('studyforge_tour_progress', JSON.stringify({ id: S.id, played: S.played, game: S.game, scored: S.scored, deckBase: S.deckBase })); } catch(e){}
    const st = STEPS[id];
    if (!st.above && S.settings) { try { closeSettingsModal(); } catch(e){} S.settings = false; }
    if (S.els) [...S.els.dims, S.els.ring, S.els.box].forEach(e => e.classList.toggle('above', !!st.above));
    if (st.onEnter) st.onEnter();
    const tab = val(st.tab); if (tab && typeof switchTab === 'function') { try { switchTab(tab); } catch(e){} }
    render();
    setTimeout(() => {
      if (st.scrollEl) { const se = st.scrollEl(); if (se && shown(se)) se.scrollIntoView({ block: st.scrollBlock || 'center', behavior: 'smooth' }); return; }
      const el = st.target && st.target(); if (el && shown(el)) { if (st.followScroll) S.curEl = el; el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.7 ? 'start' : 'center', behavior: 'smooth' }); }
    }, st.scrollEl ? 350 : 60);
  }
  function go(id){ S.hist.push(S.id); show(id); }
  function stop(){
    S.on = false; cancelAnimationFrame(S.raf); syncPulse();
    if (S.settings) { try { closeSettingsModal(); } catch(e){} S.settings = false; }
    if (S.els) { S.els.dims.forEach(d => d.remove()); S.els.ring.remove(); S.els.box.remove(); S.els = null; }
    try { localStorage.removeItem('studyforge_tour_progress'); } catch(e){}
  }
  window.sfTourStartV131 = function(){
    if (S.on) stop();
    let resume = null;
    try {
      const saved = JSON.parse(localStorage.getItem('studyforge_tour_progress') || 'null');
      if (saved && saved.id && STEPS[saved.id] && saved.id !== 'done') {
        if (confirm('You left during the tutorial. Do you want to continue from where you left off?')) {
          resume = saved;
        } else {
          localStorage.removeItem('studyforge_tour_progress');
        }
      }
    } catch(e){}
    S.on = true; S.hist = []; S.played = (resume && resume.played) || []; S.scored = (resume && resume.scored) || {}; S.game = (resume && resume.game) || null; S.deckBase = (resume && resume.deckBase != null) ? resume.deckBase : null; S.curEl = null;
    build(); show(resume ? resume.id : 'intro'); place();
  };
  window.sfTourStopV131 = stop;
})();
