'use strict';
const stage = document.getElementById('stage');
const label = document.getElementById('screen-label');
const save = document.getElementById('save');
const gallery = document.getElementById('gallery');
const projection = document.getElementById('projection');
const film = projection.querySelector('video');
const quality = document.getElementById('quality');
quality.value = typeof economize !== 'undefined' && economize ? 'lite' : 'hd';
try {
  const saved = localStorage.getItem('yuxi-quality');
  if (['lite', 'hd'].includes(saved)) quality.value = saved;
} catch {}
const chapters = Array.from(document.querySelectorAll('[data-time]'));
const images = Array.from(document.querySelectorAll('.viewer'));
let active = 0;

// The browser's native lazy window may span several screens on slow networks.
// The full-size originals are also the gallery thumbnails. Fetch only near the viewport.
function loadArt(link) {
  const image = new Image();
  image.alt = link.dataset.name;
  image.decoding = 'async';
  image.fetchPriority = 'low';
  image.src = link.href;
  link.prepend(image);
}
const artObserver = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting) continue;
    artObserver.unobserve(target);
    loadArt(target);
  }
}, {rootMargin: '120px 0px'});
for (const link of document.querySelectorAll('.viewer.photo')) {
  if (artObserver) artObserver.observe(link);
  else loadArt(link);
}

function openStage(title, link, filename, isMovie) {
  label.textContent = title;
  save.href = link;
  save.download = filename;
  gallery.hidden = isMovie;
  projection.hidden = !isMovie;
  quality.hidden = !isMovie || currentCut !== 'v';
  if (!stage.open) stage.showModal();
}

function showImage(index) {
  active = (index + images.length) % images.length;
  const item = images[active];
  const picture = gallery.querySelector('img');
  picture.src = item.href;
  picture.alt = item.dataset.name;
  gallery.querySelector('output').textContent =
    String(active + 1).padStart(2, '0') + '  /  ' + images.length;
  openStage(picture.alt, item.href, picture.alt + '.jpg', false);
}

const cuts = {
  v:  {title:'雨隙 Ⅸ · 破势', src:'film/poshi-96.mp4', lite:'film/poshi-96-lite.mp4', master:'film/poshi-96.mp4', poster:'film/ix-1.jpg',
       scenes:chapters.map(button => [button.textContent, Number(button.dataset.time)])},
  iv: {title:'雨隙 Ⅳ · 疾渡', src:'film/jidu.mp4', poster:'film/s1.jpg',
       scenes:[['白石台',0],['上石阶',3.76],['穿朱廊',8],['决浅水',11.84]]}
};
let playRequest = 0;
let currentCut = 'v';
function source(cut) {
  return quality.value === 'lite' && cut.lite ? cut.lite : cut.src;
}
film.src = source(cuts.v);
// Deep links from the shot notes use the same quality and chapter controls.
quality.onchange = () => {
  try { localStorage.setItem('yuxi-quality', quality.value); } catch {}
  showFilm(film.currentTime, currentCut, !film.paused);
};
function showFilm(time, id = currentCut, resume = true) {
  const cut = cuts[id];
  const changed = film.getAttribute('src') !== source(cut);
  currentCut = id;
  if (changed) {
    film.pause();
    film.poster = cut.poster;
    film.src = source(cut);
    film.setAttribute('aria-label', cut.title);
    chapters.forEach((button, i) => {
      button.textContent = cut.scenes[i][0];
      button.dataset.time = cut.scenes[i][1];
    });
  }
  openStage(cut.title, cut.master || cut.src, cut.title+'.mp4', true);
  film.currentTime = time;
  const ticket = ++playRequest;
  if (!resume) {
    film.preload = 'metadata';
    return;
  }
  const play = () => {
    if (ticket === playRequest && stage.open && !projection.hidden) {
      film.play().catch(() => { /* Native controls allow manual playback. */ });
    }
  };
  // On a first visit the initial click can beat worker activation.
  if (typeof playerReady !== 'undefined' && !playerControlled) {
    Promise.race([playerReady, new Promise(resolve => setTimeout(resolve, 1200))]).then(play);
  } else play();
}

function intercept(link, action) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !stage.showModal) return;
    event.preventDefault();
    action();
  });
}

images.forEach((item, i) => intercept(item, () => showImage(i)));
document.querySelectorAll('[data-seek]').forEach(item =>
  intercept(item, () => showFilm(Number(item.dataset.seek), item.dataset.cut || "v")));
chapters.forEach(button => button.onclick = () => showFilm(Number(button.dataset.time)));
film.ontimeupdate = () => {
  chapters.forEach((button, i) => {
    const next = chapters[i + 1];
    if (film.currentTime >= Number(button.dataset.time) &&
        (!next || film.currentTime < Number(next.dataset.time))) {
      button.setAttribute('aria-current','true');
    } else button.removeAttribute('aria-current');
  });
};
const moments = new Map([["#fight", 7.12], ["#impact", 15.96], ["#exchange", 14.48], ["#check16", 15.52], ["#fan", 22.64], ["#ending", 27.0]]);
function openMoment() {
  const t = moments.get(location.hash);
  if (t !== undefined && stage.showModal) showFilm(t, 'v', false);
}
window.addEventListener('hashchange', openMoment);
openMoment();
document.getElementById('exit').onclick = () => stage.close();
document.getElementById('prev').onclick = () => showImage(active - 1);
document.getElementById('next').onclick = () => showImage(active + 1);
stage.onkeydown = event => {
  if (gallery.hidden) return;
  if (event.key === 'ArrowLeft') showImage(active - 1);
  if (event.key === 'ArrowRight') showImage(active + 1);
};
stage.onclick = event => {
  if (event.target === stage) stage.close();
};
stage.onclose = () => {
  playRequest++;
  film.pause();
  film.preload = 'none';
};

