/* Tirex – small UI helpers: close open menus on outside click / Escape. */
(function(){
  function closeAll(except){document.querySelectorAll("details.lang[open],details.menu[open]").forEach(function(d){if(d!==except)d.removeAttribute("open");});}
  document.addEventListener("click",function(e){var d=e.target.closest&&e.target.closest("details.lang,details.menu");closeAll(d);});
  document.addEventListener("keydown",function(e){if(e.key==="Escape")closeAll(null);});
})();
