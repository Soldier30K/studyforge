
/* ===== Activity hub button: 📔 draggable, snaps to left/right edge, "Activity" label under it, card menu incl. Refresh Data ===== */
(function(){
  var SIZE=56, LABEL_H=16, MARGIN=12, GAP=8, KEY='sf_hub_y', SIDE_KEY='sf_hub_side', side='right';
  var fab=null, label=null, menu=null, dragging=false, menuOpen=false, busy=false;

  function headerBottom(){
    var h=document.querySelector('#appContainer > header');
    var r=h?h.getBoundingClientRect():null;
    return (r && r.height>0) ? r.bottom : 56;
  }
  function minTop(){ return Math.max(0,headerBottom())+GAP; }
  function maxTop(){
    var bottom=MARGIN, nav=document.querySelector('nav.md\\:hidden');
    if(nav && nav.offsetParent!==null){ var nr=nav.getBoundingClientRect(); if(nr.height>0) bottom=window.innerHeight-nr.top+GAP; }
    return Math.max(minTop(), window.innerHeight-SIZE-LABEL_H-bottom);
  }
  function rightX(){ return document.documentElement.clientWidth-SIZE-MARGIN; }
  function targetX(){ return side==='left'?MARGIN:rightX(); }
  function clampY(y){ return Math.min(Math.max(y,minTop()),maxTop()); }
  function savedY(){ try{ var v=parseFloat(localStorage.getItem(KEY)); return isNaN(v)?null:v; }catch(e){ return null; } }
  function saveY(y){ try{ localStorage.setItem(KEY,String(Math.round(y))); }catch(e){} }
  function savedSide(){ try{ return localStorage.getItem(SIDE_KEY)==='left'?'left':'right'; }catch(e){ return 'right'; } }
  function saveSide(){ try{ localStorage.setItem(SIDE_KEY,side); }catch(e){} }

  function place(x,y,animate){
    var tr=animate?'left .22s ease, top .22s ease':'none';
    fab.style.transition=tr; label.style.transition=tr;
    fab.style.right='auto'; fab.style.bottom='auto';
    fab.style.left=x+'px'; fab.style.top=y+'px';
    label.style.left=(x+SIZE/2)+'px'; label.style.top=(y+SIZE+3)+'px';
  }
  function syncLabel(){ if(label&&fab) label.style.display=(fab.style.display==='none')?'none':'block'; }
  function snap(){
    var y=parseFloat(fab.style.top); if(isNaN(y)) y=minTop();
    var x=parseFloat(fab.style.left); if(isNaN(x)) x=rightX();
    side=(x+SIZE/2 < document.documentElement.clientWidth/2)?'left':'right';
    saveSide();
    if(y<minTop()+24) y=minTop();
    y=clampY(y);
    place(targetX(),y,true); saveY(y);
    if(menuOpen) setTimeout(positionMenu,240);
  }

  /* ---------- small quiet toast ---------- */
  function toast(msg){
    var t=document.getElementById('sfHubToast');
    if(!t){
      t=document.createElement('div'); t.id='sfHubToast';
      t.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:10000;background:#0f172a;color:#fff;padding:9px 16px;border-radius:12px;font-size:12px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.35);opacity:0;transition:opacity .25s;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent=msg; t.style.opacity='1';
    clearTimeout(t._h); t._h=setTimeout(function(){ t.style.opacity='0'; },2600);
  }

  /* ---------- Refresh Data: re-draws the dashboard and quietly looks for saved study data that is not being shown ---------- */
  var FIELDS=['subjectStats','prevPeriod','prevPeriodAge','prevPeriodStart','prevPeriodEnd','lifetime','periodStart','statsUpdatedAt','statsDevice','statsResetAt'];
  function cnt(pr){
    try{
      if(!pr) return 0; var n=0;
      Object.values(pr.subjectStats||{}).forEach(function(x){ n+=(x&&x.count)||0; });
      return Math.max(n,(pr.lifetime&&pr.lifetime.count)||0);
    }catch(e){ return 0; }
  }
  function shown(pr){
    try{
      if(!pr) return 0;
      var a=Object.values(pr.subjectStats||{}).filter(function(x){ return x&&x.count>0; }).length;
      return a+Object.keys(pr.prevPeriod||{}).length;
    }catch(e){ return 0; }
  }
  function pick(pr){ var o={}; if(!pr) return o; FIELDS.forEach(function(k){ if(pr[k]!==undefined) o[k]=pr[k]; }); return o; }

  async function findLostData(){
    if(typeof currentUser==='undefined'||!currentUser||typeof userProfile==='undefined'||!userProfile) return 0;
    var me=String(currentUser), meL=me.toLowerCase(), cands=[];
    // 1) the synchronous localStorage backup(s) for this account (including different capitalisation)
    try{
      for(var i=0;i<localStorage.length;i++){
        var k=localStorage.key(i);
        if(k && k.indexOf('sf_analytics_mirror_')===0 && k.slice(20).toLowerCase()===meL){
          try{ cands.push(JSON.parse(localStorage.getItem(k))); }catch(e){}
        }
      }
    }catch(e){}
    // 2) what is actually saved in the database for this account
    try{
      if(typeof db!=='undefined' && db.profiles){
        var rows=await db.profiles.toArray();
        rows.forEach(function(r){ if(r && r.username && String(r.username).toLowerCase()===meL) cands.push(pick(r)); });
      }
    }catch(e){}
    // 3) cloud copy — only when nothing on this device has any data (same rule the app itself uses: this device wins)
    var best=function(){ var b=null; cands.forEach(function(c){ if(c && (!b || cnt(c)>cnt(b))) b=c; }); return b; };
    var cur=userProfile, curShown=shown(cur), curN=cnt(cur);
    if(curN===0 && !cands.some(function(c){ return cnt(c)>0; })){
      try{
        var fdb=window._sfDB, auth=window._sfAuth;
        if(fdb && auth && auth.currentUser){
          var m=await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js');
          var snap=await m.get(m.ref(fdb,'users/'+auth.currentUser.uid));
          if(snap.exists()){
            var val=snap.val(), ok=true;
            try{ if(typeof verifyExportDataV092==='function') ok=await verifyExportDataV092(val); }catch(e){ ok=false; }
            if(ok && val.profile) cands.push(pick(val.profile));
          }
        }
      }catch(e){}
    }
    // never bring back analytics that were deliberately reset
    var resetAt=cur.statsResetAt||0;
    cands=cands.filter(function(c){ return c && cnt(c)>0 && (!resetAt || (c.statsUpdatedAt||0)>resetAt); });
    var b=best(); if(!b || !cands.length) return 0;
    var better = (curShown===0 && shown(b)>0) || cnt(b)>curN;
    if(!better) return 0;
    FIELDS.forEach(function(k){ if(b[k]!==undefined) cur[k]=b[k]; else delete cur[k]; });
    cur.statsUpdatedAt=Date.now();
    try{ cur.statsDevice=sfDeviceIdV131(); }catch(e){}
    try{ sfMirrorAnalytics(); }catch(e){}
    try{ await saveAccountData(); }catch(e){}
    try{ if(typeof _sfQueueCloudSync==='function') _sfQueueCloudSync(); }catch(e){}
    return cnt(b)-curN;
  }

  async function refreshData(){
    if(busy) return; busy=true;
    toast('Refreshing data…');
    var recovered=0;
    try{ recovered=await findLostData(); }catch(e){ console.warn('refresh',e); }
    try{ if(typeof renderSubjectBarChart==='function') renderSubjectBarChart(); }catch(e){}
    try{ if(typeof updateStats==='function') updateStats(); }catch(e){}
    busy=false;
    toast(recovered>0 ? 'Data refreshed ✓ — progress restored' : 'Data refreshed ✓');
  }

  window.sfRefreshDataV2 = refreshData;

  /* ---------- menu card ---------- */
  function buildMenu(){
    var st=document.createElement('style');
    st.textContent='#sfHubMenu{position:fixed;z-index:9998;display:none;flex-direction:column;gap:6px;width:200px;padding:10px;border-radius:16px;background:rgba(255,255,255,.72);color:#0f172a;border:1px solid rgba(255,255,255,.6);box-shadow:0 12px 30px rgba(0,0,0,.3);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4)}'+
      '#sfHubMenu.open{display:flex}'+
      '.dark #sfHubMenu{background:rgba(30,41,59,.72);color:#f1f5f9;border-color:rgba(148,163,184,.35)}'+
      '#sfHubMenu .sfh-title{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--brand-custom,#10b981);padding:2px 6px 4px}'+
      '#sfHubMenu .sfh-sep{height:1px;background:rgba(100,116,139,.3);margin:2px 0}'+
      '#sfHubMenu button{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(100,116,139,.25);background:rgba(255,255,255,.45);color:inherit;font-size:13px;font-weight:700;cursor:pointer;text-align:left}'+
      '#sfHubMenu button:hover{background:color-mix(in srgb, var(--brand-custom,#10b981) 22%, #fff);border-color:var(--brand-custom,#10b981)}'+
      '.dark #sfHubMenu button{background:rgba(15,23,42,.35)}'+
      '.dark #sfHubMenu button:hover{background:color-mix(in srgb, var(--brand-custom,#10b981) 30%, #1e293b)}';
    document.head.appendChild(st);
    menu=document.createElement('div'); menu.id='sfHubMenu';
    var t=document.createElement('div'); t.className='sfh-title'; t.textContent='Activity'; menu.appendChild(t);
    [['quests','🎯','Quest & Mission'],['wordgame','🧩','Word Puzzle'],['code','💻','Code Practice'],['chat','💬','AI Chat'],['leaderboard','🏆','Leaderboard']].forEach(function(it){
      if(it[0]==='sep'){ var s=document.createElement('div'); s.className='sfh-sep'; menu.appendChild(s); return; }
      var b=document.createElement('button'); b.type='button'; b.setAttribute('data-act',it[0]);
      b.innerHTML='<span>'+it[1]+'</span><span>'+it[2]+'</span>';
      b.addEventListener('click',function(e){ e.stopPropagation(); closeMenu(); runAct(it[0]); });
      menu.appendChild(b);
    });
    document.body.appendChild(menu);
  }
  function positionMenu(){
    if(!menu||!fab) return;
    var fx=parseFloat(fab.style.left); if(isNaN(fx)) fx=targetX();
    var fy=parseFloat(fab.style.top); if(isNaN(fy)) fy=minTop();
    var w=menu.offsetWidth||200;
    var h=menu.offsetHeight||260;
    // Beside the button: to its left when docked on the right, to its right when docked on the left
    var left;
    if(side==='left'){ left=fx+SIZE+GAP; if(left+w>document.documentElement.clientWidth-MARGIN) left=Math.max(MARGIN,document.documentElement.clientWidth-w-MARGIN); }
    else { left=fx-GAP-w; if(left<MARGIN) left=Math.min(fx+SIZE+GAP,Math.max(MARGIN,document.documentElement.clientWidth-w-MARGIN)); }
    // Vertically centered on the button, clamped so it never runs off-screen
    var top=fy+SIZE/2-h/2;
    top=Math.min(Math.max(top,MARGIN),Math.max(MARGIN,window.innerHeight-h-MARGIN));
    menu.style.left=left+'px'; menu.style.right='auto';
    menu.style.top=top+'px'; menu.style.bottom='auto';
  }
  function openMenu(){ if(popupOpen()) return; menuOpen=true; menu.classList.add('open'); positionMenu(); }
  function closeMenu(){ menuOpen=false; if(menu) menu.classList.remove('open'); }

  function runAct(act){
    if(act==='chat'){ try{ openGeminiChatV092(); }catch(e){ console.warn(e); } return; }
    if(act==='refresh'){ refreshData(); return; }
    try{ if(typeof switchTab==='function') switchTab(act); if(act==='leaderboard') renderLeaderboardV092(); }catch(e){ console.warn(e); }
  }

  /* ---------- lock the button while a popup covers the whole screen ---------- */
  function popupOpen(){
    var vw=document.documentElement.clientWidth, vh=window.innerHeight;
    var stack=document.elementsFromPoint(vw/2, vh/2);
    for(var i=0;i<stack.length;i++){
      var el=stack[i];
      if(el===fab || el===label || (menu && menu.contains(el))) continue;
      // only the topmost other element matters: is it (or is it inside) a full-screen fixed layer?
      while(el && el!==document.body && el!==document.documentElement){
        var r=el.getBoundingClientRect();
        if(getComputedStyle(el).position==='fixed' && r.width>=vw*0.95 && r.height>=vh*0.9) return true;
        el=el.parentElement;
      }
      return false;
    }
    return false;
  }
  function syncLock(){
    var locked=popupOpen();
    [fab,label].forEach(function(el){
      el.style.filter=locked?'brightness(.35)':'';
      if(el===fab) el.style.pointerEvents=locked?'none':'';
    });
    fab.tabIndex=locked?-1:0;
    if(locked) closeMenu();
  }

  function initHub(){
    fab=document.getElementById('geminiChatFabV092');
    if(!fab) return false;
    if(fab.dataset.hubReady) return true;
    fab.dataset.hubReady='1';
    fab.textContent='📔'; fab.title='Activity'; fab.style.fontSize='26px';
    fab.onclick=null;
    label=document.createElement('div'); label.id='sfHubLabel'; label.textContent='Activity';
    label.style.cssText='position:fixed;z-index:9997;transform:translateX(-50%);padding:1px 8px;border-radius:8px;background:var(--sf-theme-bg, var(--brand-custom, #10b981));color:#fff;font-size:10px;font-weight:800;line-height:14px;letter-spacing:.02em;white-space:nowrap;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.25);display:none';
    document.body.appendChild(label);
    buildMenu();
    side=savedSide(); var y0=savedY(); place(targetX(), clampY(y0===null?minTop():y0), false);
    syncLabel();
    setInterval(syncLock,200);
    try{ new MutationObserver(syncLabel).observe(fab,{attributes:true,attributeFilter:['style']}); }catch(e){}

    var sx=0, sy=0, ox=0, oy=0, moved=false, pid=null;
    fab.addEventListener('pointerdown',function(e){
      if(e.button!==undefined && e.button!==0) return;
      pid=e.pointerId; try{ fab.setPointerCapture(pid); }catch(_){}
      var r=fab.getBoundingClientRect();
      sx=e.clientX; sy=e.clientY; ox=r.left; oy=r.top; moved=false; dragging=true;
      fab.style.cursor='grabbing'; fab.style.transition='none'; label.style.transition='none';
    });
    fab.addEventListener('pointermove',function(e){
      if(!dragging||e.pointerId!==pid) return;
      var dx=e.clientX-sx, dy=e.clientY-sy;
      if(!moved && Math.hypot(dx,dy)<6) return;
      if(!moved){ moved=true; closeMenu(); }
      var x=Math.min(Math.max(ox+dx,0),document.documentElement.clientWidth-SIZE);
      place(x,clampY(oy+dy),false);
    });
    function end(e){
      if(!dragging||(e&&e.pointerId!==pid)) return;
      dragging=false; fab.style.cursor='grab';
      try{ fab.releasePointerCapture(pid); }catch(_){}
      if(moved) snap();
      else { if(menuOpen) closeMenu(); else openMenu(); }
    }
    fab.addEventListener('pointerup',end);
    fab.addEventListener('pointercancel',end);
    fab.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); menuOpen?closeMenu():openMenu(); } });

    document.addEventListener('pointerdown',function(e){
      if(!menuOpen) return;
      if(menu.contains(e.target)||fab.contains(e.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape') closeMenu(); });
    window.addEventListener('resize',function(){ if(!dragging) snap(); });
    setInterval(function(){
      if(dragging) return;
      syncLabel();
      if(fab.style.display==='none'){ closeMenu(); return; }
      var y=parseFloat(fab.style.top), x=parseFloat(fab.style.left);
      var ny=clampY(isNaN(y)?minTop():y);
      if(Math.abs(ny-y)>1||Math.abs(x-targetX())>1){ place(targetX(),ny,false); if(menuOpen) positionMenu(); }
    },1000);
    return true;
  }
  var tries=0, tmr=setInterval(function(){ if(initHub()||++tries>40) clearInterval(tmr); },250);
})();
