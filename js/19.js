
/* V1.21 country + passing grade. Pick a country in Edit Profile and the analytics chart shows a red line at its pass mark. */
const SF_COUNTRY_PASS_V121 = [
  ["Australia",50],["Brazil",60],["Canada",50],["China",60],["Egypt",50],["France",50],["Germany",50],["India",33],
  ["Indonesia",75],["Italy",60],["Japan",60],["Malaysia",40],["Mexico",60],["Netherlands",55],["Nigeria",40],["Pakistan",33],
  ["Philippines",75],["Saudi Arabia",50],["Singapore",50],["South Africa",50],["South Korea",60],["Spain",50],["Thailand",50],
  ["Turkey",50],["United Arab Emirates",50],["United Kingdom",40],["United States",60],["Vietnam",50]
];
const SF_COUNTRY_OTHER_V121 = "Other (set my own)";
function sfGetPassInfoV121(){
  let country = "", mark = null;
  try{
    country = (typeof userProfile!=='undefined' && userProfile && userProfile.country) || localStorage.getItem('studyforge_country') || "";
    let m = (typeof userProfile!=='undefined' && userProfile && userProfile.passMark);
    if(m===undefined || m===null || m==="") m = localStorage.getItem('studyforge_passmark');
    m = parseFloat(m);
    if(isFinite(m) && m>=1 && m<=100) mark = Math.round(m);
  }catch(e){}
  return { country: country, mark: country ? mark : null };
}
function sfFillCountryFieldV121(){
  const sel = document.getElementById('editProfileCountry'), inp = document.getElementById('editProfilePassMark');
  if(!sel || !inp) return;
  const info = sfGetPassInfoV121();
  sel.innerHTML = '<option value="">Not set (no red line)</option>' +
    SF_COUNTRY_PASS_V121.map(c => '<option value="'+c[0]+'">'+c[0]+'</option>').join('') +
    '<option value="'+SF_COUNTRY_OTHER_V121+'">'+SF_COUNTRY_OTHER_V121+'</option>';
  sel.value = info.country || "";
  if(sel.value !== (info.country || "")) sel.value = "";
  inp.value = info.mark || "";
}
function sfCountryChangedV121(){
  const sel = document.getElementById('editProfileCountry'), inp = document.getElementById('editProfilePassMark');
  if(!sel || !inp) return;
  const hit = SF_COUNTRY_PASS_V121.find(c => c[0] === sel.value);
  inp.value = hit ? hit[1] : "";
}
function sfSaveCountryFieldV121(){
  const sel = document.getElementById('editProfileCountry'), inp = document.getElementById('editProfilePassMark');
  if(!sel || !inp || typeof userProfile==='undefined' || !userProfile) return;
  const country = sel.value || "";
  let mark = parseFloat(inp.value);
  mark = (country && isFinite(mark) && mark>=1 && mark<=100) ? Math.round(mark) : null;
  userProfile.country = country;
  userProfile.passMark = mark;
  try{
    if(country) localStorage.setItem('studyforge_country', country); else localStorage.removeItem('studyforge_country');
    if(mark) localStorage.setItem('studyforge_passmark', String(mark)); else localStorage.removeItem('studyforge_passmark');
  }catch(e){}
  try{ renderSubjectBarChart(); }catch(e){}
}
function sfDrawPassLineV121(){
  const cont = document.getElementById('subjectBarChartContainer'); if(!cont) return;
  const old = document.getElementById('sfPassLineV121'); if(old) old.remove();
  const note = document.getElementById('subjectPassNote');
  const info = sfGetPassInfoV121();
  if(note) note.textContent = info.mark ? ('Red line = passing grade' + (info.country && info.country!==SF_COUNTRY_OTHER_V121 ? ' in ' + info.country : '') + ' (' + info.mark + '%).') : '';
  if(!info.mark) return;
  const track = cont.querySelector('.sf-bar-track'); if(!track) return;
  const cr = cont.getBoundingClientRect(), tr = track.getBoundingClientRect();
  if(!tr.height || !cr.height) return;               // hidden tab: the resize observer redraws it when shown
  cont.style.position = 'relative';
  const y = (tr.top - cr.top - cont.clientTop) + tr.height * (1 - info.mark / 100);
  const line = document.createElement('div');
  line.id = 'sfPassLineV121';
  line.style.cssText = 'position:absolute;left:0;right:0;top:' + y.toFixed(1) + 'px;height:0;border-top:2px dashed #ef4444;pointer-events:none;z-index:5;';
  const tag = document.createElement('span');
  tag.textContent = 'Pass ' + info.mark + '%';
  tag.style.cssText = 'position:absolute;right:4px;' + (y < 16 ? 'top:2px;' : 'top:-14px;') + 'font-size:10px;font-weight:700;color:#ef4444;line-height:12px;';
  line.appendChild(tag);
  cont.appendChild(line);
}
(function(){
  const cont = document.getElementById('subjectBarChartContainer');
  if(cont && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { try{ sfDrawPassLineV121(); }catch(e){} }).observe(cont);
  window.addEventListener('resize', () => { try{ sfDrawPassLineV121(); }catch(e){} });
})();
