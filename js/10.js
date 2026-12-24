 // Gender / Birthday restore fix V0.92 — loadAccountData never filled the inputs, so they looked unsaved and wiped each other
(function(){
  function refreshProfileExtraUIV092(){
    try{
      var g = '';
      try{ g = (typeof userProfile !== 'undefined' && userProfile && userProfile.gender) || ''; }catch(e){}
      if(!g){ try{ g = localStorage.getItem('studyforge_gender') || ''; }catch(e){} }
      var b = '';
      try{ b = (typeof userProfile !== 'undefined' && userProfile && userProfile.birthday) || ''; }catch(e){}
      if(!b){ try{ b = localStorage.getItem('studyforge_birthday') || ''; }catch(e){} }
      var gEl = document.getElementById('profileGender');
      if(gEl && g) gEl.value = g;
      var bEl = document.getElementById('profileBirthday');
      if(bEl && b) bEl.value = b;
      return {gender: g, birthday: b};
    }catch(e){ return {}; }
  }
  window.refreshProfileExtraUIV092 = refreshProfileExtraUIV092;
  document.addEventListener('DOMContentLoaded', function(){ setTimeout(refreshProfileExtraUIV092, 400); });
  window.addEventListener('load', function(){ setTimeout(refreshProfileExtraUIV092, 900); setTimeout(refreshProfileExtraUIV092, 2600); });
  // Wrap loadAccountData + applyCloudData so gender/birthday UI is refilled after any restore (local or cloud)
  function tryWrap(){
    try{
      if(window.loadAccountData && !window._sfGenderLoadWrapped){
        window._sfGenderLoadWrapped = true;
        var o1 = window.loadAccountData;
        window.loadAccountData = async function(){ var r = await o1.apply(this, arguments); setTimeout(refreshProfileExtraUIV092, 100); return r; };
      }
      if(window.applyCloudDataV092 && !window._sfGenderApplyWrapped){
        window._sfGenderApplyWrapped = true;
        var o2 = window.applyCloudDataV092;
        window.applyCloudDataV092 = async function(){ var r = await o2.apply(this, arguments); setTimeout(refreshProfileExtraUIV092, 100); return r; };
      }
    }catch(e){}
    setTimeout(tryWrap, 800);
  }
  setTimeout(tryWrap, 600);
})();
