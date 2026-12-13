// Keylit Piano — site behaviour: header, menu, reveal, lazy video loops, modes picker, tap-to-light keys.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-width: 760px)');

  // header turns solid once the dark top band has scrolled under it
  const top = document.getElementById('top');
  const band = document.querySelector('.cover, .band');
  if (band) {
    new IntersectionObserver(([entry]) => {
      top.classList.toggle('solid', !entry.isIntersecting);
    }, {rootMargin:'-68px 0px 0px'}).observe(band);
  } else top.classList.add('solid');

  // mobile menu: close on link, Escape, outside tap
  const menu = document.querySelector('.menu');
  if (menu) {
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    addEventListener('pointerdown', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  }

  // reveal on scroll
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // video loops: nothing loads until the video is near the screen; reduced motion keeps the poster
  const vids = [...document.querySelectorAll('video.lazyvid')];
  vids.forEach((v) => { if (portrait.matches && v.dataset.portraitPoster) { v.poster = v.dataset.portraitPoster; v.width = 720; v.height = 1280; v.closest('.device')?.classList.add('device--tall'); } });
  const load = (v) => {
    if (v.dataset.loaded) return;
    v.querySelectorAll('source').forEach((s) => { s.src = (portrait.matches && s.dataset.portrait) || s.dataset.src; });
    v.load(); v.dataset.loaded = '1';
  };
  const vio = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (reduce.matches) return;
    if (e.isIntersecting) { load(v); v.play().catch(() => {}); } else if (v.dataset.loaded) v.pause();
  }), { rootMargin: '200px 0px' });
  vids.forEach((v) => vio.observe(v));
  reduce.addEventListener('change', () => vids.forEach((v) => (reduce.matches ? v.pause() : vio.unobserve(v) || vio.observe(v))));

  // static key strips light under a finger
  document.querySelectorAll('.keys').forEach((k) => k.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.w, .b'); if (!key) return;
    key.classList.add('tap'); clearTimeout(key._t); key._t = setTimeout(() => key.classList.remove('tap'), 240);
  }));
  document.querySelectorAll('[data-video]').forEach((box) => box.querySelector('button').addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${box.dataset.video}?autoplay=1`;
    frame.title = box.dataset.title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    box.replaceChildren(frame);
  }, { once: true }));
})();
