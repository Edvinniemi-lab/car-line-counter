/* Tirex – Jonotilanne board. ONE shared component: the website and the demo's staff/admin views
   (/hallinta/nakymat/) both load this file and /assets/queue.css. ALL QUEUE NUMBERS ARE SIMULATED (demo).
   window.TIREX = { lang, stations[], local? }  – local:true reads the in-page demo backend (/v1/sites) directly.
   Logic adapted from the Jonolaskuri demo widget: 15-min wait buckets, closed state,
   "Arvio ei saatavilla" when data is stale. Styled as a plain departure-board list. */
(function(){
  var T=window.TIREX; if(!T) return;
  var L=T.lang||"fi";
  var DICT={
   fi:{title:"Jonotilanne",live:"Live",upd:"päivitetty klo ",foot:"Demo – simuloitu jonotilanne",
     noQ:"Ei jonoa",under:"alle 15",over:"yli 1",min:"min",h:"h",short:"Lyhin jono",open:"Auki ",closed:"Suljettu",season:"Aukeaa keväällä 2027",
     na:"Ei arviota",naSub:"Arvio ei saatavilla – tieto ei ole ajan tasalla",soon:"Sulkeutuu ",cars:function(n){return n===0?"ei autoja jonossa":n===1?"1 auto jonossa":n+" autoa jonossa";},
     near:"Näytä lähin ensin",nearOn:"Tavallinen järjestys",locFail:"Sijaintia ei saatu.",wait:"Arvioitu odotus",days:["su","ma","ti","ke","to","pe","la"],opens:"Aukeaa ",closedToday:"Suljettu tänään"},
   en:{title:"Queue now",live:"Live",upd:"updated ",foot:"Demo – simulated queue",
     noQ:"No queue",under:"under 15",over:"over 1",min:"min",h:"h",short:"Shortest queue",open:"Open ",closed:"Closed",season:"Opens in spring 2027",
     na:"No estimate",naSub:"Estimate not available – data is not up to date",soon:"Closes ",cars:function(n){return n===0?"no cars in line":n===1?"1 car in line":n+" cars in line";},
     near:"Nearest first",nearOn:"Usual order",locFail:"Location not available.",wait:"Estimated wait",days:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],opens:"Opens ",closedToday:"Closed today"},
   sv:{title:"Kön nu",live:"Live",upd:"uppdaterad kl. ",foot:"Demo – simulerad kö",
     noQ:"Ingen kö",under:"under 15",over:"över 1",min:"min",h:"h",short:"Kortast kö",open:"Öppet ",closed:"Stängt",season:"Öppnar våren 2027",
     na:"Ingen uppskattning",naSub:"Uppskattning ej tillgänglig – data är inte aktuell",soon:"Stänger ",cars:function(n){return n===0?"inga bilar i kö":n===1?"1 bil i kö":n+" bilar i kö";},
     near:"Närmast först",nearOn:"Vanlig ordning",locFail:"Positionen är inte tillgänglig.",wait:"Beräknad väntetid",days:["sön","mån","tis","ons","tor","fre","lör"],opens:"Öppnar ",closedToday:"Stängt i dag"}
  };
  var S=DICT[L]||DICT.fi;
  var MODE=new URLSearchParams(location.search).get("tila"); // demo switch: suljettu | vanha
  var SEASON_CLOSED=true; // current site: closed for the autumn, back in spring 2027
  var HOURS={1:[540,1080],2:[540,1080],3:[540,1080],4:[540,1080],5:[540,1080],6:[600,960]};
  var SIM={olari:{max:16,ph:0.3,act:3},puotila:{max:10,ph:1.7,act:2},kannelmaki:{max:6,ph:2.9,act:2},"ala-tikkurila":{max:12,ph:4.2,act:2},jarvenpaa:{max:4,ph:5.4,act:2}};
  var userPos=null,sortNear=false,locFail=false;
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function hh(m){var h=Math.floor(m/60),x=m%60;return x?h+(L==="en"?":":".")+(x<10?"0":"")+x:String(h);}
  function hel(){var p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Helsinki",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
    var g=function(t){return p.filter(function(x){return x.type===t;})[0].value;};return {dow:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(g("weekday")),min:+g("hour")*60+ +g("minute")};}
  function clock(){return new Intl.DateTimeFormat("fi-FI",{timeZone:"Europe/Helsinki",hour:"2-digit",minute:"2-digit"}).format(new Date()).replace(":",L==="en"?":":".");}
  // Shared demo state: when the staff/admin demo is open in another tab of the same browser it broadcasts
  // its simulated /v1/sites snapshot; the board then shows that same state (pauses, counts). Else: own simulation.
  var SHARED=null,SHARED_AT=0,BC=null;
  try{ if(!T.local&&"BroadcastChannel" in window){ BC=new BroadcastChannel("tirex-jonolaskuri-demo");
    BC.onmessage=function(e){var m=e.data; if(m&&m.type==="sites"&&m.data&&m.data.sites){SHARED=m.data;SHARED_AT=Date.now();var k=sig();if(k!==LAST){run();}}};
    BC.postMessage({type:"ping"}); } }catch(e){}
  var LAST="";
  function sig(){return T.stations.map(function(st){var s=state(st.id);return [s.open,s.stale,s.v,s.cars,s.sub,s.soon].join("|");}).join(";")+clock();}
  function sharedState(id){
    var x=null; SHARED.sites.forEach(function(s){if(s.id===id)x=s;}); if(!x) return null;
    if(!x.open){var sub;
      if(x.closed_reason==="closed_day") sub=S.closedToday; else if(x.opens_time) sub=S.opens+(x.opens_in_days>0?S.days[x.opens_dow]+" ":"")+x.opens_time; else sub="";
      return {open:false,sub:sub};}
    if(x.queue_length==null||x.wait_high_min==null) return {open:true,stale:true};
    var cars=x.queue_length,lo=x.wait_low_min,hi=x.wait_high_min,w=(lo+hi)/2,v,u;
    if(hi===0){v=S.noQ;u="";w=0;}else if(w<15){v=S.under;u=S.min;}else if(w<30){v="15–30";u=S.min;}else if(w<45){v="30–45";u=S.min;}else if(w<60){v="45–60";u=S.min;}else{v=S.over;u=S.h;}
    var th=x.today_hours||HOURS[1],soon=x.closes_in_min!=null&&x.closes_in_min>0&&x.closes_in_min<=60;
    return {open:true,stale:false,cars:cars,w:w,v:v,u:u,hours:S.open+hh(th[0])+"–"+hh(th[1]),soon:soon?S.soon+hh(th[1]):""};
  }
  function state(id){
    if(SHARED&&Date.now()-SHARED_AT<10000&&MODE!=="suljettu"&&MODE!=="vanha"){var sh=sharedState(id); if(sh) return sh;}
    var h=hel(),hr=HOURS[h.dow],realOpen=!!hr&&h.min>=hr[0]&&h.min<hr[1]&&!SEASON_CLOSED;
    if(MODE==="suljettu") return {open:false,sub:SEASON_CLOSED?S.season:""};
    var shown=hr||HOURS[1]; // demo: weekday hours when today has none
    var c=SIM[id],t=Date.now()/60000;
    var f=0.58+0.3*Math.sin(t/23+c.ph)+0.14*Math.sin(t/7.3+c.ph*2.1); f=Math.max(0,Math.min(1,f));
    var cars=Math.round(c.max*f),w=cars*7/c.act,stale=(MODE==="vanha"&&id==="jarvenpaa");
    var v,u; if(cars===0){v=S.noQ;u="";}else if(w<15){v=S.under;u=S.min;}else if(w<30){v="15–30";u=S.min;}else if(w<45){v="30–45";u=S.min;}else if(w<60){v="45–60";u=S.min;}else{v=S.over;u=S.h;}
    var soon=realOpen&&hr[1]-h.min<=60;
    return {open:true,stale:stale,cars:cars,w:w,v:v,u:u,hours:S.open+hh(shown[0])+"–"+hh(shown[1]),soon:soon?S.soon+hh(hr[1]):""};
  }
  function hav(a,b,c,d){var r=Math.PI/180,x=Math.sin((c-a)*r/2),y=Math.sin((d-b)*r/2);return 12742*Math.asin(Math.sqrt(x*x+Math.cos(a*r)*Math.cos(c*r)*y*y));}
  var PREV={};
  function lvl(s){ if(!s.open||s.stale) return "off"; if(s.w<15) return "ok"; if(s.w<45) return "mid"; return "hi"; }
  function head(tag){return '<div class="b-head"><'+tag+'>'+esc(S.title)+'</'+tag+'><span class="b-upd"><span class="b-live" aria-hidden="true"></span>'+esc(S.live)+' · '+esc(S.upd+clock())+"</span></div>";}
  function waitHtml(s,ch){ if(!s.open) return '<span class="b-wait off">'+esc(S.closed)+"</span>"; if(s.stale) return '<span class="b-wait off">'+esc(S.na)+"</span>";
    return '<span class="b-wait '+lvl(s)+(ch?" chg":"")+'">'+esc(s.v)+(s.u?"<small>"+esc(s.u)+"</small>":"")+"</span>"; }
  function fillBar(s){ if(!s.open||s.stale) return ""; var pc=Math.max(s.cars>0?4:0,Math.min(100,Math.round(s.cars/20*100)));
    return '<span class="b-bar" aria-hidden="true"><i class="'+lvl(s)+'" style="width:'+pc+'%"></i></span>'; }
  function carsHtml(id,s){ var p=PREV[id]; var from=(p&&p.cars!=null&&p.cars!==s.cars)?p.cars:s.cars;
    var lab=S.cars(s.cars).replace(/^\d+\s*/,""); if(s.cars===0) return esc(S.cars(0));
    return '<b class="b-n" data-from="'+from+'" data-to="'+s.cars+'">'+s.cars+'</b> '+esc(lab); }
  function subText(id,s){ if(!s.open) return esc(s.sub); if(s.stale) return esc(S.naSub);
    return carsHtml(id,s)+' <span class="b-dot">·</span> '+esc(s.soon||s.hours); }
  function changed(id,s){ var p=PREV[id]; return !!p && (p.v!==s.v || p.open!==s.open || p.stale!==s.stale); }
  function renderAll(el){
    var list=T.stations.map(function(st){return {st:st,s:state(st.id)};});
    if(sortNear&&userPos) list.sort(function(a,b){return hav(userPos[0],userPos[1],a.st.lat,a.st.lng)-hav(userPos[0],userPos[1],b.st.lat,b.st.lng);});
    var best=null; list.forEach(function(x){if(x.s.open&&!x.s.stale&&(!best||x.s.w<best.s.w))best=x;});
    var rows=list.map(function(x){var d=userPos&&sortNear?" · "+hav(userPos[0],userPos[1],x.st.lat,x.st.lng).toFixed(1).replace(".",L==="en"?".":",")+" km":"";
      return '<li class="b-row'+(best===x?" is-short":"")+'"><span class="b-name"><a href="'+esc(x.st.url)+'">'+esc(x.st.name)+"</a>"+(best===x?'<span class="short">'+esc(S.short)+"</span>":"")+"</span>"+waitHtml(x.s,changed(x.st.id,x.s))+'<span class="b-sub">'+subText(x.st.id,x.s)+esc(d)+"</span>"+fillBar(x.s)+"</li>";}).join("");
    el.innerHTML=head(el.dataset.h||"h2")+'<ul class="b-list">'+rows+'</ul><div class="b-foot"><span>'+esc(S.foot)+'</span><button type="button" class="b-near" data-near>'+esc(sortNear?S.nearOn:S.near)+"</button></div>"+(locFail?'<p class="b-foot" role="status">'+esc(S.locFail)+"</p>":"");
    el.querySelector("[data-near]").onclick=function(){ if(sortNear){sortNear=false;renderAll(el);return;}
      if(!navigator.geolocation){locFail=true;renderAll(el);return;}
      navigator.geolocation.getCurrentPosition(function(p){userPos=[p.coords.latitude,p.coords.longitude];sortNear=true;locFail=false;renderAll(el);},function(){locFail=true;renderAll(el);},{timeout:8000});};
    var sb=document.querySelector("[data-shortbar]"); if(sb){ if(best){sb.hidden=false;sb.querySelector("[data-sb-name]").textContent=best.st.name+" – "+best.s.v+(best.s.u?" "+best.s.u:"");sb.querySelector("a").href=best.st.url;} else sb.hidden=true; }
  }
  function renderOne(el,id){
    var s=state(id),big;
    if(!s.open) big='<div class="b-big"><div class="v off">'+esc(S.closed)+'</div><div class="l">'+esc(s.sub)+"</div></div>";
    else if(s.stale) big='<div class="b-big"><div class="v off">'+esc(S.na)+'</div><div class="l">'+esc(S.naSub)+"</div></div>";
    else big='<div class="b-big"><div class="k">'+esc(S.wait)+'</div><div class="v '+lvl(s)+(changed(id,s)?" chg":"")+'">'+esc(s.v)+(s.u?"<small>"+esc(s.u)+"</small>":"")+'</div><div class="l">'+carsHtml(id,s)+' <span class="b-dot">·</span> '+esc(s.soon||s.hours)+"</div>"+fillBar(s)+"</div>";
    el.innerHTML=head(el.dataset.h||"h2")+big+'<div class="b-foot"><span>'+esc(S.foot)+"</span></div>";
  }
  var RM=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  function countUp(){ if(RM) return; document.querySelectorAll(".b-n[data-from]").forEach(function(n){var a=+n.dataset.from,b=+n.dataset.to; if(a===b) return; var t0=performance.now();
    (function f(t){var k=Math.min(1,(t-t0)/500); n.textContent=Math.round(a+(b-a)*k); if(k<1) requestAnimationFrame(f);})(t0); n.textContent=a;}); }
  function remember(){ T.stations.forEach(function(st){var s=state(st.id); PREV[st.id]={v:s.v,cars:s.cars,open:s.open,stale:s.stale};}); }
  function run(){LAST=sig();document.querySelectorAll("[data-queue]").forEach(function(el){var id=el.getAttribute("data-queue");if(id==="all")renderAll(el);else renderOne(el,id);});countUp();remember();}
  if(T.local){ // demo staff/admin views: same simulation as the page, read straight from the in-page backend
    var poll=function(){ fetch(T.api||"/v1/sites").then(function(r){return r.json();}).then(function(d){ if(d&&d.sites){SHARED=d;SHARED_AT=Date.now(); if(sig()!==LAST) run();} }).catch(function(){}); };
    setInterval(poll,2000); poll();
  }
  run(); setInterval(function(){if(!document.hidden)run();},10000);
  setInterval(function(){ if(SHARED&&Date.now()-SHARED_AT>=10000){SHARED=null;run();} },5000);
  window.TirexQueue={run:run,refresh:function(){ if(T.local&&typeof poll==="function") poll(); else run(); },setLang:function(l){ if(DICT[l]){L=l;T.lang=l;S=DICT[l];run();} }};
  var bar=document.querySelector(".actbar"),qs=document.querySelectorAll("[data-queue]");
  if(bar&&qs.length&&"IntersectionObserver" in window){var vis=new Set();var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)vis.add(e.target);else vis.delete(e.target);});bar.classList.toggle("is-away",vis.size>0);},{threshold:0.01});qs.forEach(function(q){io.observe(q);});}
})();
