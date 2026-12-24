 // CHECKSUM FALSE-POSITIVE FIX V0.92 — Firebase round-trip was breaking the checksum, so a clean login looked like tampering
(function(){
  function cleanForFirebaseV092(v){
    if(v === undefined || typeof v === 'function' || typeof v === 'symbol') return undefined;
    if(v === null) return null;
    if(typeof v === 'number'){ return Number.isFinite(v) ? v : null; }
    if(typeof v !== 'object') return v;
    if(v instanceof Date) return v.toISOString();
    if(Array.isArray(v)){ var out=[]; for(var i=0;i<v.length;i++){ var c=cleanForFirebaseV092(v[i]); out.push(c===undefined?null:c); } return out; }
    var o={}; Object.keys(v).forEach(function(k){ var c=cleanForFirebaseV092(v[k]); if(c!==undefined) o[k]=c; }); return o;
  }
  window.cleanForFirebaseV092 = cleanForFirebaseV092;
  function stableStringifyFixedV092(o){
    if(o===undefined) return 'null';
    if(o===null||typeof o!=='object'){ if(typeof o==='number'&&!Number.isFinite(o)) return 'null'; var j=JSON.stringify(o); return (j===undefined)?'null':j; }
    if(Array.isArray(o)) return '['+o.map(function(v){ return stableStringifyFixedV092(v===undefined?null:v); }).join(',')+']';
    var keys=Object.keys(o).filter(function(k){ return o[k]!==undefined&&typeof o[k]!=='function'&&typeof o[k]!=='symbol'; }).sort();
    return '{'+keys.map(function(k){ return JSON.stringify(k)+':'+stableStringifyFixedV092(o[k]); }).join(',')+'}';
  }
  function fnv1a(str){ var h=2166136261; for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); } return ('00000000'+(h>>>0).toString(16)).slice(-8); }
  async function computeChecksumFixedV092(d){
    try{ var cleaned=cleanForFirebaseV092(d); var s=stableStringifyFixedV092(cleaned);
      if(window.crypto&&window.crypto.subtle&&window.crypto.subtle.digest){ var e=new TextEncoder().encode(s); var b=await window.crypto.subtle.digest('SHA-256',e); return Array.from(new Uint8Array(b)).map(function(x){ return x.toString(16).padStart(2,'0'); }).join(''); }
      return 'fallback-'+fnv1a(s)+'-'+s.length;
    }catch(err){ try{ return 'fallback-'+fnv1a(stableStringifyFixedV092(d||{})); }catch(err2){ return 'fallback-00000000'; } }
  }
  stableStringifyV092=stableStringifyFixedV092; computeChecksumV092=computeChecksumFixedV092;
  window.stableStringifyV092=stableStringifyFixedV092; window.computeChecksumV092=computeChecksumFixedV092;
  async function verifyFixedV092(d){
    if(!d||typeof d!=='object') return false; if(!d.checksum) return true;
    if(typeof d.checksum==='string'&&(d.checksum.indexOf('error-')===0)) return true;
    var rest={}; Object.keys(d).forEach(function(k){ if(k!=='checksum'&&k!=='customQuests'&&k!=='pushTokens') rest[k]=d[k]; });
    var cleaned=cleanForFirebaseV092(rest); var expected=await computeChecksumFixedV092(cleaned); if(expected===d.checksum) return true;
    try{ var expectedRaw=await computeChecksumFixedV092(rest); if(expectedRaw===d.checksum) return true; }catch(err){}
    return false;
  }
  verifyExportDataV092=verifyFixedV092; window.verifyExportDataV092=verifyFixedV092;
  showTamperWarningV092=function(detail){ try{ console.warn('[StudyForge] checksum mismatch (not blocking):',detail); }catch(err){} try{ if(typeof showToastV092==='function') showToastV092('Cloud data checksum mismatch — restoring anyway and re-saving to fix it.','warn'); }catch(err){} };
  window.showTamperWarningV092=showTamperWarningV092;
  async function loadUserFixedV092(){
    try{ var db=window._sfDB; var auth=window._sfAuth; if(!db||!auth||!auth.currentUser) return null; var uid=auth.currentUser.uid;
      var mod=await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js'); var snap=await mod.get(mod.ref(db,'users/'+uid)); if(!snap.exists()) return null; var val=snap.val(); if(userProfile&&userProfile.cloudUid&&userProfile.cloudUid!==uid) return null;
      if((val.rev||0)!==sfRevV(uid)){ var has=(typeof materials!=='undefined'&&materials.length)||(typeof decks!=='undefined'&&decks.length); if(has && val.writer!==sfDeviceIdV131() && !(await sfSyncGateV(uid,mod,db))) return null; if(has && window._sfPausedV===uid) return null; localStorage.setItem(sfRevKeyV(uid),val.rev||0); }
      try{ var ok=await verifyFixedV092(val); if(!ok){ console.warn('[StudyForge] Cloud checksum mismatch — restoring anyway. Will re-save.'); window._sfChecksumMismatchV092=true; } else window._sfChecksumMismatchV092=false; }catch(err){ window._sfChecksumMismatchV092=true; }
      if(val.localStorageData){ try{ Object.keys(val.localStorageData).forEach(function(k){ if(k&&k.indexOf('studyforge_')===0&&!sfIsSecretKeyV117(k)) localStorage.setItem(k,val.localStorageData[k]); }); }catch(err){} }
      return val; }catch(err){ return null; }
  }
  loadUserFromServerV092=loadUserFixedV092; window.loadUserFromServerV092=loadUserFixedV092;
  async function saveUserFixedV092(){
    try{ var db=window._sfDB; var auth=window._sfAuth; if(window._sfNameBlockedV118||!db||!auth||!auth.currentUser) return false; var uid=auth.currentUser.uid;
      var mod=await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js'); if(!sfCloudOwnerOkV(uid)) return false; var localStorageData={}; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k&&k.indexOf('studyforge_')===0&&!sfIsSecretKeyV117(k)) localStorageData[k]=localStorage.getItem(k); } }catch(err){}
      var payload=cleanForFirebaseV092({ profile:sfPublicProfileV117(typeof userProfile!=='undefined'?userProfile:{}), materials:(typeof materials!=='undefined'?materials:[]), decks:(typeof decks!=='undefined'?decks:[]), localStorageData:localStorageData, gmail:(localStorage.getItem('studyforge_local_gmail')||'')||((typeof userProfile!=='undefined'&&userProfile&&userProfile.googleEmail)||''), settings:{username:(typeof currentUser!=='undefined'?currentUser:'')}, apiVault:(window.sfGetVaultBlobV117?window.sfGetVaultBlobV117():null), lastUpdated:Date.now() });
      var cloudRev=(await mod.get(mod.ref(db,'users/'+uid+'/rev'))).val()||0; if(!(await sfSyncGateV(uid,mod,db)) || !sfCloudOwnerOkV(uid)) return false; payload.rev=cloudRev+1; payload.writer=sfDeviceIdV131();
      if(!payload.apiVault && window._sfVaultDeletedV!==currentUser){ var vs=await mod.get(mod.ref(db,'users/'+uid+'/apiVault')); if(vs.exists()) payload.apiVault=vs.val(); if(!sfCloudOwnerOkV(uid)) return false; }
      payload.checksum=await computeChecksumFixedV092(payload); ['materials','decks','localStorageData','apiVault'].forEach(function(k){ if(payload[k]===undefined) payload[k]=null; }); await mod.update(mod.ref(db,'users/'+uid),payload); (window._sfCV=window._sfCV||{})[uid]=payload.apiVault||null; window._sfVaultDeletedV=null; await sfMarkV(uid,payload,payload.rev); window._sfChecksumMismatchV092=false; return true; }catch(err){ return false; }
  }
  saveUserToServerV092=saveUserFixedV092; window.saveUserToServerV092=saveUserFixedV092;
  async function syncBeforeCloseFixedV092(){
    try{ if(typeof saveAccountData==='function'){ var p=saveAccountData(); if(p&&p.catch) p.catch(function(){}); } }catch(err){}
    try{ var auth=window._sfAuth; if(auth&&auth.currentUser){ var uid=auth.currentUser.uid; if(!sfCloudOwnerOkV(uid)) return; var localStorageData={}; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k&&k.indexOf('studyforge_')===0&&!sfIsSecretKeyV117(k)) localStorageData[k]=localStorage.getItem(k); } }catch(err){}
      var payload=cleanForFirebaseV092({ profile:sfPublicProfileV117(typeof userProfile!=='undefined'?userProfile:{}), materials:(typeof materials!=='undefined'?materials:[]), decks:(typeof decks!=='undefined'?decks:[]), localStorageData:localStorageData, gmail:(localStorage.getItem('studyforge_local_gmail')||''), settings:{username:(typeof currentUser!=='undefined'?currentUser:'')}, apiVault:(window.sfGetVaultBlobV117?window.sfGetVaultBlobV117():null), lastUpdated:Date.now() });
      if(!payload.apiVault && window._sfVaultDeletedV!==currentUser){ if(!window._sfCV||window._sfCV[uid]===undefined) return; if(window._sfCV[uid]) payload.apiVault=window._sfCV[uid]; }
      if(window._sfPausedV===uid || !localStorage.getItem('sfsig_'+uid)) return; payload.rev=sfRevV(uid)+1; payload.writer=sfDeviceIdV131();
      payload.checksum=await computeChecksumFixedV092(payload); try{ sfKeepaliveSaveV117(uid, payload); }catch(err){} } }catch(err){}
  }
  syncBeforeCloseV092=syncBeforeCloseFixedV092; window.syncBeforeCloseV092=syncBeforeCloseFixedV092;
  try{ if(typeof applyCloudDataV092==='function'){ var origApply=applyCloudDataV092; var newApply=async function(val){ var r=await origApply(val); try{ if(window._sfChecksumMismatchV092){ window._sfChecksumMismatchV092=false; if(typeof saveUserFixedV092==='function'){ setTimeout(function(){ saveUserFixedV092(); },1500); } } }catch(err){} return r; }; applyCloudDataV092=newApply; window.applyCloudDataV092=newApply; } }catch(err){}
})();
