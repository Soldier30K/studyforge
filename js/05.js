
// ===== Flashcards: Recall / Fix Gaps / Repetition / Regenerate =====
window._sfFlashV092 = { mode: null, recallStep: 0, recallIntervals: [10,15,20,25], wrongList: [] };
function getFlashWantedCount(){ const el=document.getElementById('deckModeCardsV092') || document.getElementById('flashWantedCountV092'); return parseInt(el?.value||'10',10)||10; }
function startFlashModeV092(mode){
  window._sfFlashV092.mode=mode; try { const _rb2 = document.getElementById('deckRegenerateBtnV092'); if (_rb2) _rb2.classList.add('hidden'); window._sfFlashV092.failedList = []; } catch(e){}
  const st=document.getElementById('flashModeStatusV092'); if(st) st.textContent="Mode: "+mode;
  if(mode==='recall'){ startRecallMemoryV092(); }
  if(mode==='fixgaps'){ startFixGapsV092(); }
  if(mode==='repetition'){ startRepetitionV092(); }
  if(mode==='no'){ if(st) st.textContent="Mode: No / Free - showing deck as-is."; }
}
function startRecallMemoryV092(){
  const st=document.getElementById('flashModeStatusV092');
  window._sfFlashV092.recallStep=0;
  if(st) st.textContent="Recall Memory: Play once, then it will ask 'Repeat again?' - Yes = same game, Regenerate = new questions.";
  // Start existing game if available
  try{ if(typeof startFlashcardsGame==='function') startFlashcardsGame(); }catch(e){}
}
function startFixGapsV092(){
  const wanted=getFlashWantedCount();
  const st=document.getElementById('flashModeStatusV092');
  // Get wrong list from last quiz/flash history
  let wrong=[];
  try{
    const recs=userProfile?.quizHistoryRecords||[];
    const last=recs[recs.length-1];
    if(last?.wrongQuestions) wrong=last.wrongQuestions;
    // Also from flash history if exists
    if(window._sfFlashV092.wrongList.length) wrong=window._sfFlashV092.wrongList;
  }catch(e){}
  if(!wrong.length){
    if(st) st.textContent="Fix Gaps: No wrong questions found. Do a quiz first, then Fix Gaps will use those wrong ones.";
    return;
  }
  window._sfFlashV092.wrongList=wrong;
  const need=Math.max(0, wanted - wrong.length);
  if(st) st.textContent="Fix Gaps: "+wrong.length+" wrong + fill "+need+" to reach "+wanted+". Sending wrong list to Gemini, file first then AI.";
  // Build prompt to Gemini: send wrong list + fill rest
  (async()=>{
    try{
      const wrongText=wrong.map((w,i)=> (i+1)+". Q: "+(w.q||w.question||w)+ " | Your answer: "+(w.yourAnswer||'')+" | Correct: "+(w.correctAnswer||w.correct||'')).join("\n");
      const weakTopics=[...new Set(wrong.map(w=>w.topic||""))].filter(Boolean).join(", ");
      const prompt="Fix Gaps request. Here are questions user got wrong:\n"+wrongText+"\nWeak topics: "+weakTopics+"\nKeep those wrong ones as-is. Generate "+need+" MORE to fill to "+wanted+" total. New ones must be ONLY on same weak topics. First reuse unused questions from file on those topics. If none left, generate NEW AI questions on same topics. No repeats. Same language as file/video (transcript in video original language, do NOT translate). Return JSON array of flashcards.";
      let out="";
      if(typeof callGeminiApi==='function'){ const r=await callGeminiApi(prompt); out=r?.text||JSON.stringify(r); }
      const box=document.getElementById('flashModeStatusV092'); if(box) box.textContent="Fix Gaps ready: "+wrong.length+" wrong + "+need+" new fillers. Check deck / output.";
      // Save to materials for reuse
      try{ if(typeof materials!=='undefined') materials.push({name:"Fix Gaps Deck", content:out, type:"fixgaps"}); }catch(e){}
    }catch(e){ if(st) st.textContent="Fix Gaps failed: "+e.message; }
  })();
}
function startRepetitionV092(){
  const st=document.getElementById('flashModeStatusV092');
  const dueInfo=document.getElementById('flashDueInfoV092');
  // Per-card SRS data stored in localStorage
  let srs=JSON.parse(localStorage.getItem('studyforge_srs_v092')||'{}');
  const now=Date.now();
  // Build due list from decks: if no SRS yet, all due
  let dueCount=0, total=0;
  try{
    const allDecks=typeof decks!=='undefined'?decks:[];
    allDecks.forEach(d=>{ (d.cards||[]).forEach((c,i)=>{ total++; const key=d.title+"_"+i; const rec=srs[key]; if(!rec || now>=rec.dueDate) dueCount++; }); });
  }catch(e){}
  if(dueInfo) dueInfo.textContent="Repetition: "+dueCount+" cards due today out of "+total+" total. Wrong = sooner, Right = later (1d → 3d → 7d → 14d).";
  if(st) st.textContent="Repetition: Showing only due cards. Answer Again/Hard/Good/Easy to update interval.";
}
function updateSRSV092(cardKey, rating){
  let srs=JSON.parse(localStorage.getItem('studyforge_srs_v092')||'{}');
  let rec=srs[cardKey]||{interval:1, ease:2.5, dueDate:Date.now()};
  if(rating==='again'){ rec.interval=0.01; rec.ease=Math.max(1.3, rec.ease-0.2); }
  else if(rating==='hard'){ rec.interval=Math.max(1, rec.interval*1.2); rec.ease=Math.max(1.3, rec.ease-0.15); }
  else if(rating==='good'){ rec.interval=rec.interval===1?3:Math.round(rec.interval*rec.ease); }
  else if(rating==='easy'){ rec.interval=Math.round(rec.interval*rec.ease*1.3); rec.ease+=0.15; }
  rec.dueDate=Date.now()+rec.interval*24*60*60*1000;
  rec.lastReviewed=Date.now();
  srs[cardKey]=rec; localStorage.setItem('studyforge_srs_v092', JSON.stringify(srs));
  return rec;
}
async function regenerateDeckV092(){
  const st = document.getElementById('flashModeStatusV092');
  const btn = document.getElementById('deckRegenerateBtnV092');
  if (window._sfFlashV092.mode !== 'fixgaps') {
    if (st) st.textContent = "Regenerate Deck only shows after finishing a Fix Gaps deck.";
    alert("Regenerate Deck only works for Fix Gaps. Choose Fix Gaps, finish the deck, then Regenerate.");
    return;
  }
  const wanted = getFlashWantedCount();
  const failed = (window._sfFlashV092.failedList || []).map(function(c){
    return { q: c.q || c.question || c, a: c.a || c.answer || '', readingText: c.readingText || '' };
  });
  const seen = new Set(); const failedUnique = [];
  failed.forEach(function(c){ const k = String(c.q||'').toLowerCase().trim(); if (k && !seen.has(k)) { seen.add(k); failedUnique.push(c); } });
  if (!failedUnique.length) {
    if (st) st.textContent = "Fix Gaps Regenerate: No failed cards. You mastered all - no new deck needed.";
    alert("No failed cards - you mastered them all! No new deck needed.");
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = "Regenerating..."; }
  if (st) st.textContent = "Fix Gaps Regenerate: " + failedUnique.length + " failed + filling to " + wanted + " (file first, then AI)...";
  try {
    const need = Math.max(0, wanted - failedUnique.length);
    let fileQs = [];
    const used = new Set(failedUnique.map(function(c){ return String(c.q||'').toLowerCase().trim(); }));
    try { (typeof decks!=='undefined'?decks:[]).forEach(function(d){ (d.cards||[]).forEach(function(c){ used.add(String(c.q||c.question||'').toLowerCase().trim()); }); }); } catch(e){}
    if (typeof materials!=='undefined') {
      materials.forEach(function(m){
        const lines = (m.content||'').split(/\n|\?/).filter(function(l){ return l.trim().length > 10; });
        lines.forEach(function(l){
          const q = l.trim(); const k = q.toLowerCase();
          if (q && !used.has(k) && !fileQs.includes(q)) fileQs.push(q);
        });
      });
    }
    const fromFile = fileQs.slice(0, need).map(function(q){ return { q: q, a: '(from file)', readingText: '' }; });
    const needAI = Math.max(0, need - fromFile.length);
    let aiQs = [];
    if (needAI > 0) {
      try {
        const failedText = failedUnique.map(function(c,i){ return (i+1)+". Q: "+c.q; }).join("\n");
        const r = await callGeminiApi("Fix Gaps Regenerate. User failed these:\n"+failedText+"\nGenerate "+needAI+" NEW flashcard questions on SAME topics as failed ones, SAME language, do NOT translate, do NOT repeat failed or file ones. Return ONLY JSON array [{\"q\":\"...\",\"a\":\"...\"}].");
        const txt = r?.text||''; const mm = txt.match(/\[.*\]/s); if (mm) aiQs = JSON.parse(mm[0]);
      } catch(e){}
    }
    const allCards = failedUnique.concat(fromFile).concat(aiQs.map(function(q){ return { q: q.q||q.question||'', a: q.a||q.answer||'', readingText: q.readingText||'' }; })).slice(0, Math.max(wanted, failedUnique.length));
    const baseTitle = (typeof activeReviewDeck!=='undefined' && activeReviewDeck?.title) || 'Deck';
    const newTitle = "Fix Gaps - " + baseTitle + " (Regenerated)";
    const newDeck = { title: newTitle, desc: "Failed cards + new fillers. Failed: "+failedUnique.length+", New: "+(allCards.length - failedUnique.length), cards: allCards };
    if (typeof decks!=='undefined') decks.push(newDeck);
    try { if (typeof saveAccountData==='function') await saveAccountData(); } catch(e){}
    try { if (typeof renderDecks==='function') renderDecks(); } catch(e){}
    window._sfFlashV092.failedList = [];
    if (st) st.textContent = "Regenerate done: New deck '"+newTitle+"' - "+failedUnique.length+" failed + "+(allCards.length - failedUnique.length)+" new = "+allCards.length+" cards. Tap it to start.";
    alert("New deck created: "+newTitle+"\n"+failedUnique.length+" failed + "+(allCards.length - failedUnique.length)+" new = "+allCards.length+" cards.\nTap it in Decks to start.");
    if (btn) { btn.classList.add('hidden'); }
  } catch(e) {
    if (st) st.textContent = "Regenerate failed: "+e.message;
    alert("Regenerate failed: "+e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Regenerate Deck - Failed + New Cards"; }
  }
}
// Recall Memory: End-game repeat prompt + Regenerate > Wait > Notification > Start
function askRepeatAgainV092(){
  const want=confirm("Recall Memory: Do you want to repeat this again?");
  if(want){
    // Same game, same questions
    const step=window._sfFlashV092.recallStep||0;
    const intervals=window._sfFlashV092.recallIntervals;
    const waitMin=intervals[Math.min(step, intervals.length-1)] + (step>=intervals.length ? (step-intervals.length+1)*5 : 0);
    window._sfFlashV092.recallStep=step+1;
    scheduleRecallNotificationV092(waitMin);
    const st=document.getElementById('flashModeStatusV092'); if(st) st.textContent="Recall Memory: Wait "+waitMin+" mins, then notification will pop. You can leave the app.";
  } else {
    const st=document.getElementById('flashModeStatusV092'); if(st) st.textContent="Recall Memory: Done. Say No to stop.";
  }
}
function scheduleRecallNotificationV092(waitMin){
  // Request permission if needed
  if('Notification' in window && Notification.permission==='default'){ try{ Notification.requestPermission(); }catch(e){} }
  // Show in-app timer + schedule browser notification
  setTimeout(()=>{
    const msg="Recall Memory ready! Time to repeat - "+waitMin+" mins passed.";
    try{
      if('Notification' in window && Notification.permission==='granted'){ new Notification("StudyForge - Recall Memory", {body: msg}); }
    }catch(e){}
    // Also show in-app
    const st=document.getElementById('flashModeStatusV092'); if(st) st.textContent=msg+" Tap Start to begin next round.";
    if(confirm(msg+" Start now?")){ try{ if(typeof startFlashcardsGame==='function') startFlashcardsGame(); }catch(e){} }
  }, waitMin*60*1000);
  // Also store for GitHub Pages notification fallback
  localStorage.setItem('studyforge_recall_next_v092', String(Date.now()+waitMin*60*1000));
}
// Hook: when flash game ends, ask repeat if mode is recall
(function(){
  // If game has end function, we expose askRepeatAgain for manual use via button
  window.askRepeatAgainV092=askRepeatAgainV092;
})();
