'use strict';

// The personal blog also has a worker, so wait for this project's own scope.
const network = navigator.connection;
const economize = network?.saveData || /^(slow-)?[23]g$/.test(network?.effectiveType);
let playerControlled = false;
const playerReady = (async () => {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return null;
  const sw = navigator.serviceWorker;
  const script = new URL('sw.js?v=9.6', location.href).href;
  const ready = () => sw.controller?.scriptURL === script;
  if (ready()) {
    playerControlled = true;
    return sw.controller;
  }
  if (!await window.filmWorker) return null;
  if (!ready()) await new Promise(resolve => {
    const check = () => { if (ready()) finish(); };
    const finish = () => { clearTimeout(timer); sw.removeEventListener('controllerchange', check); resolve(); };
    const timer = setTimeout(finish, 2500);
    sw.addEventListener('controllerchange', check);
  });
  playerControlled = ready();
  return playerControlled ? sw.controller : null;
})().catch(() => null);

window.addEventListener('load', async () => {
  const worker = await playerReady;
  if (!worker) return;
  // Pick up critical assets that arrived before the first worker activated.
  const urls = [location.href.split('#')[0], ...performance.getEntriesByType('resource')
    .filter(entry => entry.responseEnd && entry.name.startsWith(new URL('.',location.href).href))
    .map(entry => entry.name)];
  for (const url of new Set(urls)) worker.postMessage({type: 'prime', url});
  if (economize) return;
  const warm = () => {
    const video = document.querySelector('#projection video');
    if (video && !document.hidden && video.readyState === HTMLMediaElement.HAVE_NOTHING && video.paused && !video.currentTime) {
      worker.postMessage({type:'first', url:video.src});
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, {timeout:2000});
  else setTimeout(warm, 500);
});
