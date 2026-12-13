
'use strict';
(() => {
  setTimeout(()=>{const hint=document.getElementById('reload-msg');if(hint)hint.hidden=false},8500);
  if(!('serviceWorker' in navigator)||!isSecureContext)return;
  // Let initial taps work even if the device has disabled CacheStorage.
  const start=()=>navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
    if(reg.waiting)window.dispatchEvent(new Event('garden-can-update'));
    reg.addEventListener('updatefound',()=>{
      reg.installing?.addEventListener('statechange',()=>{if(reg.waiting)window.dispatchEvent(new Event('garden-can-update'))});
    });
  }).catch(()=>{window.gardenOfflineBlocked=true});
  if(document.readyState==='complete')start();else addEventListener('load',start,{once:true})
})();
