
// ===== V1.17 API KEY VAULT: keys are encrypted (AES-GCM) with a key derived from the account password (PBKDF2).
// Only ciphertext is saved to the cloud/backups. The password itself is never stored; the derived key lives in memory only.
(function(){
  var VK='studyforge_vault', enc=new TextEncoder(), dec=new TextDecoder(), ITER=600000;
  window._sfVaultV117=null;
  function b64(b){return btoa(String.fromCharCode.apply(null,new Uint8Array(b)));}
  function unb64(t){return Uint8Array.from(atob(t),function(c){return c.charCodeAt(0);});}
  function toast(m){try{if(typeof showToastV092==='function')showToastV092(m,'warn');else console.warn(m);}catch(e){}}
  async function derive(pass,salt,iter){
    var km=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:iter},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  function getBlob(){try{return JSON.parse(localStorage.getItem(VK)||'null');}catch(e){return null;}}
  window.sfGetVaultBlobV117=getBlob;
  function curKeys(){return {apiKey:(typeof apiKey!=='undefined'&&apiKey)||'',openAiKey:(typeof openAiKey!=='undefined'&&openAiKey)||'',groqKey:(typeof groqKey!=='undefined'&&groqKey)||'',claudeKey:(typeof claudeKey!=='undefined'&&claudeKey)||'',deepseekKey:(typeof deepseekKey!=='undefined'&&deepseekKey)||'',customAiKey:(typeof customAiKey!=='undefined'&&customAiKey)||''};}
  function hasAny(k){return !!(k.apiKey||k.openAiKey||k.groqKey||k.claudeKey||k.deepseekKey||k.customAiKey);}
  async function applyKeys(k,onlyEmpty){
    if(k.apiKey&&!(onlyEmpty&&apiKey))apiKey=k.apiKey;
    if(k.openAiKey&&!(onlyEmpty&&openAiKey))openAiKey=k.openAiKey;
    if(k.groqKey&&!(onlyEmpty&&groqKey))groqKey=k.groqKey;
    if(k.claudeKey&&!(onlyEmpty&&claudeKey))claudeKey=k.claudeKey;
    if(k.deepseekKey&&!(onlyEmpty&&deepseekKey))deepseekKey=k.deepseekKey;
    if(k.customAiKey&&!(onlyEmpty&&customAiKey))customAiKey=k.customAiKey;
    try{await sfPutSettingsV126();}catch(e){}
    [['settingsApiKey',apiKey],['settingsOpenAiKey',openAiKey],['settingsGroqKey',groqKey],['settingsClaudeKey',claudeKey],['settingsDeepseekKey',deepseekKey],['settingsCustomAiKey',customAiKey]].forEach(function(x){var el=document.getElementById(x[0]);if(el&&x[1])el.value=x[1];});
  }
  async function newVault(pw){var salt=crypto.getRandomValues(new Uint8Array(16));return {key:await derive(pw,salt,ITER),salt:salt,iter:ITER};}
  async function encryptWith(v,keys){
    var iv=crypto.getRandomValues(new Uint8Array(12));
    var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},v.key,enc.encode(JSON.stringify(keys)));
    localStorage.setItem(VK,JSON.stringify({v:1,iter:v.iter,salt:b64(v.salt),iv:b64(iv),ct:b64(ct),t:Date.now()}));
  }
  async function unlock(pw,blob){ // returns the decrypted keys, or null if the password is wrong
    try{
      var salt=unb64(blob.salt),key=await derive(pw,salt,blob.iter);
      var pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(blob.iv)},key,unb64(blob.ct));
      window._sfVaultV117={key:key,salt:salt,iter:blob.iter};
      return JSON.parse(dec.decode(pt));
    }catch(e){return null;}
  }
  async function askPassword(purpose,mayCreate){
    var rec=null;try{rec=await db.profiles.get(currentUser);}catch(e){}
    var hasPw=rec&&(rec.passwordHash||rec.password);
    var pw=await window.sfAskSecretV117(purpose+(hasPw?'\nEnter your account password:':'\nEnter your vault passphrase:'));
    if(!pw)return null;
    if(hasPw){if(!(await sfVerifyPasswordV117(pw,rec))){alert('Incorrect password.');return null;}}
    else if(mayCreate&&!getBlob()){ // Google-only account without a password: create a vault passphrase
      if(pw.length<8){alert('Use at least 8 characters.');return null;}
      var again=await window.sfAskSecretV117('Re-enter the passphrase to confirm:');
      if(again!==pw){alert('Passphrases did not match.');return null;}
    }
    return pw;
  }
  async function ensureVault(){
    if(window._sfVaultV117)return window._sfVaultV117;
    var pw=await askPassword('Enter your password to encrypt and sync your API keys.',true); if(!pw)return null;
    var blob=getBlob();
    if(blob){var k=await unlock(pw,blob); if(k){await applyKeys(k,true);} else if(hasAny(curKeys())&&confirm('The synced copy of your API keys cannot be opened with this password.\n\nPress OK to REPLACE it with the keys currently on this device. Any key stored only in the old copy will be lost.\nPress Cancel to keep the old copy.')){window._sfVaultV117=await newVault(pw);} else {alert('Could not unlock the synced keys with this password.');return null;}}
    else window._sfVaultV117=await newVault(pw);
    return window._sfVaultV117;
  }
  window.sfSyncVaultV117=async function(){
    var keys=curKeys();
    if(!hasAny(keys)){if(window._sfVaultV117){localStorage.removeItem(VK);window._sfVaultDeletedV=currentUser;}return;}
    var v=await ensureVault(); if(!v){toast('API keys stay on this device only (not synced to the cloud).');return;}
    await encryptWith(v,curKeys());
  };
  window.sfUnlockAndShowKeysV117=async function(){
    var pw=await askPassword('Unlock your API keys.',false); if(!pw)return;
    var blob=getBlob();
    if(blob){var k=await unlock(pw,blob); if(!k){alert('Could not decrypt the synced keys with this password.');return;} await applyKeys(k,true);}
    var ids=['settingsApiKey','settingsOpenAiKey','settingsGroqKey','settingsClaudeKey','settingsDeepseekKey','settingsCustomAiKey'];
    ids.forEach(function(id){var el=document.getElementById(id);if(el)el.type='text';});
    setTimeout(function(){ids.forEach(function(id){var el=document.getElementById(id);if(el)el.type='password';});},15000);
    toast('Keys shown for 15 seconds.');
  };
  window.sfUnlockVaultSilentV117=async function(pw){ // called right after a password login
    var blob=getBlob();
    if(blob){var k=await unlock(pw,blob); if(k)await applyKeys(k,true); return;}
    if(hasAny(curKeys())){window._sfVaultV117=await newVault(pw);await encryptWith(window._sfVaultV117,curKeys());try{if(typeof saveUserToServerV092==='function')await saveUserToServerV092();}catch(e){}}
  };
  window.sfRekeyVaultV117=async function(newPw){ // called when the password changes
    var keys=curKeys(); if(!hasAny(keys))return;
    window._sfVaultV117=await newVault(newPw); await encryptWith(window._sfVaultV117,keys);
  };
  window.sfAskSecretV117=function(msg){return new Promise(function(resolve){
    var o=document.createElement('div');o.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.8);display:flex;align-items:center;justify-content:center;padding:16px';
    var b=document.createElement('div');b.style.cssText='background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:16px;padding:20px;width:100%;max-width:360px;font:14px system-ui;white-space:pre-line';
    var t=document.createElement('div');t.textContent=msg;
    var i=document.createElement('input');i.type='password';i.autocomplete='off';i.style.cssText='width:100%;margin-top:12px;padding:10px;border-radius:10px;border:1px solid #475569;background:#1e293b;color:#fff;box-sizing:border-box';
    var r=document.createElement('div');r.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
    function done(v){o.remove();resolve(v);}
    var c=document.createElement('button');c.textContent='Cancel';c.style.cssText='padding:8px 14px;border-radius:10px;background:#334155;color:#e2e8f0';c.onclick=function(){done(null);};
    var k=document.createElement('button');k.textContent='OK';k.style.cssText='padding:8px 14px;border-radius:10px;background:#6366f1;color:#fff;font-weight:700';k.onclick=function(){done(i.value||null);};
    i.onkeydown=function(e){if(e.key==='Enter')done(i.value||null);if(e.key==='Escape')done(null);};
    r.appendChild(c);r.appendChild(k);b.appendChild(t);b.appendChild(i);b.appendChild(r);o.appendChild(b);document.body.appendChild(o);i.focus();
  });};
})();
