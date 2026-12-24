

window._sfQuestV079 = JSON.parse(localStorage.getItem('studyforge_quests_v092')||'{}');
window._sfQuestDisplayV079 = JSON.parse(localStorage.getItem('studyforge_quest_display_v092')||'null');
function saveQuestV079(){ localStorage.setItem('studyforge_quests_v092', JSON.stringify(window._sfQuestV079)); }
function saveQuestDisplayV079(){ localStorage.setItem('studyforge_quest_display_v092', JSON.stringify(window._sfQuestDisplayV079)); }
const QUEST_POOL_V079 = [
  {id:'win3', title:'Win 3 Games', coins:40, exp:40, type:'quest', label:'Quest • Easy'},
  {id:'gtwEasy', title:'Win Guess The Word — Easy Mode 3 Times', coins:30, exp:30, type:'quest', label:'Quest • Easy'},
  {id:'gtwNormal', title:'Win Guess The Word — Normal Mode 3 Times', coins:50, exp:50, type:'quest', label:'Quest • Easy'},
  {id:'diffModes', title:'Win 3 Different Gamemodes', coins:60, exp:60, type:'quest', label:'Quest • Easy'},
];
const MISSION_POOL_V079 = [
  {id:'perfectQuiz', title:'Win 1 Quizzes Game (min 5 questions) Without Getting One Wrong', coins:120, exp:120, type:'mission', label:'Mission • Hard'},
  {id:'perfectFlash', title:'Win 1 Flashcards Without Getting One Wrong', coins:120, exp:120, type:'mission', label:'Mission • Hard'},
  {id:'gtwHard', title:'Win Guess The Word — Hard Mode 3 Times', coins:100, exp:100, type:'mission', label:'Mission • Hard'},
  {id:'quiz15', title:'Win 1 Game of 15 Questions Quizzes', coins:150, exp:150, type:'mission', label:'Mission • Hard'},
];
function shuffleArr(a){ const arr=[...a]; for(let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]]; } return arr; }
function ensureQuestDisplayV079(){
  const now=Date.now();
  let d=window._sfQuestDisplayV079;
  if(!d){ d={quests: shuffleArr(QUEST_POOL_V079).slice(0,3).map(x=>x.id), missions: shuffleArr(MISSION_POOL_V079).slice(0,3).map(x=>x.id), cooldownUntil:0}; window._sfQuestDisplayV079=d; saveQuestDisplayV079(); }
  if(d.cooldownUntil && now < d.cooldownUntil){ return d; }
  if(d.cooldownUntil && now >= d.cooldownUntil){
    d={quests: shuffleArr(QUEST_POOL_V079).slice(0,3).map(x=>x.id), missions: shuffleArr(MISSION_POOL_V079).slice(0,3).map(x=>x.id), cooldownUntil:0};
    window._sfQuestDisplayV079=d; saveQuestDisplayV079();
  }
  return d;
}
function claimQuestV079(type){
  const all=[...QUEST_POOL_V079, ...MISSION_POOL_V079];
  const item=all.find(x=>x.id===type);
  if(!item) return;
  if(window._sfQuestV079['claimed_'+type]){ alert("Already claimed in this set."); return; }
  if(typeof userProfile!=='undefined'){ userProfile.coins=(userProfile.coins||0)+item.coins; userProfile.xp=(userProfile.xp||0)+item.exp; }
  window._sfQuestV079['claimed_'+type]=true; saveQuestV079();
  alert("Claimed "+item.coins+" Coins & "+item.exp+" EXP!");
  if(typeof saveAccountData==='function') try{ saveAccountData(); }catch(e){}
  if(typeof updateStats==='function') try{ updateStats(); }catch(e){}
  updateQuestV079UI();
  checkAllQuestsDoneV079();
}
function checkAllQuestsDoneV079(){
  const d=ensureQuestDisplayV079();
  const allIds=[...d.quests, ...d.missions];
  const allClaimed=allIds.every(id=>window._sfQuestV079['claimed_'+id]);
  if(allClaimed && allIds.length===6){
    const until=Date.now()+60*60*1000;
    window._sfQuestDisplayV079.cooldownUntil=until;
    window._sfQuestDisplayV079._lastCooldown=until;
    allIds.forEach(id=>{ delete window._sfQuestV079['claimed_'+id]; });
    saveQuestV079(); saveQuestDisplayV079();
    updateQuestV079UI();
    alert("All 3 Quests + 3 Missions done! 1 hour cooldown started. Come back for a new random set.");
  }
}
function updateQuestV079UI(){
  const d=ensureQuestDisplayV079();
  const now=Date.now();
  const coolEl=document.getElementById('questCooldownViewV079');
  const dispEl=document.getElementById('questDisplayV079');
  if(d.cooldownUntil && now < d.cooldownUntil){
    if(coolEl) coolEl.classList.remove('hidden');
    if(dispEl) dispEl.classList.add('hidden');
    const left=Math.max(0, d.cooldownUntil-now);
    const mm=Math.floor(left/60000), ss=Math.floor((left%60000)/1000);
    const tEl=document.getElementById('questCooldownTimerV079'); if(tEl) tEl.textContent=String(mm).padStart(2,'0')+":"+String(ss).padStart(2,'0');
    return;
  }
  if(coolEl) coolEl.classList.add('hidden');
  if(dispEl) dispEl.classList.remove('hidden');
  const q=window._sfQuestV079||{};
  function progressText(item){
    if(item.id==='win3') return 'Progress: '+(q.win3||0)+'/3';
    if(item.id==='gtwEasy') return 'Progress: '+(q.gtwEasy||0)+'/3';
    if(item.id==='gtwNormal') return 'Progress: '+(q.gtwNormal||0)+'/3';
    if(item.id==='diffModes') return 'Progress: '+(q.diffModes?.length||0)+'/3 modes';
    if(item.id==='gtwHard') return 'Progress: '+(q.gtwHard||0)+'/3';
    if(item.id==='perfectQuiz') return 'Status: '+(q.perfectQuiz?"Done":"Not done");
    if(item.id==='perfectFlash') return 'Status: '+(q.perfectFlash?"Done":"Not done");
    if(item.id==='quiz15') return 'Status: '+(q.quiz15?"Done":"Not done");
    return '';
  }
  function isDone(item){
    if(item.id==='win3') return (q.win3||0)>=3;
    if(item.id==='gtwEasy') return (q.gtwEasy||0)>=3;
    if(item.id==='gtwNormal') return (q.gtwNormal||0)>=3;
    if(item.id==='diffModes') return (q.diffModes?.length||0)>=3;
    if(item.id==='gtwHard') return (q.gtwHard||0)>=3;
    if(item.id==='perfectQuiz') return !!q.perfectQuiz;
    if(item.id==='perfectFlash') return !!q.perfectFlash;
    if(item.id==='quiz15') return !!q.quiz15;
    return false;
  }
  function cardHTML(item){
    const done=isDone(item);
    const claimed=!!q['claimed_'+item.id];
    const canClaim=done && !claimed;
    return '<div class="p-4 rounded-2xl bg-slate-100/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800"><div class="flex justify-between"><div><span class="text-[10px] font-bold '+(item.type==='quest'?'text-brand-500':'text-purple-500')+' uppercase">'+item.label+'</span><p class="font-bold text-sm mt-1">'+item.title+'</p><p class="text-xs text-slate-400">'+progressText(item)+'</p></div><div class="text-right text-xs"><p class="text-amber-500 font-bold">'+item.coins+' Coins</p><p class="text-brand-500">'+item.exp+' EXP</p>'+(canClaim?'<button onclick="claimQuestV079(\''+sfIdV117(item.id)+'\')" class="mt-2 px-3 py-1 bg-brand-500 text-white text-[10px] font-bold rounded-lg">Claim</button>':(claimed?'<p class="mt-2 text-[10px] text-green-500 font-bold">Claimed</p>':'<p class="mt-2 text-[10px] text-slate-400">'+(done?'Ready to claim':'In progress')+'</p>'))+'</div></div></div>';
  }
  const questCont=document.getElementById('questListContainerV079');
  const missionCont=document.getElementById('missionListContainerV079');
  if(questCont) questCont.innerHTML=d.quests.map(id=>{ const it=QUEST_POOL_V079.find(x=>x.id===id); return it?cardHTML(it):''; }).join('');
  if(missionCont) missionCont.innerHTML=d.missions.map(id=>{ const it=MISSION_POOL_V079.find(x=>x.id===id); return it?cardHTML(it):''; }).join('');
}
function recordQuestWin(mode, opts){
  const q=window._sfQuestV079;
  q.win3=(q.win3||0)+1;
  if(!q.diffModes) q.diffModes=[];
  if(mode && !q.diffModes.includes(mode)) q.diffModes.push(mode);
  if(mode==='wordgame'){
    const d=(opts?.difficulty||'easy').toLowerCase();
    if(d.includes('hard')) q.gtwHard=(q.gtwHard||0)+1;
    else if(d.includes('normal')) q.gtwNormal=(q.gtwNormal||0)+1;
    else q.gtwEasy=(q.gtwEasy||0)+1;
  }
  if(mode==='quiz' && opts?.perfect && (opts?.qty||0)>=5) q.perfectQuiz=true;
  if(mode==='flash' && opts?.perfect) q.perfectFlash=true;
  if(mode==='quiz' && (opts?.qty||0)>=15) q.quiz15=true;
  saveQuestV079(); updateQuestV079UI();
}
window.answerPreGenMode = function(mode){
  window._sfPreGenMode=mode;
  try{ document.getElementById('preGenModal')?.classList.add('hidden'); }catch(e){}
  if(typeof executeGeneration==='function') executeGeneration();
};
setInterval(()=>{ try{ updateQuestV079UI(); }catch(e){} }, 1000);
/* ===== Custom Quests V095 ===== */
function getCustomQuestsV095(){ try{ return JSON.parse(localStorage.getItem('studyforge_custom_quests_v095')||'[]'); }catch(e){ return []; } }
function saveCustomQuestsV095(list){ try{ localStorage.setItem('studyforge_custom_quests_v095', JSON.stringify(list)); }catch(e){} }
function escV095(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function openCustomQuestModalV095(){
  var m=document.getElementById('customQuestModalV095'); if(!m) return;
  var d=document.getElementById('customQuestDateV095'); if(d && !d.value){ d.value=new Date().toISOString().slice(0,10); }
  var t=document.getElementById('customQuestTimeV095'); if(t && !t.value){ t.value='19:00'; }
  m.classList.remove('hidden');
}
function closeCustomQuestModalV095(){ document.getElementById('customQuestModalV095')?.classList.add('hidden'); }
async function askCustomQuestNotifPermissionV095(){
  try{
    if(!('Notification' in window)) return;
    if(Notification.permission==='default'){
      try{ var p=await Notification.requestPermission(); if(p==='granted'){ try{ sfRegisterPushV096(); }catch(e){} } }catch(e){}
    }
  }catch(e){}
}
function createCustomQuestV095(){
  // Ask once, on the Create click (a user gesture) — browsers only allow the prompt from a click/tap.
  try{ askCustomQuestNotifPermissionV095(); }catch(e){}
  var title=(document.getElementById('customQuestTitleV095')?.value||'').trim();
  var desc=(document.getElementById('customQuestDescV095')?.value||'').trim();
  var date=document.getElementById('customQuestDateV095')?.value||'';
  var time=document.getElementById('customQuestTimeV095')?.value||'19:00';
  var snoozeMin=parseInt(document.getElementById('customQuestSnoozeV095')?.value||'30',10);
  if(!title){ alert('Add a title first.'); return; }
  if(!date){ alert('Pick a due date.'); return; }
  var dueDate = new Date(date+'T'+(time||'19:00'));
  var due = dueDate.getTime();
  if(isNaN(due)){ alert('Invalid due date/time.'); return; }
  var list=getCustomQuestsV095();
  list.unshift({ id:'cq_'+Date.now()+'_'+Math.floor(Math.random()*1000), title:title, desc:desc, due:due, snoozeMin:snoozeMin, done:false, claimed:false, notified:false, createdAt:Date.now() });
  saveCustomQuestsV095(list);
  try{ sfSaveCustomQuestToCloudV096(list[0]); sfRegisterPushV096(); }catch(e){}
  document.getElementById('customQuestTitleV095').value=''; document.getElementById('customQuestDescV095').value='';
  closeCustomQuestModalV095(); renderCustomQuestsV095(); try{ sfClkOpenV159(); }catch(e){}
  if(typeof saveAccountData==='function'){ try{ saveAccountData(); }catch(e){} }
}
function renderCustomQuestsV095(){
  var cont=document.getElementById('customQuestListV095'); if(!cont) return;
  var empty=document.getElementById('customQuestEmptyV095');
  var list=getCustomQuestsV095();
  if(empty) empty.style.display=list.length?'none':'';
  if(!list.length){ cont.innerHTML=''; return; }
  cont.innerHTML=list.map(function(q){
    var dueStr=new Date(q.due).toLocaleString([], {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'});
    var overdue=!q.done && Date.now()>q.due;
    return '<div class="p-4 rounded-2xl bg-slate-100/50 dark:bg-slate-900/50 border '+(q.done?'border-green-500/40':'border-slate-200 dark:border-slate-800')+'">'
      +'<div class="flex justify-between gap-2"><div class="min-w-0"><p class="font-bold text-sm truncate">'+escV095(q.title)+'</p>'
      +(q.desc?'<p class="text-xs text-slate-400 mt-1">'+escV095(q.desc)+'</p>':'')
      +'<p class="text-[11px] mt-1 '+(overdue?'text-red-500 font-bold':'text-slate-400')+'">Due: '+escV095(dueStr)+(overdue?' • Overdue':'')+(q.done?' • Done':'')+'</p>'+(q.done?'':(q.clockStopped?'<p class="text-[11px] font-bold mt-0.5 text-slate-400">⏹ Timer stopped · <button type="button" onclick="sfClkResumeV159(\''+sfIdV117(q.id)+'\')" class="underline text-sky-500">Resume</button></p>':'<p class="text-[11px] font-bold mt-0.5 '+(overdue?'text-red-500':'text-brand-500')+'" data-sf-cq-due="'+Number(q.due)+'">'+(typeof sfCqCountdownTextV159==='function'?sfCqCountdownTextV159(q.due):'')+'</p>'))+'</div>'
      +'<div class="text-right text-xs shrink-0"><p class="text-amber-500 font-bold">70 Coins</p><p class="text-brand-500">70 EXP</p></div></div>'
      +'<div class="flex gap-2 mt-3">'
      +(q.done
        ?'<span class="flex-1 py-2 text-center rounded-xl bg-green-500/15 text-green-500 text-xs font-bold">✓ Completed</span>'
        :'<button onclick="completeCustomQuestV095(\''+sfIdV117(q.id)+'\')" class="flex-1 py-2 rounded-xl bg-brand-500 text-white text-xs font-bold">Complete + Claim</button>'
         +'<button onclick="snoozeCustomQuestV095(\''+sfIdV117(q.id)+'\')" class="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold">💤 Snooze</button>')
      +'<button onclick="deleteCustomQuestV095(\''+sfIdV117(q.id)+'\')" class="px-3 py-2 rounded-xl bg-red-500/10 text-red-500 text-xs font-bold">Delete</button>'
      +'</div></div>';
  }).join('');
}
function completeCustomQuestV095(id){
  var list=getCustomQuestsV095(); var q=list.find(function(x){ return x.id===id; });
  if(!q || q.done){ alert('Already completed.'); return; }
  q.done=true; q.claimed=true; saveCustomQuestsV095(list); try{ sfSaveCustomQuestToCloudV096(q); }catch(e){}
  if(typeof userProfile!=='undefined'){ userProfile.coins=(userProfile.coins||0)+70; userProfile.xp=(userProfile.xp||0)+70; }
  renderCustomQuestsV095();
  if(typeof saveAccountData==='function'){ try{ saveAccountData(); }catch(e){} }
  if(typeof updateStats==='function'){ try{ updateStats(); }catch(e){} }
  if(typeof showToastV092==='function'){ try{ showToastV092('Custom quest done! +70 Coins & +70 EXP','success'); }catch(e){} }
  else alert('Done! +70 Coins & +70 EXP');
}
function snoozeCustomQuestV095(id){
  var list=getCustomQuestsV095(); var q=list.find(function(x){ return x.id===id; });
  if(!q || q.done) return;
  q.due=Date.now()+(q.snoozeMin||30)*60000; q.notified=false; q.clockStopped=false; saveCustomQuestsV095(list); renderCustomQuestsV095(); try{ sfSaveCustomQuestToCloudV096(q); }catch(e){}
  if(typeof showToastV092==='function'){ try{ showToastV092('Snoozed for '+(q.snoozeMin||30)+' minutes','warn'); }catch(e){} }
}
function deleteCustomQuestV095(id){
  if(!confirm('Delete this quest?')) return;
  saveCustomQuestsV095(getCustomQuestsV095().filter(function(x){ return x.id!==id; })); try{ sfDeleteCustomQuestFromCloudV096(id); }catch(e){}
  renderCustomQuestsV095();
}
function checkCustomQuestDueV095(){
  var list=getCustomQuestsV095(); var changed=false;
  list.forEach(function(q){
    if(!q.done && !q.notified && Date.now()>=q.due){
      q.notified=true; changed=true;
      var msg='Quest due: '+q.title;
      if(typeof showToastV092==='function'){ try{ showToastV092(msg,'warn'); }catch(e){} }
      try{ if('Notification' in window && Notification.permission==='granted'){ new Notification('StudyForge — Quest Due', { body: q.title }); } }catch(e){}
      // in-web notification (falls back to toast if no notification store)
      try{
        if(typeof notifications!=='undefined' && Array.isArray(notifications)){
          var dueStr = new Date(q.due).toLocaleString([], {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'});
          if (typeof addNotification === 'function') {
            addNotification({
              id: 'cq_'+q.id,
              category: 'Quest',
              emoji: '⏰',
              title: 'Quest Due: ' + (q.title || 'Custom Quest'),
              description: (q.desc || ('Due ' + dueStr)).slice(0, 120),
              date: dueStr,
              read: false,
              claimed: false,
              at: Date.now()
            });
          }
          if(typeof renderNotifications==='function') renderNotifications();
        }
      }catch(e){}
    }
  });
  if(changed) saveCustomQuestsV095(list);
}
setInterval(function(){ try{ checkCustomQuestDueV095(); }catch(e){} }, 30000);
/* ===== Push Notifications (FCM) V096 — works even when tab is closed =====
   YOU must paste your VAPID key below (Firebase Console > Cloud Messaging > Web Push certificates).
   Without it, getToken() fails and push falls back to in-tab notifications only. */
window._SF_VAPID_KEY = "BIVKH10Ym4qWUyWIfnHJCbr2bI159N3YTDOR33rIOPZyHAMJqR3kil5siCDMimSg5SGT-YPHcUZ2IhRTMLHQeMc";
async function sfGetIdTokenV096(){
  try{ var u=window._sfAuth && window._sfAuth.currentUser; if(!u) return null; return await u.getIdToken(); }catch(e){ return null; }
}
function sfRtdbUrlV096(path){
  return "https://studyforge-d79bc-default-rtdb.asia-southeast1.firebasedatabase.app/" + path + ".json";
}
async function sfSaveCustomQuestToCloudV096(q){
  try{
    var u=window._sfAuth && window._sfAuth.currentUser; if(!u) return;
    var tok=await sfGetIdTokenV096(); if(!tok) return;
    var safeId=String(q.id).replace(/[^a-zA-Z0-9_-]/g,'_');
    await fetch(sfRtdbUrlV096("users/"+u.uid+"/customQuests/"+safeId)+"?auth="+encodeURIComponent(tok), { method:'PUT', body: JSON.stringify(q) });
  }catch(e){}
}
async function sfDeleteCustomQuestFromCloudV096(id){
  try{
    var u=window._sfAuth && window._sfAuth.currentUser; if(!u) return;
    var tok=await sfGetIdTokenV096(); if(!tok) return;
    var safeId=String(id).replace(/[^a-zA-Z0-9_-]/g,'_');
    await fetch(sfRtdbUrlV096("users/"+u.uid+"/customQuests/"+safeId)+"?auth="+encodeURIComponent(tok), { method:'DELETE' });
  }catch(e){}
}
async function sfRegisterPushV096(){
  try{
    if(!('serviceWorker' in navigator) || !('Notification' in window)) return null;
    if(!window._SF_VAPID_KEY || window._SF_VAPID_KEY.indexOf('PASTE_')===0){
      console.warn('[StudyForge] Push: paste your VAPID key into _SF_VAPID_KEY to enable closed-tab push.');
      return null;
    }
    if(Notification.permission!=='granted') return null;
    var reg; try{ reg=await navigator.serviceWorker.register('../firebase-messaging-sw.js'); }catch(e){ reg=await navigator.serviceWorker.register('firebase-messaging-sw.js'); } // beta folder, else app root
    var mod=await import("https://www.gstatic.com/firebasejs/13.2.0/firebase-messaging.js");
    var app=window._sfFirebaseAppGetter ? window._sfFirebaseAppGetter() : null;
    if(!app){ console.warn('[StudyForge] Push: Firebase app not ready yet.'); return null; }
    var messaging=mod.getMessaging(app);
    var token=await mod.getToken(messaging, { vapidKey: window._SF_VAPID_KEY, serviceWorkerRegistration: reg });
    if(!token) return null;
    // Save token to Firebase so the Cloud Function knows where to send pushes
    try{
      var u=window._sfAuth && window._sfAuth.currentUser;
      if(u){
        var idTok=await sfGetIdTokenV096();
        var safeTok=token.replace(/[^a-zA-Z0-9]/g,'').slice(-32);
        await fetch(sfRtdbUrlV096("users/"+u.uid+"/pushTokens/"+safeTok)+"?auth="+encodeURIComponent(idTok), {
          method:'PUT', body: JSON.stringify({ token: token, platform: 'web', updatedAt: Date.now() })
        });
      }
    }catch(e){}
    // Foreground messages (tab open) — show via existing toast system
    try{ mod.onMessage(messaging, function(payload){
      var title=(payload && payload.notification && payload.notification.title) || 'StudyForge — Quest Due';
      var body=(payload && payload.notification && payload.notification.body) || '';
      if(typeof showToastV092==='function'){ try{ showToastV092(title+': '+body,'warn'); }catch(e){} }
    }); }catch(e){}
    return token;
  }catch(e){ console.warn('[StudyForge] Push register failed:', e); return null; }
}
// Hook into quest create/complete/snooze/delete — sync each change to Firebase for the Cloud Function
var _origCreateV096 = null;

setTimeout(function(){ try{ renderCustomQuestsV095(); checkCustomQuestDueV095(); }catch(e){} }, 800);
document.addEventListener('DOMContentLoaded', function(){ try{ renderCustomQuestsV095(); }catch(e){} setTimeout(function(){ try{ if('Notification' in window && Notification.permission==='granted') sfRegisterPushV096(); }catch(e){} }, 2000); });

setTimeout(updateQuestV079UI, 800);
