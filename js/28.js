
/* ===== Save-before-leaving popup: shows saving progress (%) when you leave or log out ===== */
(function(){
  var ov=null, barEl=null, pctEl=null, msgEl=null, shown=0, target=0, timer=null, running=null;

  function build(){
    if(ov) return;
    var st=document.createElement('style');
    st.textContent='#sfSaveOverlay{position:fixed;inset:0;z-index:10001;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,.6);backdrop-filter:blur(3px)}'+
      '#sfSaveOverlay .sfs-card{width:min(88vw,320px);padding:22px 20px;border-radius:20px;background:#fff;color:#0f172a;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.4)}'+
      '.dark #sfSaveOverlay .sfs-card{background:#1e293b;color:#f1f5f9}'+
      '#sfSaveOverlay .sfs-title{font-size:14px;font-weight:800;margin-bottom:4px}'+
      '#sfSaveOverlay .sfs-msg{font-size:11px;font-weight:600;opacity:.7;margin-bottom:14px;min-height:14px}'+
      '#sfSaveOverlay .sfs-track{height:10px;border-radius:9999px;background:rgba(100,116,139,.25);overflow:hidden}'+
      '#sfSaveOverlay .sfs-bar{height:100%;width:0;border-radius:9999px;background:var(--brand-custom,#10b981);transition:width .12s linear}'+
      '#sfSaveOverlay .sfs-pct{margin-top:10px;font-size:22px;font-weight:900;color:var(--brand-custom,#10b981)}';
    document.head.appendChild(st);
    ov=document.createElement('div'); ov.id='sfSaveOverlay';
    ov.innerHTML='<div class="sfs-card"><div class="sfs-title">Saving your progress…</div><div class="sfs-msg"></div><div class="sfs-track"><div class="sfs-bar"></div></div><div class="sfs-pct">0%</div></div>';
    document.body.appendChild(ov);
    barEl=ov.querySelector('.sfs-bar'); pctEl=ov.querySelector('.sfs-pct'); msgEl=ov.querySelector('.sfs-msg');
  }
  function render(){ var v=Math.round(shown); barEl.style.width=v+'%'; pctEl.textContent=v+'%'; }
  function show(){
    build(); shown=0; target=0; render(); ov.style.display='flex';
    ov.querySelector('.sfs-title').textContent='Saving your progress…';
    clearInterval(timer);
    timer=setInterval(function(){ if(shown<target){ shown=Math.min(target, shown+Math.max(1,(target-shown)*0.2)); render(); } },50);
  }
  function hide(){ clearInterval(timer); if(ov) ov.style.display='none'; }
  function setTarget(v,text){ target=Math.max(target,v); if(text) msgEl.textContent=text; }
  function withTimeout(p,ms){ return Promise.race([Promise.resolve(p).catch(function(){}), new Promise(function(r){ setTimeout(r,ms); })]); }

  function flush(){
    if(running) return running;
    running=(async function(){
      var _sfDirtyAtStart=window._sfDirtyAt||0;
      show(); setTarget(8,'Preparing…');
      var ready=(typeof currentUser!=='undefined' && currentUser && window._sfLoadedUser===currentUser);
      if(ready){
        try{ sfMirrorAnalytics(); }catch(e){}
        setTarget(25,'Saving your progress…');
        try{ await withTimeout(saveAccountData(),8000); }catch(e){}
        setTarget(65,'Saved on this device');
        if(window._sfAuth && window._sfAuth.currentUser && typeof saveUserToServerV092==='function'){
          setTarget(75,'Syncing to your account…');
          try{ await withTimeout(saveUserToServerV092(),6000); }catch(e){}
        }
      }
      if((window._sfDirtyAt||0)===_sfDirtyAtStart) window._sfDirty=false; window._sfLastSaveAt=Date.now();
      setTarget(100,'All saved ✓');
      ov.querySelector('.sfs-title').textContent='Saved';
      await new Promise(function(r){ setTimeout(r,650); });
    })();
    running.then(function(){ running=null; }, function(){ running=null; });
    return running;
  }

  /* Closing / refreshing the tab: the browser's own "Leave site?" box is what holds the page. If you stay, this popup shows the save finishing. */
  window.addEventListener('beforeunload', function(){
    try{
      if((window._sfDirty || window._sfAutoSaveInProgress) && typeof currentUser!=='undefined' && currentUser && window._sfLoadedUser===currentUser){
        flush().then(function(){ setTimeout(hide,900); });
      }
    }catch(e){}
  });

  /* Logging out: save first, with the progress popup, then log out. */
  window.sfLeaveWithSaveV2=async function(){
    try{ await flush(); }catch(e){}
    hide();
    try{ logout(); }catch(e){ console.warn(e); }
  };
})();
