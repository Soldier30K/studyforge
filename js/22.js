
(function(){
  var NAMES = { gemini:'Gemini', openai:'OpenAI', groq:'Groq', deepseek:'DeepSeek', claude:'Claude' };
  var LS = 'studyforge_chat_provider';
  var dotsTimer = null, busy = false;

  function avail(){
    var a = [];
    try{ if (typeof apiKey !== 'undefined' && apiKey) a.push('gemini'); }catch(e){}
    try{ if (typeof openAiKey !== 'undefined' && openAiKey) a.push('openai'); }catch(e){}
    try{ if (typeof groqKey !== 'undefined' && groqKey) a.push('groq'); }catch(e){}
    try{ if (typeof deepseekKey !== 'undefined' && deepseekKey) a.push('deepseek'); }catch(e){}
    try{ if (typeof claudeKey !== 'undefined' && claudeKey) a.push('claude'); }catch(e){}
    return a;
  }
  function current(){
    var v = 'auto'; try{ v = localStorage.getItem(LS) || 'auto'; }catch(e){}
    return (v === 'auto' || avail().indexOf(v) >= 0) ? v : 'auto';
  }
  function setCurrent(v){ try{ localStorage.setItem(LS, v); }catch(e){} var s = document.getElementById('sfChatProviderSel'); if (s) s.value = v; }

  // ---- text cleanup: no ** / # / ` symbols, formulas kept for KaTeX ----
  function fmt(t){
    var keep = [];
    t = String(t == null ? '' : t);
    t = t.replace(/\n*(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])\n*/g, function(m, g){ keep.push(g); return '\n\u0000' + (keep.length - 1) + '\u0000\n'; });
    t = t.replace(/\\\([\s\S]+?\\\)|\$[^$\n]+?\$/g, function(m){ keep.push(m); return '\u0000' + (keep.length - 1) + '\u0000'; });
    t = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    t = t.replace(/^\s{0,3}#{1,6}\s+(.+)$/gm, '<b>$1</b>')
         .replace(/\*\*\*(.+?)\*\*\*/g, '<b>$1</b>')
         .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
         .replace(/__(.+?)__/g, '<b>$1</b>')
         .replace(/^[ \t]*[-*+][ \t]+/gm, '• ')
         .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>')
         .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
         .replace(/\*\*/g, '')
         .replace(/\n{3,}/g, '\n\n').trim();
    t = t.replace(/\u0000(\d+)\u0000/g, function(m, i){ return String(keep[+i]).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); });
    return t;
  }

  function bubbleHtml(m){
    var user = m.role === 'user';
    var inner;
    if (m.pending) inner = '<span class="sf-typing-dots">.</span>';
    else if (user) inner = String(m.text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    else inner = fmt(m.text) + (m.actions && m.actions.length
      ? '<div class="sfc-act">' + m.actions.map(function(p){ return '<button data-sfc-retry="' + p + '">Try with ' + NAMES[p] + '</button>'; }).join('') + '</div>' : '');
    return '<div class="' + (user ? 'text-right' : '') + '"><span class="inline-block px-3 py-2 rounded-xl ' +
      (user ? 'bg-brand-500 text-white' : 'bg-slate-100 dark:bg-slate-800') + ' whitespace-pre-wrap text-left" style="max-width:92%">' + inner + '</span></div>';
  }

  window.renderGeminiChatV092 = function(){
    var box = document.getElementById('geminiChatMessagesV092'); if (!box) return;
    box.innerHTML = (window._sfChatHistoryV092 || []).map(bubbleHtml).join('');
    box.scrollTop = box.scrollHeight;
  };

  function startDots(){
    stopDots(); var n = 0;
    dotsTimer = setInterval(function(){
      n = (n % 3) + 1; var s = new Array(n + 1).join('.');
      document.querySelectorAll('.sf-typing-dots').forEach(function(el){ el.textContent = s; });
    }, 380);
  }
  function stopDots(){ if (dotsTimer){ clearInterval(dotsTimer); dotsTimer = null; } }

  async function ask(provider, prompt){
    if (provider === 'auto') return await callGeminiApi(prompt);
    return await callGeminiApi(prompt, null, null, { only: provider, maxAttempts: 1 });
  }

  function friendly(provider, e){
    var m = String((e && e.message) || e || ''), nm = provider === 'auto' ? 'The AI' : NAMES[provider];
    if (/429|quota|exhaust|rate.?limit|credit|billing/i.test(m)) return '⚠️ ' + nm + ' is out of quota or rate-limited right now.';
    if (/401|403|api key|permission|invalid/i.test(m)) return '⚠️ ' + nm + ' key was rejected. Check the key in Settings.';
    if (/timed out/i.test(m)) return '⚠️ ' + nm + ' took too long to answer.';
    return '⚠️ ' + nm + ' failed: ' + m.slice(0, 160);
  }

  async function send(retryText){
    if (busy) return;
    var inp = document.getElementById('geminiChatInputV092'), hist = window._sfChatHistoryV092, text;
    if (retryText){ text = retryText; }
    else {
      var now = Date.now();
      if (now - window._sfChatLastSentV092 < 8000){ alert('Please wait 8 seconds between messages.'); return; }
      text = (inp && inp.value || '').trim(); if (!text) return;
      window._sfChatLastSentV092 = now; hist.push({ role: 'user', text: text }); if (inp) inp.value = '';
    }
    var provider = current();
    if (provider !== 'auto' && avail().indexOf(provider) < 0) provider = 'auto';
    var pend = { role: 'ai', text: '', pending: true }; hist.push(pend);
    busy = true; startDots(); window.renderGeminiChatV092();

    var rules = "You are StudyForge Chat, a friendly study helper. You can talk about the student's study materials and about anything related to studying or learning: explaining topics, formulas, examples, summaries, study tips, homework help, and how to remember things. If the student's message is clearly not about studying or learning, politely say you can only help with studying and their materials. If the student is in the middle of a quiz question, give a hint, NOT the letter of the answer. Reply in the same language the student writes in, and do not translate their materials. If the materials are empty or do not cover the question, answer from general knowledge. Write plain text: do not use markdown symbols such as ** or # or backticks; use short lines and write formulas in LaTeX between $ signs (or $$ for a standalone formula).";
    var matText = (typeof materials !== 'undefined' ? materials.map(function(m){ return (m.content || '').slice(0, 4000); }).join('\n\n').slice(0, 12000) : '');
    var curQ = (document.getElementById('cardQuestionText') || document.getElementById('quizQuestionText') || {}).textContent || '';
    try {
      if (provider !== 'auto' && avail().indexOf(provider) < 0) throw new Error('No key saved for ' + NAMES[provider]);
      var r = await ask(provider, rules + '\nMaterials (may be empty):\n' + matText + '\nCurrent question on screen (may be empty):\n' + curQ + '\nStudent: ' + text);
      pend.pending = false; pend.text = (r && r.text) || 'No reply.';
    } catch(e){
      pend.pending = false; pend.text = friendly(provider, e);
      pend.actions = avail().filter(function(p){ return p !== provider; });
      pend.retryText = text;
      if (provider === 'auto') pend.text += '\nOpen “Switch AI” above to pick a different one.';
    }
    busy = false; if (!hist.some(function(m){ return m.pending; })) stopDots();
    window.renderGeminiChatV092();
  }
  window.sendGeminiChatV092 = function(){ return send(); };

  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-sfc-retry]'); if (!b || busy) return;
    var hist = window._sfChatHistoryV092, last = hist[hist.length - 1];
    setCurrent(b.getAttribute('data-sfc-retry'));
    if (last && last.role === 'ai' && last.retryText){ var t = last.retryText; hist.pop(); send(t); }
  });

  function enhance(){
    var panel = document.getElementById('geminiChatPanelV092'); if (!panel) return;
    var sel = document.getElementById('sfChatProviderSel');
    if (!sel){
      sel = document.createElement('select'); sel.id = 'sfChatProviderSel'; sel.title = 'Switch AI';
      sel.className = 'text-[11px] rounded-lg border px-1 py-1 bg-white dark:bg-slate-900';
      sel.onchange = function(){ setCurrent(sel.value); };
      sel.addEventListener('mousedown', fillSel); sel.addEventListener('focus', fillSel);
      var head = panel.firstElementChild, closeBtn = head && head.querySelector('button');
      if (head && closeBtn) head.insertBefore(sel, closeBtn);
    }
    fillSel();
    var inp = document.getElementById('geminiChatInputV092');
    if (inp) inp.placeholder = 'Ask about your materials or studying...';
    var note = panel.querySelector('p.text-slate-400'); if (note) note.textContent = 'Ask about your materials or anything you are studying. 8s cooldown.';
    if (inp && !inp.dataset.sfEnter){ inp.dataset.sfEnter = '1'; inp.addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); send(); } }); }
  }
  function fillSel(){
    var sel = document.getElementById('sfChatProviderSel'); if (!sel) return;
    var cur = current(), opts = ['<option value="auto">🔀 Auto (switches if one fails)</option>'];
    avail().forEach(function(p){ opts.push('<option value="' + p + '">' + NAMES[p] + '</option>'); });
    var html = opts.join(''); if (sel.dataset.sig !== html){ sel.innerHTML = html; sel.dataset.sig = html; }
    sel.value = cur;
  }

  // The chat button is available any time you are inside the app (not only during a game).
  window.updateGeminiChatVisibilityV092 = function(tabId){
    window._sfCurrentTabV092 = tabId || window._sfCurrentTabV092 || 'overview';
    var app = document.getElementById('appContainer'), inApp = !!(app && !app.classList.contains('hidden'));
    var fab = document.getElementById('geminiChatFabV092'); if (fab) fab.style.display = inApp ? 'block' : 'none';
    if (!inApp){
      var pn = document.getElementById('geminiChatPanelV092'); if (pn) pn.classList.add('hidden');
      document.body.classList.remove('gemini-beside-open'); if (app) app.style.marginRight = '';
    }
    return inApp;
  };
  var _open = window.openGeminiChatV092;
  window.openGeminiChatV092 = function(){
    // the original open function refuses outside a running game / on other tabs; let it through here
    var gs = window.isGameStartedV092, tab = window._sfCurrentTabV092, r;
    window.isGameStartedV092 = function(){ return true; };
    if (['decks','mindmap','notemaker','homework','quizzes','wordgame'].indexOf(tab) < 0) window._sfCurrentTabV092 = 'notemaker';
    try { r = _open.apply(this, arguments); } finally { window.isGameStartedV092 = gs; window._sfCurrentTabV092 = tab; }
    try{ enhance(); }catch(e){ console.warn(e); }
    return r;
  };
  try{ window.updateGeminiChatVisibilityV092(window._sfCurrentTabV092); }catch(e){}
})();
