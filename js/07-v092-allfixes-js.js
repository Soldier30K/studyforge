
function showToastV092(msg, type){
  try{
    var el=document.getElementById('toastV092');
    if(!el){ el=document.createElement('div'); el.id='toastV092'; document.body.appendChild(el); }
    el.textContent=msg||'Done';
    el.className='show '+(type||'');
    el.id='toastV092';
    clearTimeout(window._sfToastTimerV092);
    window._sfToastTimerV092=setTimeout(function(){ el.className=''; }, 3200);
  }catch(e){ alert(msg); }
}
window._sfFlashCancelledV092=false;
function cancelFlashModeV092(){
  try{
    window._sfFlashCancelledV092=true;
    var loading=document.getElementById('deckGenLoadingView'); if(loading) loading.classList.add('hidden');
    var main=document.getElementById('deckMainView'); if(main) main.classList.remove('hidden');
    var st=document.getElementById('flashModeStatusV092'); if(st) st.textContent='Cancelled.';
    showToastV092('Flashcards cancelled.', 'warn');
  }catch(e){}
}
function cancelDeckGenV092(){ cancelFlashModeV092(); }
function addFlashCancelButtonsV092(){
  try{
    var sel=document.getElementById('flashModeSelectorV092');
    if(sel && !document.getElementById('flashCancelBtnV092')){
      var b=document.createElement('button');
      b.id='flashCancelBtnV092'; b.textContent='Cancel';
      b.className='px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold';
      b.onclick=cancelFlashModeV092;
      var row=sel.querySelector('.flex.gap-2');
      if(row) row.appendChild(b); else sel.appendChild(b);
    }
    var loading=document.getElementById('deckGenLoadingView');
    if(loading && !document.getElementById('deckGenCancelBtnV092')){
      var c=document.createElement('button');
      c.id='deckGenCancelBtnV092'; c.textContent='Cancel';
      c.className='mt-3 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold';
      c.onclick=cancelFlashModeV092;
      loading.appendChild(c);
    }
  }catch(e){}
}
function fixGeminiLeakV092(){
  try{
    var fab=document.getElementById('geminiChatFabV092');
    if(fab) fab.style.display='none';
    var allowed=['decks','mindmap','notemaker','homework','quizzes','wordgame'];
    var cur=window._sfCurrentTabV092||'overview';
    var showHint=allowed.includes(cur) && (typeof isGameStartedV092==='function' ? isGameStartedV092(cur) : false);
    document.querySelectorAll('button[onclick*="fetchAiTip"]').forEach(function(btn){ btn.style.display=showHint?'':'none'; });
    if(typeof updateGeminiChatVisibilityV092==='function') updateGeminiChatVisibilityV092(cur);
  }catch(e){}
}
(function(){
  var orig=window.switchTab;
  if(orig && !window._sfSwitchTabWrappedV092){
    window._sfSwitchTabWrappedV092=true;
    window.switchTab=function(tabId){ var r=orig.apply(this, arguments); try{ fixGeminiLeakV092(); }catch(e){} return r; };
  }
})();
function getWinRateV092(){
  try{
    var total=0, wins=0;
    var lt=(typeof _sfEnsureLifetime==='function') ? _sfEnsureLifetime() : null;
    if(lt){ total += (lt.count||0); wins += (lt.wins||0); }
    var quiz=(typeof userProfile!=='undefined' && userProfile && userProfile.quizHistoryRecords) ? userProfile.quizHistoryRecords : [];
    quiz.forEach(function(r){ total++; if((r.scorePercent||0)>=70) wins++; });
    (window._sfWordGameHistoryV092||[]).forEach(function(r){ total++; if(r.won) wins++; });
    (window._sfFlashReviewHistoryV092||[]).forEach(function(r){ total++; if(r.correct) wins++; });
    (window._sfMathBreakerHistoryV092||[]).forEach(function(r){ total++; if(r.correct) wins++; });
    var rate=total?Math.round((wins/total)*100):0;
    return {rate:rate, total:total, wins:wins};
  }catch(e){ return {rate:0, total:0, wins:0}; }
}
function getAvgScoreAllGamesV092(){
  try{
    var scores=[];
    var quiz=(typeof userProfile!=='undefined' && userProfile && userProfile.quizHistoryRecords) ? userProfile.quizHistoryRecords : [];
    quiz.forEach(function(r){ if(typeof r.scorePercent==='number') scores.push(r.scorePercent); });
    (window._sfWordGameHistoryV092||[]).forEach(function(r){ if(typeof r.score==='number') scores.push(r.score); });
    (window._sfFlashReviewHistoryV092||[]).forEach(function(r){ if(typeof r.score==='number') scores.push(r.score); });
    (window._sfMathBreakerHistoryV092||[]).forEach(function(r){ if(typeof r.score==='number') scores.push(r.score); });
    if(!scores.length){ if(typeof getAvgScoreV092==='function') return getAvgScoreV092(); return 0; }
    return scores.reduce(function(a,b){return a+b;},0)/scores.length;
  }catch(e){ return 0; }
}
function winRateTooltipHTMLV092(){
  var w=getWinRateV092();
  return '<span class="winrate-wrap-v092" onmouseenter="showWinRateTipV092(this)" onmouseleave="hideWinRateTipV092(this)" onclick="showWinRateTipMobileV092(this)" ontouchstart="showWinRateTipMobileV092(this)">Win Rate: '+w.rate+'%<span class="winrate-tip-v092">Win Rate: '+w.rate+'% - '+w.wins+' wins / '+w.total+' games played</span></span>';
}
function showWinRateTipV092(el){ try{ var tip=el.querySelector('.winrate-tip-v092'); if(tip){ var w=getWinRateV092(); tip.textContent='Win Rate: '+w.rate+'% - '+w.wins+' wins / '+w.total+' games played'; tip.classList.add('show'); } }catch(e){} }
function hideWinRateTipV092(el){ try{ var tip=el.querySelector('.winrate-tip-v092'); if(tip) tip.classList.remove('show'); }catch(e){} }
function showWinRateTipMobileV092(el){
  try{
    if(window.innerWidth>=768) return;
    var tip=el.querySelector('.winrate-tip-v092'); if(!tip) return;
    var w=getWinRateV092(); tip.textContent='Win Rate: '+w.rate+'% - '+w.wins+' wins / '+w.total+' games played';
    tip.classList.add('show');
    clearTimeout(window._sfWinTipTimerV092);
    window._sfWinTipTimerV092=setTimeout(function(){ tip.classList.remove('show'); }, 5000);
  }catch(e){}
}
var ROMAN_TO_GRADE={I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9,X:10,XI:11,XII:12};
function detectGradeFromTextV092(text){
  try{
    if(!text) return null;
    var t=(' '+text+' ').toLowerCase();
    var m=t.match(/(kelas|grade|class|tingkat)\s*(ix|iv|v?i{0,3}|xii?|xi|x|1[0-2]|[1-9])\b/);
    if(m){ var v=m[2].trim().toUpperCase(); if(ROMAN_TO_GRADE[v]) return ROMAN_TO_GRADE[v]; var n=parseInt(v,10); if(n>=1 && n<=12) return n; }
    if(t.includes('kelas')||t.includes('grade')||t.includes('kisi')){
      var m2=t.match(/\b(ix|viii|vii|vi|v|iv|iii|ii|i)\b/);
      if(m2 && ROMAN_TO_GRADE[m2[1].toUpperCase()]) return ROMAN_TO_GRADE[m2[1].toUpperCase()];
    }
    var m3=t.match(/([1-9]|1[0-2])(st|nd|rd|th)\s*grade/);
    if(m3) return parseInt(m3[1],10);
    return null;
  }catch(e){ return null; }
}
function detectSemesterV092(text){ try{ if(!text) return null; var tt=(' '+text+' ').toLowerCase(); if(tt.match(/semester\s*(ganjil|gasal|1|i\b)/) || tt.match(/sem(ester)?\s*1\b/) || tt.match(/smt\s*1\b/) || tt.match(/ganjil/) || tt.match(/gasal/)) return {semester:1, label:'Semester 1 (Ganjil)'}; if(tt.match(/semester\s*(genap|2|ii\b)/) || tt.match(/sem(ester)?\s*2\b/) || tt.match(/smt\s*2\b/) || tt.match(/genap/)) return {semester:2, label:'Semester 2 (Genap)'}; return null; }catch(e){ return null; } }
function detectTahunAjaranV092(text){ try{ if(!text) return null; var m=text.match(/(tahun\s*(ajaran|pelajaran)|ta\s*|tp\s*)?\s*(20\d{2})\s*[\/\-\s]\s*(20\d{2})/i); if(m) return m[3]+'/'+m[4]; var m2=text.match(/\b(20\d{2})\s*\/\s*(20\d{2})\b/); if(m2) return m2[1]+'/'+m2[2]; return null; }catch(e){ return null; } }
function detectCurriculumV092(text){ try{ if(!text) return null; var tt=(' '+text+' ').toLowerCase(); if(tt.includes('merdeka')) return 'Kurikulum Merdeka'; if(tt.includes('k13') || tt.includes('k-13') || tt.includes('kurikulum 2013')) return 'Kurikulum 2013 (K13)'; if(tt.includes('ktsp')) return 'KTSP'; if(tt.includes('kurikulum nasional') || tt.includes('kurikulum')) return 'Kurikulum Nasional (from text)'; return null; }catch(e){ return null; } }
function currentSemesterInfoV092(){ var now=new Date(); var month=now.getMonth()+1; var year=now.getFullYear(); if(month>=7 && month<=12) return {label:'Semester 1 (Ganjil)', tahunAjaran: year+'/'+(year+1)}; return {label:'Semester 2 (Genap)', tahunAjaran: (year-1)+'/'+year}; }
function recordGradeVoteV092(grade, meta, source){
  try{
    if(!grade || grade<1 || grade>12) return;
    var votes=JSON.parse(localStorage.getItem('studyforge_grade_votes_v092')||'[]');
    votes.push({grade:grade, semester:meta?meta.semester:null, ta:meta?meta.ta:null, curriculum:meta?meta.curriculum:null, source:source||'material', at:Date.now()});
    if(votes.length>50) votes=votes.slice(-50);
    localStorage.setItem('studyforge_grade_votes_v092', JSON.stringify(votes));
    determineGradeFromAllMaterialsV092();
  }catch(e){}
}
function determineGradeFromAllMaterialsV092(){
  try{
    var votes=JSON.parse(localStorage.getItem('studyforge_grade_votes_v092')||'[]');
    if(!votes.length) return null;
    var curInfo=currentSemesterInfoV092();
    var currentTAVotes=votes.filter(function(v){ return v.ta && v.ta===curInfo.tahunAjaran; });
    var pool=currentTAVotes.length?currentTAVotes:votes;
    var counts={}; var lastAt={};
    pool.forEach(function(v){ counts[v.grade]=(counts[v.grade]||0)+1; lastAt[v.grade]=Math.max(lastAt[v.grade]||0, v.at||0); });
    var best=null, bestCount=-1, bestAt=-1;
    Object.keys(counts).forEach(function(k){
      var g=parseInt(k,10); var c=counts[k]; var at=lastAt[k];
      if(c>bestCount || (c===bestCount && at>bestAt) || (c===bestCount && at===bestAt && g>best)) { best=g; bestCount=c; bestAt=at; }
    });
    if(best){
      var prev=parseInt(localStorage.getItem('studyforge_grade_auto')||'',10);
      localStorage.setItem('studyforge_grade_auto', String(best));
      localStorage.setItem('studyforge_grade', String(best));
      if(prev!==best){
        showToastV092('App determined your grade: Grade '+best+' from '+pool.length+' material(s).', 'success');
        if(typeof renderLeaderboardV092==='function') renderLeaderboardV092();
      }
      return best;
    }
    return null;
  }catch(e){ return null; }
}
function rescanAllMaterialsForGradeV092(){
  try{
    var allTexts=[];
    if(typeof materials!=='undefined' && Array.isArray(materials)){
      materials.forEach(function(m){ allTexts.push(((m.title||'')+' '+(m.content||'')+' '+(m.name||''))); });
    }
    var transcriptArr=JSON.parse(localStorage.getItem('studyforge_transcript_materials_v092')||'[]');
    transcriptArr.forEach(function(m){ allTexts.push(((m.title||'')+' '+(m.content||''))); });
    if(!allTexts.length) return null;
    localStorage.setItem('studyforge_grade_votes_v092', JSON.stringify([]));
    allTexts.forEach(function(txt){
      var g=detectGradeFromTextV092(txt);
      if(g){
        var sem=detectSemesterV092(txt); var ta=detectTahunAjaranV092(txt); var curr=detectCurriculumV092(txt);
        var votes=JSON.parse(localStorage.getItem('studyforge_grade_votes_v092')||'[]');
        votes.push({grade:g, semester:sem?sem.semester:null, ta:ta, curriculum:curr, source:'rescan-all-materials', at:Date.now()});
        localStorage.setItem('studyforge_grade_votes_v092', JSON.stringify(votes));
      }
    });
    return determineGradeFromAllMaterialsV092();
  }catch(e){ return null; }
}
function runGradeDetectorV092(text, source){
  try{
    var g=detectGradeFromTextV092(text);
    var sem=detectSemesterV092(text);
    var ta=detectTahunAjaranV092(text);
    var curr=detectCurriculumV092(text);
    var curInfo=currentSemesterInfoV092();
    var box=document.getElementById('gradeDetectorBoxV092');
    if(!g && !sem && !ta && !curr){ if(box){ box.classList.add('hidden'); box.textContent=''; } return null; }
    if(g) recordGradeVoteV092(g, {semester:sem?sem.semester:null, ta:ta, curriculum:curr}, source);
    var determined=parseInt(localStorage.getItem('studyforge_grade_auto')||'',10) || g;
    var html='Grade Detector (App determines grade - you cannot change it manually): ';
    if(g) html+='found <b>Grade '+g+'</b> from '+(source||'material')+'. ';
    if(determined) html+='App determined grade: <b>Grade '+determined+'</b> from all materials.<br>';
    if(sem) html+='Semester: <b>'+sem.label+'</b> (from material)<br>';
    else html+='Semester: <span class="text-slate-400">not in material</span> - current is <b>'+curInfo.label+'</b><br>';
    if(ta) html+='Tahun Ajaran: <b>'+ta+'</b> (from material)<br>';
    else html+='Tahun Ajaran: <span class="text-slate-400">not in material</span> - current TA is <b>'+curInfo.tahunAjaran+'</b><br>';
    if(curr) html+='Curriculum: <b>'+curr+'</b> (from material)<br>';
    else html+='Curriculum: <span class="text-slate-400">not in material</span> - national curriculum now is <b>Kurikulum Merdeka</b><br>';
    if(box){ box.classList.remove('hidden'); box.innerHTML=html; }
    return determined;
  }catch(e){ return null; }
}
function confirmGradeV092(g){
  try{ showToastV092('Grade is determined by app from your materials, not manual.', 'warn'); determineGradeFromAllMaterialsV092(); }catch(e){}
}
function thinkTitleAndGradeWithGeminiV092(script){
  // App/Gemini thinks title + grade from content, user does NOT have to type title or grade
  return new Promise(async function(resolve){
    try{
      var fallbackTitle = (script.split(/\n/).find(function(l){ return l.trim().length>5; })||'Transcript Material').trim().slice(0,60);
      var fallback = {title: fallbackTitle, grade: null, semester: null, curriculum: null, tahunAjaran: null};
      // If regex already finds grade, still ask Gemini only for title if needed - keep it fast, no extra call if title already in fallback
      // Try Gemini for grade + title when no explicit grade in text
      var hasExplicitGrade = !!detectGradeFromTextV092(script);
      if(hasExplicitGrade){ resolve(fallback); return; }
      if(typeof callGeminiApi !== 'function'){ resolve(fallback); return; }
      var prompt = 'From this transcript, return ONLY JSON {"title": "short title", "grade": 1-12 or null, "semester": 1 or 2 or null, "curriculum": "Kurikulum Merdeka" or "Kurikulum 2013 (K13)" or null, "tahunAjaran": "2026/2027" or null}. Infer grade from difficulty / topic if not written. Do NOT explain. Transcript: ' + script.slice(0,4000);
      var res = await callGeminiApi(prompt);
      var data = parseAiJson(res.text);
      if(data && (data.title || data.grade)){ resolve({title: data.title||fallbackTitle, grade: data.grade||null, semester: data.semester||null, curriculum: data.curriculum||null, tahunAjaran: data.tahunAjaran||null}); return; }
      resolve(fallback);
    }catch(e){ 
      var fb = (script.split(/\n/).find(function(l){ return l.trim().length>5; })||'Transcript Material').trim().slice(0,60);
      resolve({title: fb, grade: null, semester: null, curriculum: null, tahunAjaran: null});
    }
  });
}
async function saveTranscriptAsMaterialV092(){   try{
    var title='';
    var script=(document.getElementById('transcriptScriptInputV092')?.value||'').trim();
    var st=document.getElementById('transcriptStatusV092');
    if(!script){ if(st) st.textContent='Paste the script first.'; showToastV092('Paste the script first.', 'warn'); return; }
    // APP THINKS TITLE + GRADE - no title field, title is always auto-generated from script
    if(st) st.textContent='App is thinking title + grade from script...';
    var thought=await thinkTitleAndGradeWithGeminiV092(script);
    title=thought.title||('Transcript Material - '+new Date().toLocaleDateString());
    // If Gemini thought a grade, record it as a vote so ranking uses it even without explicit Kelas IX in text
    if(thought.grade && thought.grade>=1 && thought.grade<=12){
      try{ recordGradeVoteV092(thought.grade, {semester:thought.semester, ta:thought.tahunAjaran, curriculum:thought.curriculum}, 'transcript-gemini-think'); }catch(e){}
    }
    await db.materials.add({username: currentUser, name: title + ' (Transcript)', size: (script.length/1024).toFixed(1)+' KB', content: script});
    materials = await db.materials.where('username').equals(currentUser).toArray();
    renderMaterials();
    if(st) st.textContent='Saved as material: '+title+' (app thought title + grade)';
    showToastV092('Saved as material: '+title, 'success');
    runGradeDetectorV092(title+' '+script, 'transcript');
  }catch(e){ showToastV092('Save failed: '+e.message, 'error'); } }
function clearTranscriptInputsV092(){ try{ var b=document.getElementById('transcriptScriptInputV092'); if(b) b.value=''; var st=document.getElementById('transcriptStatusV092'); if(st) st.textContent=''; }catch(e){} }
function ensureAutoSaveV092(){
  try{
    if(window._sfAutoSaveStartedV092) return; window._sfAutoSaveStartedV092=true;
    // V093: duplicate 30s timer removed — startAutoSaveV092() is the single 30s autosave timer.
    // ensureAutoSaveV092 now only handles save-on-close.
    window.addEventListener('beforeunload', function(){ try{ if(typeof saveAllDataV092==='function') saveAllDataV092(); if(typeof syncToFirebaseV092==='function') syncToFirebaseV092(); }catch(e){} });
  }catch(e){}
}
window._sfPendingBirthdayV092=null;
function confirmBirthdayV092(e){
  try{
    var input=document.getElementById('profileBirthday'); var val=input ? input.value : '';
    if(!val) return;
    var stored=localStorage.getItem('studyforge_birthday')||'';
    if(stored===val) return;
    window._sfPendingBirthdayV092=val;
    var hasYear = val && val.split('-').length===3 && val.split('-')[0].length===4;
    var label = hasYear ? 'birthdate' : 'birthday';
    var l1=document.getElementById('birthdayConfirmLabelV092'); if(l1) l1.textContent=label;
    var l2=document.getElementById('birthdayConfirmLabel2V092'); if(l2) l2.textContent=label;
    var lv=document.getElementById('birthdayConfirmValueV092'); if(lv) lv.textContent=' ('+val+')';
    var modal=document.getElementById('birthdayConfirmModalV092'); if(modal) modal.classList.add('open');
    if(stored && input) input.value=stored;
  }catch(err){}
}
function cancelBirthdayV092(){
  try{
    window._sfPendingBirthdayV092=null;
    var modal=document.getElementById('birthdayConfirmModalV092'); if(modal) modal.classList.remove('open');
    var input=document.getElementById('profileBirthday'); var stored=localStorage.getItem('studyforge_birthday')||''; if(input) input.value=stored;
    showToastV092('Birthday change cancelled.', 'warn');
  }catch(e){}
}
function doSaveBirthdayV092(){
  try{
    var val=window._sfPendingBirthdayV092;
    var modal=document.getElementById('birthdayConfirmModalV092'); if(modal) modal.classList.remove('open');
    if(!val) return;
    var lastChange=parseInt(localStorage.getItem('studyforge_birthday_last_change')||'0',10);
    var now=Date.now(); var oneYear=365*24*60*60*1000;
    if(lastChange && (now-lastChange)<oneYear){ showToastV092('Birthday can only be changed once per year.', 'error'); var input=document.getElementById('profileBirthday'); var stored=localStorage.getItem('studyforge_birthday')||''; if(input) input.value=stored; return; }
    localStorage.setItem('studyforge_birthday', val); localStorage.setItem('studyforge_birthday_last_change', String(now));
    if(typeof saveProfileExtraV092==='function'){ var inp=document.getElementById('profileBirthday'); if(inp) inp.value=val; try{ saveProfileExtraV092(); }catch(e){} }
    var hasYear = val.split('-').length===3 && val.split('-')[0].length===4;
    showToastV092('Saved '+(hasYear?'birthdate':'birthday')+': '+val, 'success');
    var st=document.getElementById('profileBirthdayStatus'); if(st) st.textContent='Saved '+(hasYear?'birthdate':'birthday')+' - can be changed once per year.';
  }catch(e){ showToastV092('Birthday save failed.', 'error'); }
}
function sortLeaderboardAllGamesV092(list){
  try{
    return list.sort(function(a,b){
      if(a.grade!==b.grade){ var d=(a.avg||0)-(b.avg||0); if(a.grade<b.grade && d>70) return -1; if(b.grade<a.grade && (b.avg-a.avg)>70) return 1; return b.grade-a.grade; }
      if(Math.abs((a.avg||0)-(b.avg||0))>0.001) return b.avg-a.avg;
      return (a.firstLearned||0)-(b.firstLearned||0);
    });
  }catch(e){ return list; }
}
function userCardHTMLV092(u, isMe){
  var w=u.winRate!=null?u.winRate:getWinRateV092().rate;
  var avg=(u.avg!=null?Math.round(u.avg):0);
  return '<div class="user-card-v092" onclick="showUserProfileV092(\''+(u.username||'').replace(/'/g,"\\'")+'\')"><div class="user-card-pfp-v092">PFP</div><div class="flex-1 min-w-0"><span class="user-card-username-v092">'+(u.username||'You')+'</span><div class="text-[11px] text-slate-500 mt-1">Grade '+(u.grade||1)+' - <span>'+winRateTooltipHTMLV092()+'</span> - Avg Score: '+avg+'%</div></div><span class="text-[11px] text-brand-500 font-bold">'+(isMe?'You':'View')+' -&gt;</span></div>';
}
function requestCardHTMLV092(u){
  return '<div class="user-card-v092" style="cursor:default"><div class="user-card-pfp-v092">PFP</div><div class="flex-1 min-w-0"><span class="user-card-username-v092">'+(u.username||'')+'</span></div><button onclick="acceptFriendV092(\''+(u.username||'').replace(/'/g,"\\'")+'\')" class="px-3 py-2 rounded-xl bg-green-500 text-white text-[11px] font-bold">ACCEPT</button><button onclick="ignoreFriendV092(\''+(u.username||'').replace(/'/g,"\\'")+'\')" class="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-[11px] font-bold">IGNORE</button></div>';
}
function showUserProfileV092(username){ showToastV092('Profile view for '+username+' - coming in later update.', 'success'); }
function acceptFriendV092(name){
  try{
    var reqs=JSON.parse(localStorage.getItem('studyforge_friend_requests_v092')||'[]'); reqs=reqs.filter(function(r){ return r.username!==name; }); localStorage.setItem('studyforge_friend_requests_v092', JSON.stringify(reqs));
    var incoming=JSON.parse(localStorage.getItem('studyforge_friend_incoming_v092')||'[]'); incoming=incoming.filter(function(r){ return (r.username||r)!==name; }); localStorage.setItem('studyforge_friend_incoming_v092', JSON.stringify(incoming));
    var friends=JSON.parse(localStorage.getItem('studyforge_friends_v092')||'[]');
    if(!friends.find(function(f){ return f.username===name; })){ friends.push({username:name, grade:1, avg:70, firstLearned:Date.now(), winRate:0}); localStorage.setItem('studyforge_friends_v092', JSON.stringify(friends)); }
    showToastV092('Accepted '+name, 'success'); if(typeof renderLeaderboardV092==='function') renderLeaderboardV092();
  }catch(e){}
}
function ignoreFriendV092(name){
  try{
    var reqs=JSON.parse(localStorage.getItem('studyforge_friend_requests_v092')||'[]'); reqs=reqs.filter(function(r){ return r.username!==name; }); localStorage.setItem('studyforge_friend_requests_v092', JSON.stringify(reqs));
    var incoming=JSON.parse(localStorage.getItem('studyforge_friend_incoming_v092')||'[]'); incoming=incoming.filter(function(r){ return (r.username||r)!==name; }); localStorage.setItem('studyforge_friend_incoming_v092', JSON.stringify(incoming));
    showToastV092('Ignored '+name, 'warn'); if(typeof renderLeaderboardV092==='function') renderLeaderboardV092();
  }catch(e){}
}
window._sfLeaderboardPageV092=1;
function sfHasGmailLb(){ var u=window._sfAuth&&window._sfAuth.currentUser; return !!(u&&u.providerData.some(function(p){ return p.providerId==='google.com'&&/@gmail\.com$/i.test(p.email||''); })); }
function renderLeaderboardV092(){   try{
    var box=document.getElementById('leaderboardList'); if(!box) return;
    var myName=document.getElementById('profileUsernameDisplay')?.textContent||'You';
    var w=getWinRateV092();
    var totalGames=(w && (w.played!=null?w.played:w.total))||0;
    var friendsRaw=JSON.parse(localStorage.getItem('studyforge_friends_v092')||'[]');
    // EMPTY CHECK: no data = no friends + no games played + avg 0 -> show nothing to see here, not fake Grade 1 Avg 0%
    var hasData = (friendsRaw.length>0) || (totalGames>0) || ((typeof userProfile!=='undefined' && userProfile && userProfile.quizHistoryRecords && userProfile.quizHistoryRecords.length>0));
    if(!hasData){
      box.innerHTML='<p class="text-xs text-slate-400">nothing to see here...</p>';
      var fl=document.getElementById('friendsListV092'); if(fl) fl.innerHTML='<p class="text-[11px] text-slate-400">nothing to see here...</p>';
      var yourCard=document.getElementById('yourCardV092'); if(yourCard) yourCard.innerHTML='<p class="text-xs text-slate-400">nothing to see here...</p>';
      var mr=document.getElementById('myLeaderboardRank'); if(mr) mr.textContent='-';
      var req=document.getElementById('friendRequestsV092'); if(req) req.innerHTML='<p class="text-[11px] text-slate-400">nothing to see here...</p>';
      try{ renderFriendRequestsV092(); }catch(e){}
      return;
    }
    var me={username:myName, grade:(typeof getGradeLevelV092==='function'?getGradeLevelV092():1), avg:getAvgScoreAllGamesV092(), firstLearned:parseInt(localStorage.getItem('studyforge_first_learned')||'0',10)||0, winRate:w.rate, isMe:true};
    var friends=friendsRaw.map(function(f){ return {username:f.username, grade:f.grade||1, avg:(f.avg!=null?f.avg:70), firstLearned:f.firstLearned||Date.now(), winRate:f.winRate!=null?f.winRate:0}; });
    var linked=friends.filter(function(f,i){ return friendsRaw[i].gmail===true; });
    var all=sortLeaderboardAllGamesV092(sfHasGmailLb()?[me, ...linked]:linked);
    var perPage=6; var totalPages=Math.max(1, Math.ceil(all.length/perPage));
    if(window._sfLeaderboardPageV092>totalPages) window._sfLeaderboardPageV092=totalPages;
    if(window._sfLeaderboardPageV092<1) window._sfLeaderboardPageV092=1;
    var page=window._sfLeaderboardPageV092; var start=(page-1)*perPage; var pageItems=all.slice(start, start+perPage);
    var html='<div class="space-y-2"><h4 class="font-bold text-xs">Leaderboard - Page '+page+' / '+totalPages+'</h4><p class="text-[11px] text-slate-400">Sorting: Grade Level - Average Score - Older Learner. Exception: If lower grade avg is &gt;70 more than higher grade avg, lower grade wins.</p><p class="text-[11px] text-amber-500">Only accounts connected with Gmail are ranked.'+(sfHasGmailLb()?'':' Connect yours to appear.')+'</p>';
    pageItems.forEach(function(u, idx){
      var globalRank=start+idx+1; var icon='';
      if(globalRank===1) icon='💎';
      else if(globalRank===2) icon='🥇';
      else if(globalRank===3) icon='🥈';
      else if(globalRank===4) icon='🥉';
      html+='<div class="lb-row-v092" onclick="showUserProfileV092('+sfEscV117(JSON.stringify(String(u.username||'')))+')"><span>'+(icon||globalRank)+'</span><span class="lb-username">['+sfEscV117(u.username||'')+']</span><span class="lb-grade">Grade '+sfEscV117(u.grade||1)+'</span><span class="lb-avg">Avg Score: '+Math.round(u.avg||0)+'%</span></div>';
    });
    html+='</div>';
    // Pagination: Back hidden on first page, Next hidden on last page
    if(totalPages>1){
      html+='<div class="flex justify-between mt-3">';
      if(page>1) html+='<button onclick="changeLeaderboardPageV092(-1)" class="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold">Back</button>';
      else html+='<span></span>';
      if(page<totalPages) html+='<button onclick="changeLeaderboardPageV092(1)" class="px-3 py-1.5 rounded-xl bg-brand-500 text-white text-xs font-bold">Next</button>';
      html+='</div>';
    }
    box.innerHTML=html;
    var mr2=document.getElementById('myLeaderboardRank'); if(mr2) mr2.textContent=sfHasGmailLb()?'#'+(all.findIndex(function(u){ return u.isMe; })+1):'-';
    var fl2=document.getElementById('friendsListV092'); if(fl2) fl2.innerHTML=friends.length?friends.map(function(f){ return '<div class="flex justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border"><span class="text-xs">'+sfEscV117(f.username)+'</span><span class="text-[11px]">Grade '+sfEscV117(f.grade)+' - '+Math.round(f.avg)+'%</span></div>'; }).join(''):'<p class="text-[11px] text-slate-400">nothing to see here...</p>';
    try{ renderFriendRequestsV092(); }catch(e){}
    // Your Card - also show nothing to see here if no data (already handled above, this is for hasData case)
    var yourCard2=document.getElementById('yourCardV092'); if(yourCard2){ /* kept from previous render - do not overwrite if already filled by other code */ }
  }catch(e){ console.log(e); } }
function changeLeaderboardPageV092(delta){ window._sfLeaderboardPageV092=Math.max(1, (window._sfLeaderboardPageV092||1)+delta); renderLeaderboardV092(); }
(function(){
  var origHandle=window.handleGeneralMaterialUpload;
  if(origHandle && !window._sfGradeHookV092){
    window._sfGradeHookV092=true;
    window.handleGeneralMaterialUpload=function(e){
      var files=e && e.target && e.target.files ? Array.from(e.target.files) : [];
      files.forEach(function(f){ runGradeDetectorV092(f.name, 'file name'); });
      return origHandle.apply(this, arguments);
    };
  }
})();
document.addEventListener('DOMContentLoaded', function(){ try{ addFlashCancelButtonsV092(); fixGeminiLeakV092(); ensureAutoSaveV092(); var storedBd=localStorage.getItem('studyforge_birthday')||''; var inp=document.getElementById('profileBirthday'); if(inp && storedBd) inp.value=storedBd; if(typeof renderLeaderboardV092==='function') renderLeaderboardV092(); }catch(e){} });
setTimeout(function(){ try{ addFlashCancelButtonsV092(); fixGeminiLeakV092(); ensureAutoSaveV092(); }catch(e){} }, 800);
