
/* Retry, explain, source, remake question, and resume after refresh */
(function () {
  const $ = id => document.getElementById(id);
  const on = id => !$(id).classList.contains('hidden');
  const btn = (text, fn, cls) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.onclick = () => fn(b);
    b.className = cls || 'px-3 py-1.5 rounded-lg border border-brand-500 text-brand-500 text-xs font-bold mr-2 disabled:opacity-40';
    return b;
  };
  const after = (name, fn) => { const old = window[name]; window[name] = function (...a) { const r = old.apply(this, a); fn(); return r; }; };
  const notes = () => materials.map(m => m.content || '').join('\n\n').slice(0, 30000);
  const flat = t => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
  const answerText = q => q.options && typeof q.correct === 'number' ? q.options[q.correct] : JSON.stringify(q.correct);

  // A button that asks the AI once and shows the reply under itself
  function aiButton(label, work) {
    const wrap = document.createElement('div'), out = document.createElement('p');
    out.className = 'text-xs leading-relaxed whitespace-pre-wrap mt-1';
    wrap.append(btn(label, async b => {
      b.disabled = true; out.textContent = 'Asking the AI…';
      try { out.textContent = await work(); }
      catch (e) { out.textContent = 'That failed. Please try again.'; b.disabled = false; }
    }), out);
    return wrap;
  }
  const source = q => aiButton('Where is this from?', async () => {
    if (!notes().trim()) return 'No study materials are loaded.';
    const r = await callGeminiApi('Copy, word for word, the one passage (max 2 sentences) from the notes that supports this answer. Reply with the passage only, or NONE.\nQuestion: ' + (q.q || q.question) + '\nAnswer: ' + answerText(q) + '\nNotes:\n' + notes());
    const quote = r.text.trim().replace(/^["“]|["”]$/g, '');
    // Only show text that really is in the notes, so the AI cannot invent a source
    return quote && flat(notes()).includes(flat(quote)) ? 'From your notes: “' + quote + '”' : 'I could not find this in your notes.';
  });

  after('showQuizFeedback', () => $('quizOptionsContainer').lastElementChild.before(source(activeQuizQuestions[currentQuizQuestionIndex])));
  after('renderQuizReview', () => {
    const cards = $('quizReviewList').children;
    // "wrong only" shows fewer cards, so match them to the same filtered list
    const all = cards.length === activeQuizQuestions.length;
    const qs = activeQuizQuestions.filter((q, i) => all || quizUserAnswers[i] !== q.correct);
    qs.forEach((q, i) => cards[i] && cards[i].append(source(q)));
  });
  after('renderExamReview', () => {
    const d = scoreExam().details, cards = $('examReviewList').children;
    const all = cards.length === d.length;
    const ids = d.map((x, i) => i).filter(i => all || !d[i].ok);
    ids.forEach((i, n) => {
      const q = window._sfExam.questions[i];
      if (!cards[n]) return;
      if (!d[i].ok) cards[n].append(aiButton('Explain', async () => (await callGeminiApi('In 2-3 sentences, in the language of the question, explain the correct answer and why the student answer is wrong.\n' + JSON.stringify({ question: q, studentAnswer: window._sfExam.answers[i] ?? null }))).text.trim()));
      cards[n].append(source(q));
    });
  });

  // Retry: same questions again
  function retryQuiz() {
    resetQuiz();
    currentQuizQuestionIndex = 0; quizScore = 0;
    quizUserAnswers = new Array(activeQuizQuestions.length).fill(null);
    $('quizStartContainer').classList.add('hidden');
    $('quizActiveContainer').classList.remove('hidden');
    loadQuizQuestion();
    startQuizTimer(window._sfQuizMinutes);
  }
  let examMinutes = 0, examStrict = false;
  after('startExamTimer', () => { examMinutes = window._sfExam.timeLeft / 60; });
  const finish = window.finishExam;
  window.finishExam = function () { examStrict = window._sfExam.strictLock; return finish.apply(this, arguments); };
  function retryExam() {
    const ex = window._sfExam;
    hideFnfBanner(); if (currentResultAudio) currentResultAudio.pause();
    ex.answers = {}; ex.current = 0; ex.resigned = false; ex.strictLock = examStrict;
    const f = $('examFinishBtn'); f.disabled = false; f.textContent = 'Finish Exam';
    $('examResultView').classList.add('hidden'); $('examPlayView').classList.remove('hidden');
    renderExamNav(); renderExamQuestion(); startExamTimer(examMinutes);
  }
  const full = 'w-full py-3 bg-amber-500 text-white font-bold rounded-2xl text-xs';
  $('quizResultContainer').append(btn('Retry this quiz', retryQuiz, full));
  $('examResultView').append(btn('Retry this exam', retryExam, full));

  // Remake a bad question
  function remaker(anchorId, dimIds, list, index, redraw, onReplaced) {
    const box = document.createElement('div'); box.className = 'space-y-2 mt-3';
    $(anchorId).after(box);
    return () => {
      const q = list()[index()];
      dimIds.forEach(id => { $(id).style.opacity = q._busy ? .35 : ''; $(id).inert = !!q._busy; });
      box.textContent = '';
      if (q._busy) { box.textContent = 'Remaking this question…'; return; }
      const input = document.createElement('textarea');
      input.className = 'hidden w-full p-2 rounded-xl border text-xs bg-white dark:bg-slate-900';
      input.placeholder = "Tell the AI what's wrong";
      const send = btn('Send', async () => {
        const why = input.value.trim(); if (!why) return input.focus();
        const qs = list(), i = index();
        q._busy = true; redraw();
        try {
          const r = await callGeminiApi('Rewrite this question to fix the problem. Reply with ONE JSON object only, same keys and question type.\nProblem: ' + why + '\nQuestion: ' + JSON.stringify(q) + '\nNotes:\n' + notes());
          let n = parseAiJson(r.text); if (Array.isArray(n)) n = n[0];
          if (!n || !(n.q || n.question) || (q.options && !Array.isArray(n.options))) throw new Error('bad reply');
          if (list() !== qs || qs[i] !== q) return; // a new quiz or exam was started meanwhile
          delete n._busy; onReplaced(i, q); qs[i] = n;
        } catch (e) { alert('The question could not be remade. Please try again.'); }
        delete q._busy;
        if (list() === qs && index() === i) redraw();
      });
      send.classList.add('hidden');
      box.append(btn('Remake question', () => { input.classList.toggle('hidden'); send.classList.toggle('hidden'); }), input, send);
    };
  }
  const quizRemake = remaker('quizOptionsContainer', ['quizQuestionText', 'quizOptionsContainer', 'quizReadingContainer', 'quizImageContainer'],
    () => activeQuizQuestions, () => currentQuizQuestionIndex,
    () => { if (on('quizActiveContainer')) loadQuizQuestion(); },
    (i, old) => { if (quizUserAnswers[i] === old.correct) quizScore--; quizUserAnswers[i] = null; });
  const examRemake = remaker('examQuestionContainer', ['examQuestionContainer'],
    () => window._sfExam.questions, () => window._sfExam.current,
    () => { if (on('examPlayView')) renderExamQuestion(); },
    i => { delete window._sfExam.answers[i]; });
  after('loadQuizQuestion', quizRemake);
  after('renderExamQuestion', examRemake);

  // Save progress, and offer it again after a refresh
  let live = false, asking = false;
  const key = () => 'sf_resume_' + (currentUser?.email || currentUser?.username || currentUser);
  function save() {
    if (asking || typeof currentUser === 'undefined' || !currentUser) return;
    let data = null;
    if (on('quizActiveContainer')) {
      data = { kind: 'quiz', q: activeQuizQuestions, a: quizUserAnswers, i: currentQuizQuestionIndex, score: quizScore, minutes: window._sfQuizMinutes, left: window._sfQuizMinutes ? Math.max(0, window._sfQuizEnd - Date.now()) : 0 };
    } else if (on('examPlayView')) {
      const x = window._sfExam;
      data = { kind: 'exam', q: x.questions, a: x.answers, i: x.current, subject: x.subject, strict: x.strictLock, minutes: examMinutes, left: x.timeLeft * 1000 };
    }
    try {
      if (data) { localStorage.setItem(key(), JSON.stringify(data, (k, v) => k === '_busy' ? undefined : v)); live = true; }
      else if (live) { localStorage.removeItem(key()); live = false; }
    } catch (e) {}
  }
  function resume(d) {
    const left = Math.max(1, Math.ceil((d.left || 0) / 1000)); // time away does not count
    if (d.kind === 'quiz') {
      switchTab('quizzes');
      activeQuizQuestions = d.q; quizUserAnswers = d.a; currentQuizQuestionIndex = d.i; quizScore = d.score; window._sfQuizMinutes = d.minutes;
      $('quizStartContainer').classList.add('hidden'); $('quizActiveContainer').classList.remove('hidden');
      loadQuizQuestion(); startQuizTimer(d.minutes ? left / 60 : 0);
    } else {
      switchTab('exam');
      Object.assign(window._sfExam, { questions: d.q, answers: d.a, current: d.i, subject: d.subject, strictLock: d.strict, resigned: false });
      ['examSetupView', 'examResultView'].forEach(id => $(id).classList.add('hidden')); $('examPlayView').classList.remove('hidden');
      renderExamNav(); renderExamQuestion(); startExamTimer(left / 60);
      window._sfExam.timeLeft = left; examMinutes = d.minutes;
    }
  }
  function ask(d) {
    asking = true;
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,.8);padding:16px';
    const card = document.createElement('div'), t = document.createElement('p');
    card.className = 'glass-panel p-6 rounded-3xl max-w-sm w-full text-center space-y-3';
    t.className = 'text-sm font-bold';
    t.textContent = 'You have an unfinished ' + d.kind + '.';
    const close = go => { m.remove(); asking = false; if (go) { live = true; resume(d); } else localStorage.removeItem(key()); };
    card.append(t, btn('Continue', () => close(true), full), btn('Leave', () => close(false), 'w-full py-2 text-xs font-bold'));
    m.append(card); document.body.append(m);
  }
  const wait = setInterval(() => {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    clearInterval(wait);
    let d = null; try { d = JSON.parse(localStorage.getItem(key())); } catch (e) {}
    if (d && d.q?.length) ask(d);
    setInterval(save, 1000);
    addEventListener('pagehide', save);
  }, 1500);
})();
