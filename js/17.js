
/* V1.21: automatically turn LaTeX like $V = \frac{1}{3} \times L_a \times t$ into real formulas, anywhere in the app. */
(function(){
  var timer=null, obs=null;
  var opts={
    delimiters:[
      {left:'$$',right:'$$',display:true},
      {left:'\\[',right:'\\]',display:true},
      {left:'\\(',right:'\\)',display:false},
      {left:'$',right:'$',display:false}
    ],
    throwOnError:false,
    ignoredClasses:['katex','no-math']
  };
  function watch(){ if(obs) obs.observe(document.body,{childList:true,subtree:true,characterData:true}); }
  function run(){
    if(typeof renderMathInElement!=='function') return;
    if(obs) obs.disconnect();           // don't react to our own changes
    try{ renderMathInElement(document.body,opts); }catch(e){ console.warn('math render failed',e); }
    watch();
  }
  function schedule(){ clearTimeout(timer); timer=setTimeout(run,60); }
  function start(){
    obs=new MutationObserver(schedule);
    watch();
    run();
  }
  if(document.readyState==='complete') start(); else window.addEventListener('load',start);
})();
