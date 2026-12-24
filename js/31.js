
/* Result score count-up: 0% > 1% > ... > final score, fast at first and slowing near the end. */
// A few preloaded copies, so a new tick can start while the last one is still playing
const sfTickPool = Array.from({ length: 4 }, () => {
  const a = new Audio('assets/audio/score-tick-gamey.wav');
  a.preload = 'auto';
  a.volume = 0.5;
  return a;
});
let sfTickIndex = 0;
// Audio loaded ahead of time during the 1-second pause before the count
const sfPreparedAudio = new Map();
function sfReadyAudio(src) {
  const a = sfPreparedAudio.get(src) || new Audio(src);
  sfPreparedAudio.delete(src);
  return a;
}
function sfPrepareResultAudio(isWin) {
  const music = isWin ? userProfile.customWinAudio : userProfile.customLoseAudio;
  const sources = [music, isWin ? 'data:audio/mp3;base64,' + coinsSfxBase64 : null];
  sfPreparedAudio.clear();
  sources.filter(Boolean).forEach(src => {
    const a = new Audio(src);
    a.preload = 'auto';
    a.load();
    sfPreparedAudio.set(src, a);
  });
  sfTickPool.forEach(a => { if (a.readyState < 3) a.load(); });
}
function sfPlayTick() {
  const a = sfTickPool[sfTickIndex++ % sfTickPool.length];
  a.currentTime = 0;
  a.play().catch(() => {});
}
// Clears the pending countdown, animation and "You Win!" text of an earlier result
function sfResetResult(el) {
  clearTimeout(el._sfCountTimer);
  cancelAnimationFrame(el._sfCountFrame);
  const box = el.closest('#deckResultContainer, #quizResultContainer, #codeExamResultView, #examResultView');
  if (!box) return null;
  let verdict = box.querySelector('.sf-verdict');
  if (!verdict) {
    verdict = document.createElement('p');
    verdict.className = 'sf-verdict text-3xl font-black';
    box.prepend(verdict); // above the trophy
  }
  verdict.textContent = '\u00a0'; // keeps the space so nothing jumps later
  return verdict;
}
function sfCountUp(el, target, isWin, onStart, duration = 3000, delay = 1000) {
  if (!el) return;
  const verdict = sfResetResult(el);
  const from = 0;
  let start = null;
  const isHidden = () => el.getClientRects && el.getClientRects().length === 0;
  const finish = () => {
    el.textContent = target + '%';
    if (!verdict) return;
    verdict.textContent = isWin ? 'You Win!' : 'You Lose';
    verdict.style.color = isWin ? '#10b981' : '#ef4444';
  };
  function step(now) {
    if (isHidden()) return finish(); // left the screen: no more ticks
    if (start === null) start = now;
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3); // ease-out: a bigger power slows the ending more
    const next = Math.round(from + (target - from) * eased) + '%';
    if (next !== el.textContent) {
      el.textContent = next;
      sfPlayTick();
    }
    if (t < 1) el._sfCountFrame = requestAnimationFrame(step);
    else finish();
  }
  el.textContent = from + '%';
  try { sfPrepareResultAudio(isWin); } catch (e) { console.warn('audio preload failed', e); }
  el._sfCountTimer = setTimeout(() => {
    if (isHidden()) return finish(); // left during the pause: stay silent
    if (onStart) onStart();
    el._sfCountFrame = requestAnimationFrame(step);
  }, delay);
}
