(function(){
  var slides=[].slice.call(document.querySelectorAll('.slide')),i=0;
  function go(n){i=Math.max(0,Math.min(slides.length-1,n));
    slides.forEach(function(s,k){s.classList.toggle('on',k===i)});
    document.getElementById('count').textContent=(i+1)+' / '+slides.length;
    document.getElementById('bar').style.width=((i+1)/slides.length*100)+'%';
    try{if(history.replaceState)history.replaceState(null,'','#'+(i+1));}catch(e){}}
  document.getElementById('next').addEventListener('click',function(){go(i+1)});
  document.getElementById('prev').addEventListener('click',function(){go(i-1)});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){e.preventDefault();if(window.parent&&window.parent!==window){try{window.parent.postMessage({type:'cg-deck-close'},location.origin);}catch(err){}}return;}
    if(['ArrowRight','PageDown',' ','Enter'].indexOf(e.key)>-1){e.preventDefault();go(i+1)}
    if(['ArrowLeft','PageUp','Backspace'].indexOf(e.key)>-1){e.preventDefault();go(i-1)}
    if(e.key==='Home')go(0); if(e.key==='End')go(slides.length-1);
    if(e.key==='f'){try{var p=document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();if(p&&p.catch)p.catch(function(){});}catch(err){}}});
  var x0=null;document.addEventListener('touchstart',function(e){x0=e.touches[0].clientX});
  document.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)go(i+(dx<0?1:-1));x0=null});
  var h=0;try{h=parseInt(location.hash.slice(1),10)||0;}catch(e){}go(h?h-1:0);
})();
