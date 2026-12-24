
/* V1.21 study analytics: flashcards + exams log a score; notes + mind maps log an "engagement" score
   (time actually spent + scrolling/exploring). Opening and leaving quickly scores near 0. */
function _sfPickSubject(primary, text, title){
  // 1. AI / explicit subject wins — unless it is just "General" or a filename-like string.
  if(primary && primary!=="General"){
    if(typeof detectSubjectFromTitle==="function" && /kisi|\bph\b|\bbab\b|\bkelas\b|\.pdf|\.docx|\.pptx|\bchapter\b/i.test(primary)){
      const fromPrimary=detectSubjectFromTitle(primary);
      if(fromPrimary) return fromPrimary;
    }
    return primary;
  }
  // 2. Explicit title passed by the caller (deck title / file name) — specific to
  //    this activity, so it beats the generic content keywords.
  if(title){
    const list=Array.isArray(title)?title:[title];
    for(const ti of list){ const s=detectSubjectFromTitle(ti); if(s) return s; }
  }
  // 3. Content (questions / notes text) + heading inside the file.
  if(typeof detectSubjectFromTitleAndContent==="function"){
    const s=detectSubjectFromTitleAndContent(null, text||"");
    if(s) return s;
  } else if(typeof detectSubjectFromContentOnly==="function"){
    const s=detectSubjectFromContentOnly(text||""); if(s) return s;
  }
  // 4. Titles of the loaded materials, newest first — last resort before General.
  //    E.g. a file named "Pendidikan Agama Kristen.pdf" whose questions never
  //    repeat the subject word: content gives nothing, the file name still does.
  //    Kept after content so a specific content signal (e.g. a Civics quiz) is not
  //    overridden by an unrelated file that happens to be loaded alongside it.
  if(typeof _sfMaterialTitles==="function"){
    for(const ti of _sfMaterialTitles()){ const s=detectSubjectFromTitle(ti); if(s) return s; }
  }
  // 5. Last AI subject remembered for this session.
  if(window._sfCurrentSubject && window._sfCurrentSubject!=="General") return window._sfCurrentSubject;
  return "General";
}
/* V1.23: pure running numbers only.
   Each new score updates a saved number (totalScore + count per subject).
   The raw record is deleted immediately — only the number stays, and it changes when the next score arrives. */
/* V1.24: 4-week periods. subjectStats = current period only. At rollover the top 5 subjects' averages are saved as
   prevPeriod and the rest is deleted, so storage is fixed (max 5 subjects x 2 numbers). Lifetime totals live in
   userProfile.lifetime so profile win-rate / average never reset. */
var SF_PERIOD_MS = 28 * 86400000, SF_TOP_SUBJECTS = 5, SF_MIN_SAMPLES = 3;
window.SF_PERIOD_MS = SF_PERIOD_MS; window.SF_TOP_SUBJECTS = SF_TOP_SUBJECTS; window.SF_MIN_SAMPLES = SF_MIN_SAMPLES;
/* Refresh-proof analytics: a SYNCHRONOUS localStorage copy of the analytics fields, written every time they change.
   IndexedDB writes are async and can be killed by a refresh / tab close before they finish; this copy cannot. */
var SF_ANALYTICS_FIELDS = ['subjectStats','prevPeriod','prevPeriodAge','prevPeriodStart','prevPeriodEnd','lifetime','periodStart','statsUpdatedAt','statsDevice','statsResetAt'];
function sfMirrorKey() { try { return 'sf_analytics_mirror_' + currentUser; } catch (e) { return null; } }
function sfMirrorAnalytics() {
  try {
    if (!currentUser || typeof userProfile === 'undefined' || !userProfile) return;
    if (window._sfLoadedUser !== currentUser) return;   // profile not loaded yet: do not overwrite the backup with a blank copy
    const o = {};
    SF_ANALYTICS_FIELDS.forEach(k => { if (userProfile[k] !== undefined) o[k] = userProfile[k]; });
    try {
      const _c = (pr) => { let n = 0; try { Object.values((pr && pr.subjectStats) || {}).forEach(x => { n += (x && x.count) || 0; }); n = Math.max(n, (pr && pr.lifetime && pr.lifetime.count) || 0); } catch (e) {} return n; };
      const old = JSON.parse(localStorage.getItem(sfMirrorKey()) || 'null');
      if (old && _c(old) > 0 && _c(o) === 0 && !(o.statsResetAt && o.statsResetAt > (old.statsResetAt || 0))) return;   // keep the better backup
    } catch (e) {}
    localStorage.setItem(sfMirrorKey(), JSON.stringify(o));
  } catch (e) {}
}
function sfRestoreAnalyticsMirror() {
  try {
    if (!currentUser || typeof userProfile === 'undefined' || !userProfile) return false;
    const raw = localStorage.getItem(sfMirrorKey()); if (!raw) return false;
    const m = JSON.parse(raw);
    if (!m || (m.statsUpdatedAt || 0) <= (userProfile.statsUpdatedAt || 0)) return false;   // database copy is as new or newer
    SF_ANALYTICS_FIELDS.forEach(k => { if (m[k] !== undefined) userProfile[k] = m[k]; else delete userProfile[k]; });
    return true;
  } catch (e) { return false; }
}
window.sfMirrorAnalytics = sfMirrorAnalytics; window.sfRestoreAnalyticsMirror = sfRestoreAnalyticsMirror;
['pagehide', 'beforeunload'].forEach(ev => window.addEventListener(ev, sfMirrorAnalytics));
document.addEventListener('visibilitychange', () => { if (document.hidden) sfMirrorAnalytics(); });
function _sfEnsureLifetime() {
  if (typeof userProfile === "undefined" || !userProfile) return null;
  if (!userProfile.lifetime || typeof userProfile.lifetime !== "object") {
    // first run on V1.24: seed lifetime from the existing running numbers
    const lt = { totalScore: 0, count: 0, wins: 0 };
    const st = userProfile.subjectStats;
    if (st && typeof st === "object" && !Array.isArray(st)) Object.values(st).forEach(x => { lt.totalScore += (x.totalScore || 0); lt.count += (x.count || 0); lt.wins += (x.wins || 0); });
    userProfile.lifetime = lt;
  }
  return userProfile.lifetime;
}
/* V1.61: calendar-month periods. subjectStats = the current month, ALL subjects. On the first activity after a month
   ends (i.e. the last day's data is final) the top 5 subjects' averages are saved as prevPeriod for next month's
   per-subject comparison. Old 28-day periods from before V1.61 are folded into the current month once. */
function _sfMonthStart(t, add) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + (add || 0), 1).getTime(); }
function _sfMonthsBetween(a, b) { const x = new Date(a), y = new Date(b); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()); }
window._sfMonthStart = _sfMonthStart; window._sfMonthsBetween = _sfMonthsBetween;
function _sfRollPeriodIfNeeded() {
  if (typeof userProfile === "undefined" || !userProfile) return false;
  _sfEnsureLifetime();
  if (!userProfile.subjectStats || typeof userProfile.subjectStats !== "object" || Array.isArray(userProfile.subjectStats)) userProfile.subjectStats = {};
  const now = Date.now();
  const ps = userProfile.periodStart;
  if (!ps) { userProfile.periodStart = _sfMonthStart(now); return false; }   // existing data becomes the first month
  const legacy = ps !== _sfMonthStart(ps);                                    // saved by the old 28-day system
  if (legacy && (now - ps) < SF_PERIOD_MS) { userProfile.periodStart = _sfMonthStart(now); return false; }   // fold into this month
  if (!legacy && ps >= _sfMonthStart(now)) return false;                      // still the same month
  const periods = Math.max(1, _sfMonthsBetween(ps, now));                     // 1 = the month that just ended
  const cur = userProfile.subjectStats;
  const top = Object.keys(cur).filter(k => (cur[k].count || 0) > 0)
    .map(k => ({ k, count: cur[k].count, avg: Math.round(cur[k].totalScore / cur[k].count) }))
    .sort((a, b) => (b.avg - a.avg) || (b.count - a.count)).slice(0, SF_TOP_SUBJECTS);
  // V1.61 cycle: the finished month's top 5 become next month's comparison and the previous comparison (now 2 months
  // old) is deleted. If the finished month is itself older than last month (skipped months) or has no data, nothing
  // is kept: old data never lingers, so storage stays at max 5 subjects x 2 numbers.
  if (top.length && periods === 1) {
    const prev = {};
    top.forEach(t => { prev[t.k] = { avg: t.avg, count: t.count }; });
    userProfile.prevPeriod = prev;
    userProfile.prevPeriodAge = 1;
    userProfile.prevPeriodStart = ps;                                              // the dates the saved month covered,
    userProfile.prevPeriodEnd = legacy ? ps + SF_PERIOD_MS : _sfMonthStart(ps, 1);   // so it can be named by its month
  } else {
    userProfile.prevPeriod = {};
    userProfile.prevPeriodAge = 0; userProfile.prevPeriodStart = 0; userProfile.prevPeriodEnd = 0;
  }
  userProfile.subjectStats = {};
  userProfile.periodStart = _sfMonthStart(now);
  // Do not save here. The caller (usually _sfFoldScore) will add the new score
  // and then queue one save of the complete state, avoiding a race where the
  // cleared profile is persisted before the new result is recorded.
  return true;
}
window._sfRollPeriodIfNeeded = _sfRollPeriodIfNeeded;
/* V1.30: "last month" while the saved period is the one right before the current one; once it is older, name its month
   (the month holding most of its 28 days, e.g. "October"; the year is added when it is not the current year). */
function sfPrevLabelV130() {
  try {
    const up = userProfile || {}, s = up.prevPeriodStart, e = up.prevPeriodEnd;
    if (!s || !e) return ((up.prevPeriodAge || 1) > 1) ? 'your last active month' : 'last month';   // saved before V1.30: dates unknown
    const ago = up.periodStart ? _sfMonthsBetween(e, up.periodStart) + 1 : 1;
    if (ago <= 1) return 'last month';
    const mid = new Date((s + e) / 2);
    let name = mid.toLocaleString('en-US', { month: 'long' });
    if (mid.getFullYear() !== new Date().getFullYear()) name += ' ' + mid.getFullYear();
    return name;
  } catch (err) { return 'last month'; }
}
window.sfPrevLabelV130 = sfPrevLabelV130;
function _sfEnsureStats() {
  if (typeof userProfile === "undefined" || !userProfile) return null;
  _sfRollPeriodIfNeeded();
  return userProfile.subjectStats;
}
function _sfCleanSub(subject) {
  if (!subject) return "General";
  if (/kisi|\bph\b|\bbab\b|\bkelas\b|\.pdf|\.docx|\.pptx|\bchapter\b/i.test(subject)) {
    // A filename-like subject may still name the subject: "Kisi-Kisi PH PAK" -> Religion,
    // "Matematika Kelas 10" -> Mathematics. Only fall back to General when it names none.
    try { const s=(typeof detectSubjectFromTitle==="function")?detectSubjectFromTitle(subject):null; if(s) return s; } catch(e){}
    return "General";
  }
  return subject;
}
function _sfFoldScore(kind, subject, scorePercent) {
  const stats = _sfEnsureStats(); if (!stats) return;
  const sub = _sfCleanSub(subject || "General");
  const sc = Math.max(0, Math.min(100, Math.round(Number(scorePercent) || 0)));
  if (!stats[sub]) stats[sub] = { totalScore: 0, count: 0, kinds: {}, wins: 0 };
  stats[sub].totalScore += sc;
  stats[sub].count += 1;
  const k = kind || "quiz";
  if (!stats[sub].kinds) stats[sub].kinds = {};
  stats[sub].kinds[k] = (stats[sub].kinds[k] || 0) + 1;
  if (sc >= 70) stats[sub].wins = (stats[sub].wins || 0) + 1;
  const lt = _sfEnsureLifetime();
  if (lt) { lt.totalScore += sc; lt.count += 1; if (sc >= 70) lt.wins += 1; }
  userProfile.statsUpdatedAt = Date.now();
  try { userProfile.statsDevice = sfDeviceIdV131(); } catch (e) {}
  sfMirrorAnalytics();
  _sfQueueCloudSync();
}
/* V1.24: push the profile to the online account a few seconds after a score is recorded, so the cloud copy is never far behind */
var _sfCloudSyncTimer = null;
function _sfQueueCloudSync() {
  clearTimeout(_sfCloudSyncTimer);
  _sfCloudSyncTimer = setTimeout(async () => {
    try { await saveAccountData(); } catch (e) {}
    try { if (typeof saveUserToServerV092 === "function") await saveUserToServerV092(); } catch (e) {}
  }, 3000);
}
function _sfAdjustFold(kind, subject, oldScore, newScore) {
  // Live sessions (notes / mind map) update the same number instead of stacking a new one.
  const stats = _sfEnsureStats(); if (!stats) return;
  const sub = _sfCleanSub(subject || "General");
  const n = Math.max(0, Math.min(100, Math.round(Number(newScore) || 0)));
  if (!stats[sub]) stats[sub] = { totalScore: 0, count: 0, kinds: {}, wins: 0 };
  const lt = _sfEnsureLifetime();
  // Case: a period rolled over mid-session, so the old score is no longer in this period -> count it as a new entry (avoids count 0 / NaN%)
  if (oldScore != null && !(stats[sub].count > 0)) oldScore = null;
  if (oldScore == null) {
    stats[sub].totalScore += n;
    stats[sub].count += 1;
    const k = kind || "notes";
    if (!stats[sub].kinds) stats[sub].kinds = {};
    stats[sub].kinds[k] = (stats[sub].kinds[k] || 0) + 1;
    if (n >= 70) stats[sub].wins = (stats[sub].wins || 0) + 1;
    if (lt) { lt.totalScore += n; lt.count += 1; if (n >= 70) lt.wins += 1; }
  } else {
    const o = Math.max(0, Math.min(100, Math.round(Number(oldScore) || 0)));
    stats[sub].totalScore += (n - o);
    if (o < 70 && n >= 70) stats[sub].wins = (stats[sub].wins || 0) + 1;
    else if (o >= 70 && n < 70) stats[sub].wins = Math.max(0, (stats[sub].wins || 0) - 1);
    if (lt) { lt.totalScore += (n - o); if (o < 70 && n >= 70) lt.wins += 1; else if (o >= 70 && n < 70) lt.wins = Math.max(0, lt.wins - 1); }
  }
  // V1.31: stamp and sync like _sfFoldScore, so notes / mind-map scores reach the cloud too
  userProfile.statsUpdatedAt = Date.now();
  try { userProfile.statsDevice = sfDeviceIdV131(); } catch (e) {}
  sfMirrorAnalytics();
  _sfQueueCloudSync();
}
function _sfMigrateHistoryToStats() {
  if (typeof userProfile === "undefined" || !userProfile) return;
  _sfEnsureStats();
  const foldArr = (arr, defaultKind) => {
    (arr || []).forEach(r => {
      if (!r) return;
      let subject = r.subject;
      if (!subject) {
        const _t = r.topic || r.title || r.materialName || r.name || "";
        const _c = r.materialContent || r.sample || "";
        if (typeof detectSubjectFromTitleAndContent === "function") subject = detectSubjectFromTitleAndContent(_t, _c);
        else if (typeof detectSubjectFromContentOnly === "function") subject = detectSubjectFromContentOnly(_c || _t);
      }
      _sfFoldScore(r.kind || defaultKind, subject || "General", r.scorePercent);
    });
  };
  if (Array.isArray(userProfile.quizHistoryRecords) && userProfile.quizHistoryRecords.length) {
    foldArr(userProfile.quizHistoryRecords, "quiz");
    userProfile.quizHistoryRecords = [];
  }
  if (Array.isArray(userProfile.activityRecords) && userProfile.activityRecords.length) {
    foldArr(userProfile.activityRecords, "activity");
    userProfile.activityRecords = [];
  }
}
function _sfOverallAvgFromStats() {
  // V1.24: lifetime numbers (never reset by the 4-week rollover)
  const lt = (typeof _sfEnsureLifetime === "function") ? _sfEnsureLifetime() : null;
  if (lt) return lt.count ? lt.totalScore / lt.count : 0;
  return 0;
}
function pruneStudyHistoryV122() { try { _sfMigrateHistoryToStats(); } catch (e) {} }
window.pruneStudyHistoryV122 = pruneStudyHistoryV122;
window._sfFoldScore = _sfFoldScore;

function _sfLogActivity(kind, subject, scorePercent, extra){
  if (typeof userProfile === 'undefined' || !userProfile) return;
  const sc = Math.max(0, Math.min(100, Math.round(scorePercent) || 0));
  const sub = subject || "General";
  try { _sfFoldScore(kind || "activity", sub, sc); } catch (e) {}
  // raw record is not kept — only the updated number in subjectStats
  try { saveAccountData(); renderSubjectBarChart(); } catch (e) {}
}
function _sfCountMindMapNodes(data){
  try {
    let n = 1; const br = Array.isArray(data && data.branches) ? data.branches : [];
    br.forEach(b => { n++; (Array.isArray(b.children) ? b.children : []).forEach(c => { n++; n += (Array.isArray(c.children) ? c.children.length : 0); }); });
    return n;
  } catch (e) { return 15; }
}
/* 0-100. Time is 65%, exploring (scroll depth / taps) is 35%. Under 10s active = ~0, under 30s = capped at 30. */
function _sfEngScore(activeSec, expectedSec, explore){
  const timeR = Math.min(1, activeSec / Math.max(1, expectedSec));
  let sc = 100 * (0.65 * timeR + 0.35 * Math.min(1, Math.max(0, explore)));
  if (activeSec < 10) sc = Math.min(sc, 5);
  else if (activeSec < 30) sc = Math.min(sc, 30);
  return Math.round(sc);
}
(function(){
  const IDLE_MS = 45000, MIN_WALL_MS = 3000, COMMIT_MS = 30000, SAVE_MS = 180000;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const kinds = {
    notes: {
      tab: 'content-notemaker', out: 'noteMakerOutputWrapper',
      gen: () => window._sfNotesGen, subject: () => window._sfNotesSubject,
      text: () => { const o = document.getElementById('noteMakerOutput'); return o ? (o.innerText || '') : ''; },
      expected: t => clamp(Math.round(t.trim().split(/\s+/).filter(Boolean).length * 0.4), 45, 480),
      explore: (d, i) => 0.7 * d + 0.3 * Math.min(1, i / 10)
    },
    mindmap: {
      tab: 'content-mindmap', out: 'mindMapOutput',
      gen: () => window._sfMindMapGen, subject: () => window._sfMindMapSubject,
      text: () => (typeof mindMapGeneratedText !== 'undefined' ? mindMapGeneratedText : ''),
      expected: () => clamp(Math.round((window._sfMindMapSize || 15) * 6), 60, 300),
      explore: (d, i) => Math.min(1, i / 20)
    }
  };
  const sessions = { notes: null, mindmap: null };
  const shown = id => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
  const viewing = c => !!c.gen() && shown(c.tab) && shown(c.out);
  function notesDepth(){
    const o = document.getElementById('noteMakerOutput'); if (!o) return 0;
    if (o.scrollHeight - o.clientHeight <= 8) return 1;
    return Math.min(1, (o.scrollTop + o.clientHeight) / o.scrollHeight);
  }
  function commit(k, s, save){
    const c = kinds[k];
    if (!s.committed && Date.now() - s.startWall < MIN_WALL_MS) return;
    if (typeof userProfile === 'undefined' || !userProfile) return;
    const txt = c.text();
    if (!s.subject) s.subject = _sfPickSubject(c.subject(), txt);
    s.flushedMs = s.activeMs; s.flushedInter = s.interactions; s.committed = true;
    const activeSec = (s.activeMs || 0) / 1000;
    const expected = c.expected(txt);
    const newScore = _sfEngScore(activeSec, expected, c.explore(s.depth || 0, s.interactions || 0));
    try { _sfAdjustFold(k, s.subject, s.foldedScore, newScore); } catch (e) {}
    s.foldedScore = newScore;
    if (save) {
      try { saveAccountData(); renderSubjectBarChart(); } catch (e) {}
      s.lastSave = Date.now();
    }
  }
  function endSession(k, save){
    const s = sessions[k]; if (!s) return;
    try { commit(k, s, save); } catch (e) { console.warn('engagement save failed', e); }
    sessions[k] = null;
  }
  function endAll(){ Object.keys(kinds).forEach(k => endSession(k, true)); }

  let lastMove = 0;
  function touched(counted){
    const now = Date.now();
    Object.keys(sessions).forEach(k => {
      const s = sessions[k]; if (!s) return;
      s.lastAct = now;
      if (counted && now - s.lastCount > 300) { s.interactions++; s.lastCount = now; }
    });
  }
  ['scroll', 'wheel', 'touchmove'].forEach(t => document.addEventListener(t, () => touched(true), { capture: true, passive: true }));
  document.addEventListener('pointerdown', () => touched(true), true);
  document.addEventListener('keydown', () => touched(false), true);
  document.addEventListener('pointermove', () => { const n = Date.now(); if (n - lastMove > 500) { lastMove = n; touched(false); } }, { capture: true, passive: true });

  setInterval(function(){
    const now = Date.now();
    Object.keys(kinds).forEach(k => {
      const c = kinds[k]; let s = sessions[k];
      const v = viewing(c);
      if (s && (!v || s.gen !== c.gen())) { endSession(k, true); s = null; }   // left the screen, or a new one was generated
      if (!s && v) s = sessions[k] = { gen: c.gen(), startWall: now, lastAct: now, lastTick: now, lastCount: 0, activeMs: 0, interactions: 0, depth: 0, flushedMs: 0, flushedInter: 0, lastCommit: now, lastSave: now, committed: false };
      if (!s) return;
      const dt = Math.min(2000, now - s.lastTick); s.lastTick = now;
      if (k === 'notes') s.depth = Math.max(s.depth, notesDepth());
      if (!document.hidden && now - s.lastAct < IDLE_MS) s.activeMs += dt;
      if (now - s.lastCommit >= COMMIT_MS) { s.lastCommit = now; commit(k, s, now - s.lastSave >= SAVE_MS); }
    });
  }, 1000);

  document.addEventListener('visibilitychange', () => { if (document.hidden) Object.keys(sessions).forEach(k => { const s = sessions[k]; if (s) commit(k, s, true); }); });
  window.addEventListener('pagehide', () => Object.keys(sessions).forEach(k => { const s = sessions[k]; if (s) commit(k, s, true); }));
  window._sfEngTest = { kinds: kinds, sessions: sessions, endAll: endAll };
})();
