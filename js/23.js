
/* ===== V1.31 Code Practice: AI gives a task, code runs in a sandboxed iframe (no access to the app, its keys or storage) ===== */
(function(){
  const KEY = 'studyforge_code_v131';
  // Combined loader: works from the app root (./vendor) or the beta folder (../vendor),
  // and with either Monaco 0.52.2 (vs/base/worker/workerMain.js + getWorkerUrl) or
  // 0.58.0 (hashed workers installed by editor.main, no workerMain.js).
  const MONACO_BASES = ['../vendor/monaco-editor/min', './vendor/monaco-editor/min']
    .map(p => new URL(p, document.baseURI).href.replace(/\/$/, ''));
  let st = { task: null, hintsShown: 0, foldedScore: null };
  let practiceEditor = null;
  let practiceSaveTimer = null;
  const $ = id => document.getElementById(id);

  // Load Monaco once for both coding modes from the local vendor folder.
  // No Monaco script, stylesheet, font, or worker is fetched from a CDN.
  window.sfEnsureMonacoV1 = function(){
    if (window.monaco && window.monaco.editor) return Promise.resolve(window.monaco);
    if (window._sfMonacoPromiseV1) return window._sfMonacoPromiseV1;
    window._sfMonacoPromiseV1 = (async () => {
      if (location.protocol === 'file:') throw new Error('Monaco workers require localhost. Start a local web server and open this app at http://localhost.');
      let lastErr = null;
      for (const base of MONACO_BASES) {
        try { return await loadMonacoFrom(base); } catch (err) { lastErr = err; }
      }
      throw lastErr || new Error('Local Monaco assets are missing. Expected vendor/monaco-editor/min/vs/loader.js.');
    })().catch(err => { window._sfMonacoPromiseV1 = null; throw err; });
    return window._sfMonacoPromiseV1;
  };

  function loadMonacoFrom(base){
    return new Promise((resolve, reject) => {
      const finish = async () => {
        try {
          if (!window.require || typeof window.require.config !== 'function') throw new Error('Monaco loader did not initialize.');
          let hasWorkerMain = false;
          try {
            let r = await fetch(base + '/vs/base/worker/workerMain.js', { method: 'HEAD' });
            if (r.status === 405 || r.status === 501) r = await fetch(base + '/vs/base/worker/workerMain.js');
            hasWorkerMain = r.ok;
            if (r.body) { try { r.body.cancel(); } catch (e) {} }
          } catch (e) {}
          if (hasWorkerMain) {
            window.MonacoEnvironment = {
              getWorkerUrl: function(){
                if (!window._sfMonacoWorkerUrlV1) {
                  const workerSource = "self.MonacoEnvironment = { baseUrl: '" + base + "/' }; importScripts('" + base + "/vs/base/worker/workerMain.js');";
                  window._sfMonacoWorkerUrlV1 = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
                }
                return window._sfMonacoWorkerUrlV1;
              }
            };
          } else {
            window.MonacoEnvironment = window.MonacoEnvironment || {};
            if (window._sfMonacoWorkerUrlV1) delete window.MonacoEnvironment.getWorkerUrl;
          }
          window.require.config({ paths: { vs: base + '/vs' } });
          window.require(['vs/editor/editor.main'], () => {
            if (window.monaco && window.monaco.editor) resolve(window.monaco);
            else reject(new Error('Monaco editor loaded without its editor API.'));
          }, reject);
        } catch (err) { reject(err); }
      };
      if (window.require && window.require.config && window.monaco) { finish(); return; }
      const script = document.createElement('script');
      script.src = base + '/vs/loader.js';
      script.async = true;
      script.dataset.sfMonacoLoader = 'v1';
      script.onload = finish;
      script.onerror = () => { script.remove(); reject(new Error('Local Monaco assets are missing at ' + base + '/vs/loader.js')); };
      document.head.appendChild(script);
    });
  }

  function getPracticeCode(){ return practiceEditor ? practiceEditor.getValue() : (($('codeEditorFallback') && $('codeEditorFallback').value) || ''); }
  function setPracticeCode(code){
    code = String(code == null ? '' : code);
    if ($('codeEditorFallback')) $('codeEditorFallback').value = code;
    if (practiceEditor) practiceEditor.setValue(code);
  }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify({ lang:$('codeLang').value, level:$('codeLevel').value, topic:$('codeTopic').value, code:getPracticeCode(), st })); }catch(e){} }
  function queuePracticeSave(){ clearTimeout(practiceSaveTimer); practiceSaveTimer = setTimeout(save, 500); }

  window.sfInitCodePracticeMonacoV1 = function(){
    if (practiceEditor || window._sfPracticeMonacoPendingV1) return window._sfPracticeMonacoPendingV1 || Promise.resolve(practiceEditor);
    const host = $('codeEditorMonaco'), fallback = $('codeEditorFallback');
    if (!host || !fallback) return Promise.resolve(null);
    window._sfPracticeMonacoPendingV1 = window.sfEnsureMonacoV1().then(monaco => {
      if (!host.isConnected || practiceEditor) return practiceEditor;
      const theme = document.getElementById('htmlRoot')?.classList.contains('dark') ? 'vs-dark' : 'vs';
      host.classList.remove('hidden');
      fallback.classList.add('hidden');
      practiceEditor = monaco.editor.create(host, {
        value: fallback.value || '',
        language: $('codeLang').value === 'javascript' ? 'javascript' : 'python',
        theme,
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        lineNumbers: 'on',
        wordWrap: 'on',
        tabSize: 4,
        insertSpaces: true,
        scrollBeyondLastLine: false,
        roundedSelection: true,
        padding: { top: 12, bottom: 12 },
        bracketPairColorization: { enabled: true },
        guides: { indentation: true, bracketPairs: true }
      });
      window.sfCodePracticeEditorV1 = practiceEditor;
      practiceEditor.onDidChangeModelContent(() => { fallback.value = practiceEditor.getValue(); queuePracticeSave(); });
      practiceEditor.layout();
      return practiceEditor;
    }).catch(err => {
      console.warn('Monaco editor unavailable in code practice; using textarea fallback.', err);
      host.classList.add('hidden');
      fallback.classList.remove('hidden');
      return null;
    }).finally(() => { window._sfPracticeMonacoPendingV1 = null; });
    return window._sfPracticeMonacoPendingV1;
  };

  function render(){
    const t = st.task, box = $('codeTaskBox');
    if(!t){ box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('codeTaskTitle').textContent = t.title || 'Task';
    $('codeTaskText').textContent = t.task || '';
    $('codeTaskExample').textContent = t.example || '(not given)';
    const ul = $('codeHints'); ul.innerHTML = '';
    (t.hints || []).slice(0, st.hintsShown).forEach((h,i) => { const li = document.createElement('li'); li.textContent = '💡 Hint ' + (i+1) + ': ' + h; ul.appendChild(li); });
  }
  function feedback(ok, html){
    const f = $('codeFeedback'); f.classList.remove('hidden');
    f.className = 'rounded-2xl p-4 text-sm space-y-1 border ' + (ok ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/10');
    f.innerHTML = html;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function run(lang, code){
    return new Promise(resolve => {
      const id = 'r' + Date.now() + Math.random().toString(36).slice(2);
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts');   // no allow-same-origin: the code cannot touch StudyForge
      f.style.display = 'none';
      const out = []; let done = false;
      const limit = lang === 'python' ? 60000 : 8000;
      const finish = msg => { if(done) return; done = true; window.removeEventListener('message', onMsg); clearTimeout(timer); f.remove(); if(msg) out.push(msg); resolve(out.join('\n')); };
      function onMsg(e){ if(e.source !== f.contentWindow) return; const d = e.data || {}; if(d.id !== id) return; if(d.type === 'out') out.push(String(d.text)); else if(d.type === 'done') finish(); }
      window.addEventListener('message', onMsg);
      const timer = setTimeout(() => finish('⏱️ Stopped: the code ran longer than ' + (limit/1000) + ' seconds.'), limit);
      const head = '<script>const __id=' + JSON.stringify(id) + ';function __p(t,x){parent.postMessage({id:__id,type:t,text:x},"*");}<\/script>';
      let html;
      if(lang === 'javascript'){
        html = head + '<script>const __f=(...a)=>__p("out",a.map(x=>{if(typeof x==="string")return x;try{const j=JSON.stringify(x);return j===undefined?String(x):j}catch(e){return String(x)}}).join(" "));' +
          'console.log=console.info=console.warn=console.error=__f;window.prompt=window.alert=()=>{throw new Error("prompt() and alert() are not available here")};' +
          'window.onerror=(m,s,l)=>{__p("out","❌ "+m+(l?" (line "+(l-1)+")":""));__p("done");return true;};<\/script>' +
          '<script>\n' + code.replace(/<\/script/gi, '<\\/script') + '\n<\/script><script>__p("done");<\/script>';
      } else {
        html = head + '<script src="https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js"><\/script><script>(async()=>{' +
          'if(typeof loadPyodide==="undefined"){__p("out","❌ Python could not be loaded. It needs an internet connection (about 10 MB the first time).");__p("done");return;}' +
          'try{const py=await loadPyodide({stdout:t=>__p("out",t),stderr:t=>__p("out",t),stdin:()=>{throw new Error("input() is not available here, put the values in variables instead")}});' +
          'await py.runPythonAsync(' + JSON.stringify(code).replace(/<\/script/gi, '<\\/script') + ');}' +
          'catch(e){const m=String(e&&e.message||e).trim().split("\\n");__p("out","❌ "+m.slice(-4).join("\\n"));}__p("done");})();<\/script>';
      }
      f.srcdoc = html;
      document.body.appendChild(f);
    });
  }

  window.sfRunCodeV1 = run;   // same sandboxed runner is used by Code Exam

  window.sfCodeRunV131 = async function(){
    const lang = $('codeLang').value, code = getPracticeCode();
    if(!code.trim()){ $('codeOutput').textContent = 'Write some code first.'; return ''; }
    $('codeOutput').textContent = lang === 'python' ? 'Running… (Python takes a few seconds to start)' : 'Running…';
    save();
    const out = await run(lang, code);
    $('codeOutput').textContent = out || '(no output, use ' + (lang === 'python' ? 'print()' : 'console.log()') + ' to show results)';
    return out;
  };

  window.sfCodeNewTaskV131 = async function(){
    const btn = $('codeNewBtn'), lang = $('codeLang').value, level = $('codeLevel').value, topic = $('codeTopic').value.trim();
    const langName = lang === 'python' ? 'Python' : 'JavaScript', printFn = lang === 'python' ? 'print()' : 'console.log()';
    btn.disabled = true; btn.textContent = 'Creating…';
    try{
      const prompt = 'You are a friendly programming tutor. Create ONE ' + level + ' ' + langName + ' coding exercise for a student' + (topic ? ' about: ' + topic : '') + '. ' +
        'The program must show its result with ' + printFn + ' and must NOT read user input. Keep it solvable in under 30 lines. ' +
        'Return ONLY JSON: {"title":"short title","task":"clear instructions in 2-5 sentences","example":"exactly what a correct program prints","starter":"starter code with helpful comments, NOT the solution","hints":["hint 1","hint 2","hint 3"]}';
      const res = await callGeminiApi(prompt, null, null, { requireJson: true });
      const t = parseAiJson(res.text);
      if(!t || !t.task) throw new Error('The AI did not return a task.');
      st = { task: t, hintsShown: 0, foldedScore: null };
      setPracticeCode(t.starter || '');
      $('codeOutput').textContent = ''; $('codeFeedback').classList.add('hidden');
      render(); save();
    }catch(e){
      feedback(false, '⚠️ Could not create a task: ' + esc(e.message || e) + (typeof sfHasAnyAiKeyV126 === 'function' && !sfHasAnyAiKeyV126() ? '<br>Add an AI key in Settings first.' : ''));
    }finally{ btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-1"></i>New Task'; }
  };

  window.sfCodeCheckV131 = async function(){
    if(!st.task){ feedback(false, 'Press <b>New Task</b> first, so the AI knows what to check.'); return; }
    const btn = $('codeCheckBtn'); btn.disabled = true; btn.textContent = 'Checking…';
    try{
      const out = await window.sfCodeRunV131();
      const lang = $('codeLang').value === 'python' ? 'Python' : 'JavaScript';
      const prompt = 'You are a programming tutor checking a student\'s ' + lang + ' solution.\nTASK: ' + st.task.task + '\nEXPECTED OUTPUT: ' + (st.task.example || '') +
        '\nSTUDENT CODE:\n' + getPracticeCode() + '\nACTUAL OUTPUT WHEN RUN:\n' + (out || '(nothing)') +
        '\nJudge whether the code correctly solves the task. Be encouraging. Point out mistakes but do NOT write the full solution. ' +
        'Return ONLY JSON: {"passed":true or false,"score":0-100,"feedback":"2-4 sentences","nextStep":"one short suggestion"}';
      const res = await callGeminiApi(prompt, null, null, { requireJson: true });
      const r = parseAiJson(res.text) || {};
      const score = Math.max(0, Math.min(100, Math.round(Number(r.score) || 0)));
      feedback(!!r.passed, '<div class="font-bold">' + (r.passed ? '✅ Passed' : '🔁 Not yet') + ' · ' + score + '/100</div><div>' + esc(r.feedback) + '</div>' + (r.nextStep ? '<div class="text-xs opacity-80">Next: ' + esc(r.nextStep) + '</div>' : ''));
      // one analytics entry per task: re-checking updates it instead of adding a new score
      try{ _sfAdjustFold('code', 'Programming', st.foldedScore, score); st.foldedScore = score; if(typeof saveAccountData === 'function') saveAccountData(); if(typeof renderSubjectBarChart === 'function') renderSubjectBarChart(); }catch(e){}
      save();
    }catch(e){ feedback(false, '⚠️ Could not check: ' + esc(e.message || e)); }
    finally{ btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-circle-check mr-1"></i>Check with AI'; }
  };

  window.sfCodeHintV131 = function(){
    if(!st.task){ feedback(false, 'Press <b>New Task</b> first.'); return; }
    const n = (st.task.hints || []).length;
    if(st.hintsShown >= n){ feedback(false, 'No more hints for this task, try running your code and reading the output.'); return; }
    st.hintsShown++; render(); save();
  };
  window.sfCodeResetV131 = function(){
    if(!st.task){ setPracticeCode(''); save(); return; }
    if(confirm('Replace your code with the starter code?')){ setPracticeCode(st.task.starter || ''); save(); }
  };

  function init(){
    const fallback = $('codeEditorFallback'); if(!fallback) return;
    try{ const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if(d){ $('codeLang').value = d.lang || 'python'; $('codeLevel').value = d.level || 'Beginner'; $('codeTopic').value = d.topic || ''; fallback.value = d.code || ''; if(d.st) st = d.st; render(); } }catch(e){}
    fallback.addEventListener('keydown', e => {   // Accessible fallback when CDN loading is blocked
      if(e.key === 'Tab'){ e.preventDefault(); const a = fallback.selectionStart, b = fallback.selectionEnd; fallback.setRangeText('    ', a, b, 'end'); }
    });
    fallback.addEventListener('input', queuePracticeSave);
    $('codeLang').addEventListener('change', () => {
      if (practiceEditor) window.monaco.editor.setModelLanguage(practiceEditor.getModel(), $('codeLang').value === 'javascript' ? 'javascript' : 'python');
      save();
    });
    ['codeLevel','codeTopic'].forEach(id => $(id).addEventListener('change', save));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
