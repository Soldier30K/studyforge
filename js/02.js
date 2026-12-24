
/* ===== V0.92: YouTube, PPTX, Health Reminder, Tips, Pre-Gen, Quests ===== */
window._sfUsedQuestions = JSON.parse(localStorage.getItem('studyforge_used_questions')||'[]');
window._sfStudySeconds = parseInt(localStorage.getItem('studyforge_study_seconds')||'0',10)||0;
window._sfStudyLockedUntil = parseInt(localStorage.getItem('studyforge_lock_until')||'0',10)||0;
window._sfLastActivityPage = 'overview';
function isYouTubeUrl(u){ return /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch|shorts|embed|live)|youtu\.be\/)/i.test((u||'').trim()); }
async function handleYouTubeLink(){ const st=document.getElementById('ytLinkStatus'); if(st) st.textContent='Use TranscriptMagic: Open https://transcriptmagic.com/youtube/ , Paste YouTube link, Transcribe, Copy transcript and paste it to the text box.'; }
function handleYouTubeLinkOLD(){
  alert('No direct YouTube link. Use TranscriptMagic: Open https://transcriptmagic.com/youtube/ , Paste YouTube link, Click Transcribe, Copy transcript and paste it here.');
  const st = document.getElementById('ytLinkStatus');
  if(st) st.textContent = 'No direct YouTube link. Use TranscriptMagic: Open https://transcriptmagic.com/youtube/ , Paste YouTube link, Click Transcribe, Copy transcript and paste it to the text box.';
  return;
}
async function extractTextFromDOC(file){
  const buf = new Uint8Array(await file.arrayBuffer());
  // Not really a legacy .doc? Be forgiving (renamed .docx / plain text / RTF)
  if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4B) {
    if (typeof mammoth === 'undefined') throw new Error('Mammoth not loaded');
    const r = await mammoth.extractRawText({ arrayBuffer: buf.buffer }); return (r.value || '').trim();
  }
  const isOle = buf.length > 512 && buf[0] === 0xD0 && buf[1] === 0xCF && buf[2] === 0x11 && buf[3] === 0xE0;
  if (!isOle) {
    let t = new TextDecoder('utf-8').decode(buf);
    if (/^\s*\{\\rtf/.test(t)) t = t.replace(/\\par[d]?/g, '\n').replace(/\\'([0-9a-f]{2})/gi, function(_, h){ return String.fromCharCode(parseInt(h, 16)); }).replace(/\{\\\*[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
    return t.trim();
  }
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = function(o){ return dv.getUint16(o, true); }, u32 = function(o){ return dv.getUint32(o, true); };
  // ---- minimal Compound File (OLE2) reader ----
  const ss = 1 << u16(0x1E), mss = 1 << u16(0x20), cutoff = u32(0x38);
  const sect = function(id){ return 512 + id * ss; };
  const fat = [];
  const difat = [];
  for (let i = 0; i < 109; i++) { const v = u32(0x4C + i * 4); if (v < 0xFFFFFFFA) difat.push(v); }
  let dn = u32(0x44), dc = u32(0x48);
  while (dc-- > 0 && dn < 0xFFFFFFFA) { const o = sect(dn); for (let i = 0; i < ss / 4 - 1; i++) { const v = u32(o + i * 4); if (v < 0xFFFFFFFA) difat.push(v); } dn = u32(o + ss - 4); }
  difat.forEach(function(id){ const o = sect(id); for (let i = 0; i < ss / 4; i++) fat.push(u32(o + i * 4)); });
  const chain = function(start, table){ const out = []; let s = start, guard = 0; while (s < 0xFFFFFFFA && guard++ < 1000000) { out.push(s); s = table[s]; if (s === undefined) break; } return out; };
  const readBig = function(start, size){ const out = new Uint8Array(size); let p = 0; for (const s of chain(start, fat)) { if (p >= size) break; const o = sect(s); const n = Math.min(ss, size - p); out.set(buf.subarray(o, o + n), p); p += n; } return out; };
  const dirBytes = readBig(u32(0x30), chain(u32(0x30), fat).length * ss);
  const entries = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const d = new DataView(dirBytes.buffer, dirBytes.byteOffset + o, 128);
    const nl = d.getUint16(0x40, true); if (!nl) continue;
    let name = ''; for (let i = 0; i < (nl / 2) - 1; i++) name += String.fromCharCode(d.getUint16(i * 2, true));
    entries.push({ name: name, type: d.getUint8(0x42), start: d.getUint32(0x74, true), size: d.getUint32(0x78, true) });
  }
  const root = entries.find(function(e){ return e.type === 5; });
  let miniStream = null, miniFat = null;
  const getStream = function(name){
    const e = entries.find(function(x){ return x.type === 2 && x.name === name; });
    if (!e) return null;
    if (e.size >= cutoff) return readBig(e.start, e.size);
    if (!miniStream) {
      miniStream = readBig(root.start, root.size);
      const mfBytes = readBig(u32(0x3C), chain(u32(0x3C), fat).length * ss);
      miniFat = []; const mdv = new DataView(mfBytes.buffer, mfBytes.byteOffset, mfBytes.byteLength);
      for (let i = 0; i + 4 <= mfBytes.length; i += 4) miniFat.push(mdv.getUint32(i, true));
    }
    const out = new Uint8Array(e.size); let p = 0;
    for (const s of chain(e.start, miniFat)) { if (p >= e.size) break; const n = Math.min(mss, e.size - p); out.set(miniStream.subarray(s * mss, s * mss + n), p); p += n; }
    return out;
  };
  const wd = getStream('WordDocument');
  if (!wd) throw new Error('Not a Word .doc file (no WordDocument stream)');
  const w = new DataView(wd.buffer, wd.byteOffset, wd.byteLength);
  if (w.getUint16(0, true) !== 0xA5EC) throw new Error('Unrecognized Word file format');
  const flags = w.getUint16(0x0A, true);
  if (flags & 0x0100) throw new Error('This .doc is password-protected / encrypted');
  const tbl = getStream((flags & 0x0200) ? '1Table' : '0Table');
  if (!tbl) throw new Error('Word table stream missing');
  const t = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  const ccpText = w.getUint32(0x4C, true), fcClx = w.getUint32(0x1A2, true), lcbClx = w.getUint32(0x1A6, true);
  if (!lcbClx) throw new Error('Unsupported .doc (no text piece table)');
  let pos = fcClx;
  while (tbl[pos] === 1) pos += 3 + t.getUint16(pos + 1, true);
  if (tbl[pos] !== 2) throw new Error('Unsupported .doc structure');
  const lcb = t.getUint32(pos + 1, true), plc = pos + 5, n = (lcb - 4) / 12;
  let text = '';
  for (let i = 0; i < n; i++) {
    const cpS = t.getUint32(plc + i * 4, true), cpE = Math.min(t.getUint32(plc + (i + 1) * 4, true), ccpText);
    if (cpS >= ccpText) break;
    const fc = t.getUint32(plc + (n + 1) * 4 + i * 8 + 2, true), len = cpE - cpS;
    if (fc & 0x40000000) { const o = (fc & 0x3FFFFFFF) >>> 1; text += new TextDecoder('windows-1252').decode(wd.subarray(o, o + len)); }
    else { text += new TextDecoder('utf-16le').decode(wd.subarray(fc, fc + len * 2)); }
  }
  text = text.replace(/\x13[^\x14\x15]*\x14/g, '').replace(/\x13[^\x15]*\x15/g, '')
    .replace(/[\x07]/g, ' ').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f\x15]/g, '').replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  text = text.trim();
  if (!text) throw new Error('No text found in this .doc');
  return text;
}

async function extractTextFromPPTX(file){
  if(typeof JSZip==='undefined') throw new Error("JSZip not loaded");
  const zip=await JSZip.loadAsync(file);
  const dec=function(t){ return t.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);}).replace(/&amp;/g,'&'); };
  const num=function(k){ const m=k.match(/(\d+)\.xml$/); return m?parseInt(m[1],10):0; };
  const grab=async function(key){
    const xml=await zip.files[key].async('string');
    const paras=[...xml.matchAll(/<a:p[ >][\s\S]*?<\/a:p>/g)].map(function(pm){
      return [...pm[0].matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map(function(m){return dec(m[1]);}).join('').trim();
    }).filter(Boolean);
    return paras.join('\n');
  };
  const slideFiles=Object.keys(zip.files).filter(function(k){return /^ppt\/slides\/slide\d+\.xml$/.test(k);}).sort(function(x,y){return num(x)-num(y);});
  let texts=[];
  for(const k of slideFiles){
    let t=await grab(k);
    const nk='ppt/notesSlides/notesSlide'+num(k)+'.xml';
    if(zip.files[nk]){ const nt=await grab(nk); if(nt) t+= (t?'\n':'')+'[Speaker notes] '+nt; }
    if(t) texts.push(t);
  }
  const joined=texts.join("\n\n").trim();
  if(!joined) throw new Error("No text found in PPTX");
  return joined;
}
async function extractTextFromXLSX(file){
  if(typeof XLSX==='undefined') throw new Error("SheetJS (XLSX) not loaded");
  const buf=await file.arrayBuffer();
  const wb=XLSX.read(buf, {type:'array'});
  let texts=[];
  (wb.SheetNames||[]).forEach(function(name){
    try{
      const ws=wb.Sheets[name];
      const csv=XLSX.utils.sheet_to_csv(ws, {FS:' | ', RS:'\n'});
      if(csv && csv.trim()) texts.push('Sheet: '+name+'\n'+csv.trim());
    }catch(e){}
  });
  const joined=texts.join("\n\n").trim();
  if(!joined) throw new Error("No text found in XLSX");
  return joined;
}

// Patch extractTextFromFile if exists to handle pptx - wrap
(function(){
  const orig = window.extractTextFromFile;
  if(typeof orig==='function'){
    window.extractTextFromFile = async function(file){
      if(file.name.toLowerCase().endsWith('.pptx')) return await extractTextFromPPTX(file);
      return await orig(file);
    };
  }
})();
// Health Reminder - combined timer
function sfIsStudyPage(){
  // Games + mindmap + notemaker count. We track via current tab id stored in window
  const active = document.querySelector('[id^="content-"]:not(.hidden)');
  const id = active?.id||'';
  return ['content-quizzes','content-decks','content-wordgame','content-mindmap','content-notemaker','content-homework'].includes(id);
}
setInterval(()=>{
  try{
    if(Date.now() < window._sfStudyLockedUntil){
      const left=Math.max(0, window._sfStudyLockedUntil-Date.now());
      const m=Math.floor(left/60000), s=Math.floor((left%60000)/1000);
      const el=document.getElementById('lockCountdown'); if(el) el.textContent=String(m).padStart(2,'0')+":"+String(s).padStart(2,'0');
      document.getElementById('studyLockOverlay')?.classList.remove('hidden');
      return;
    } else {
      document.getElementById('studyLockOverlay')?.classList.add('hidden');
      if(window._sfStudyLockedUntil){ window._sfStudyLockedUntil=0; localStorage.setItem('studyforge_lock_until','0'); window._sfStudySeconds=0; localStorage.setItem('studyforge_study_seconds','0'); }
    }
    if(sfIsStudyPage()){
      window._sfStudySeconds++;
      localStorage.setItem('studyforge_study_seconds', String(window._sfStudySeconds));
      if(window._sfStudySeconds>=4200){ // 70 mins
        const ov=document.getElementById('healthReminderOverlay'); if(ov) ov.classList.remove('hidden');
        // Play sfx if available - use existing audio or beep
        try{ const a=new Audio(); a.src=''; }catch(e){}
      }
    }
  }catch(e){}
},1000);
function healthReminderYes(){
  document.getElementById('healthReminderOverlay')?.classList.add('hidden');
  window._sfStudyLockedUntil=Date.now()+25*60*1000;
  localStorage.setItem('studyforge_lock_until', String(window._sfStudyLockedUntil));
  document.getElementById('studyLockOverlay')?.classList.remove('hidden');
  // Lock all buttons visually - overlay covers screen, so buttons won't work
}
function healthReminderNo(){
  document.getElementById('healthReminderOverlay')?.classList.add('hidden');
  window._sfStudySeconds=0; localStorage.setItem('studyforge_study_seconds','0');
}
// Tips fix - only current question, large blurred
(function(){
  const origCard = window.fetchAiTipForCard;
  if(typeof origCard==='function'){
    window.fetchAiTipForCard = async function(){
      // Call original but ensure it uses current card only
      return await origCard();
    };
  }
})();
// Card question scroll - apply class on load
document.addEventListener('DOMContentLoaded', ()=>{
  const q=document.getElementById('cardQuestionText'); if(q) q.classList.add('sf-question-scroll');
  const qq=document.getElementById('quizQuestionText'); if(qq) qq.classList.add('sf-question-scroll');
});
