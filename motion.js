/* Calm motion standard (v1). Reveals content blocks as they scroll into view. No dependencies. */
(function(){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches||!('IntersectionObserver' in window))return;
 var SEL='main section,main article,main>div>div,[class*="card"],[data-slot=card],.rounded-xl,.rounded-2xl,.rounded-lg.border,section>div>div,table,h2,.grid>*,.cards>*,.grid-3>*,.grid-2>*,ul.list>li,.faq details';
 var seen=new WeakSet(),io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var t=e.target;t.classList.add('mo-go');t.classList.remove('mo-pre');io.unobserve(t);setTimeout(function(){t.classList.remove('mo-go');t.style.removeProperty('--mo-d')},900)}})},{rootMargin:'0px 0px -5% 0px',threshold:.05});
 function ok(el){
  if(seen.has(el))return false;
  if(el.closest('[role=dialog],dialog,[aria-modal=true],.mo-pre,nav,header,footer,[data-nomo]'))return false;
  var cs=getComputedStyle(el);if(cs.position==='fixed'||cs.position==='sticky'||cs.transform!=='none'||cs.opacity==='0')return false;
  var r=el.getBoundingClientRect();if(r.height<28||r.width<60)return false;
  if(r.top<innerHeight*0.92&&r.bottom>0&&!window.__moLate)return false; /* already on screen at load: leave alone, no flash */
  return true}
 function scan(root){
  var list=(root.querySelectorAll?root.querySelectorAll(SEL):[]);var n=0;
  Array.prototype.forEach.call(list,function(el){
   if(!ok(el))return;seen.add(el);
   var sibs=el.parentElement?el.parentElement.children:[];var i=Array.prototype.indexOf.call(sibs,el);
   el.style.setProperty('--mo-d',(Math.min(Math.max(i,0),5)*0.06)+'s');el.classList.add('mo-pre');io.observe(el);n++});
 }
 function start(){scan(document);window.__moLate=true;var t;new MutationObserver(function(){clearTimeout(t);t=setTimeout(function(){scan(document)},120)}).observe(document.body,{childList:true,subtree:true});
  var h=document.querySelector('header,nav');addEventListener('scroll',function(){var s=scrollY>8;document.querySelectorAll('header[class*=sticky],header.sticky,header[class*=fixed],nav[class*=sticky]').forEach(function(x){x.style.boxShadow=s?'0 4px 16px rgba(15,23,42,.08)':''})},{passive:true})}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(start,250)});else setTimeout(start,250);
})();
