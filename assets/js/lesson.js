// Scroll reveals the chapters in document order. Each recording belongs to one chapter.
(() => {
  const story = document.querySelector('.lesson-story');
  if (!story) return;
  const stage = story.querySelector('.lesson-stage');
  const deck = story.querySelector('.lesson-deck');
  const chapters = [...story.querySelectorAll('[data-chapter]')];
  const links = [...story.querySelectorAll('[data-mode]')];
  const panels = chapters.map(chapter => chapter.querySelector('[data-panel]'));
  const header = document.querySelector('.top');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const narrow = matchMedia('(max-width: 700px)');
  const intro = document.querySelector('.film-intro');
  const holder = intro.querySelector('.film-frame');
  const film = holder.querySelector('.film');
  const hands = film.querySelector('video');
  const playLabel = film.getAttribute('aria-label');
  const clamp = x => Math.max(0, Math.min(1, x));
  let pinned = false, current = -1, stops = [], frame = 0;
  let morph, progress = 0, visible = false, manualPause = false, scrolled = false;

  function playback() {
    if (!visible || document.hidden || progress >= .92 || manualPause) hands.pause();
    else if (scrolled && motion.matches && !navigator.connection?.saveData && hands.paused && !hands.ended) {
      hands.play().catch(() => {});
    }
  }

  film.disabled = !hands.canPlayType('video/webm');
  film.addEventListener('click', () => {
    manualPause = !hands.paused;
    if (manualPause) hands.pause();
    else hands.play().catch(() => {});
  });
  hands.addEventListener('play', () => film.setAttribute('aria-label', film.dataset.pause));
  hands.addEventListener('pause', () => film.setAttribute('aria-label', playLabel));
  document.addEventListener('visibilitychange', playback);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= (innerHeight < 520 ? .35 : .6);
    playback();
  }, {threshold:[0, .35, .6, 1]}).observe(film);

  // Measure in document coordinates, before the stage sticks. The film and the
  // app screen share one aspect ratio. Only the scroll position sets their mix.
  function measureFilm(top, targetTop, scrollPadding) {
    const compact = pinned && narrow.matches;
    const startBox = holder.getBoundingClientRect();
    const storyY = story.getBoundingClientRect().top + scrollY;
    const stageY = stage.getBoundingClientRect().top;
    const panel = panels[pinned ? current : 0];
    const box = panel.getBoundingClientRect();
    const image = panel.querySelector('img');
    const inset = image.offsetLeft;
    const origin = compact ? storyY : startBox.top + scrollY;
    const target = pinned ? storyY + box.top - stageY : box.top + scrollY;
    const start = Math.max(origin - Math.min(innerHeight * .285, 228),
      intro.closest('#how').getBoundingClientRect().top + scrollY - scrollPadding);
    const end = Math.min(storyY - top - Math.max(18, innerHeight * .055),
      chapters[0].getBoundingClientRect().top + scrollY - targetTop - 1);
    morph = {
      start, range:Math.max(1, end - start), compact,
      x:box.left + inset - startBox.left, y:target + inset - origin,
      scale:(box.width - 2 * inset) / startBox.width,
      radius:parseFloat(getComputedStyle(image).borderRadius)
    };
    drawFilm(scrollY, true);
  }

  function drawFilm(y, force = false) {
    const t = motion.matches ? clamp((y - morph.start) / morph.range) : 0;
    if (progress === t && !force) return;
    const wasVisible = progress < .92;
    const returning = t < .05 && progress >= .05 && hands.ended && !manualPause;
    if (returning) hands.currentTime = 0;
    progress = t;
    holder.classList.toggle('closed', t >= .975);
    if (t > 0 && t < .975) {
      const u = clamp(t / .87), amount = u * u * (3 - 2 * u);
      const scale = 1 + (morph.scale - 1) * amount;
      film.style.transform = `translate3d(${morph.x*amount}px,${morph.y*amount}px,0) scale(${scale})`;
      film.style.borderRadius = morph.radius * amount / scale + 'px';
      film.style.opacity = clamp((.975 - t) / .105);
      film.style.pointerEvents = t > .75 ? 'none' : '';
    } else film.removeAttribute('style');
    deck.style.opacity = pinned ? clamp((t - .85) / .1) : '';
    const covered = pinned && t <= .85;
    if (deck.inert !== covered) {
      deck.inert = covered;
      deck.style.visibility = covered ? 'hidden' : '';
      if (covered) panels[0].querySelector('video').pause();
    }
    story.style.opacity = motion.matches && !morph.compact ? clamp((t - .52) / .24) : '';
    story.style.pointerEvents = story.style.opacity === '0' ? 'none' : '';
    if (wasVisible !== (t < .92) || returning || force) playback();
  }

  function show(index) {
    current = index;
    panels.forEach((panel, i) => {
      panel.hidden = pinned && i !== index;
      if (panel.hidden) panel.querySelector('video')?.pause();
      chapters[i].classList.toggle('is-current', i === index);
      if (i === index) links[i].setAttribute('aria-current','step');
      else links[i].removeAttribute('aria-current');
    });
  }

  function followScroll() {
    frame = 0;
    const y = scrollY;
    let index = 0;
    while (index + 1 < stops.length && y >= stops[index + 1]) index++;
    if (index !== current) show(index);
    drawFilm(y);
    // Tall tablets may already show the film on first paint.
    if (scrolled !== (y > 0)) {
      scrolled = y > 0;
      playback();
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(followScroll);
  }

  function pin(value) {
    if (pinned === value) return;
    pinned = value;
    story.classList.toggle('is-pinned', value);
    panels.forEach((panel,i) => {
      (value ? deck : chapters[i]).append(panel);
    });
    show(Math.max(0,current));
  }

  function measure() {
    const headerHeight = header.getBoundingClientRect().height;
    const room = window.innerHeight - headerHeight;
    const top = narrow.matches ? headerHeight : headerHeight + Math.max(12, (room-stage.offsetHeight)/2);
    story.style.setProperty('--lesson-top', Math.round(top)+'px');
    const visibleStart = pinned && narrow.matches ? top + stage.offsetHeight : headerHeight;
    // On phones let Waterfall settle before the next caption changes the screen.
    const readingLine = visibleStart + (window.innerHeight-visibleStart) * (pinned && narrow.matches ? .28 : .48);
    stops = chapters.map(chapter => chapter.getBoundingClientRect().top + scrollY - readingLine);
    // Fragment links use the browser's native scroll, including its global scroll padding.
    const scrollPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const targetTop = pinned ? (narrow.matches ? visibleStart+12 : readingLine - chapters[0].offsetHeight/2) : headerHeight+12;
    story.style.setProperty('--lesson-anchor', Math.round(targetTop-scrollPadding)+'px');
    measureFilm(pinned ? top : headerHeight, targetTop, scrollPadding);
    schedule();
  }

  function layout() {
    // After rotating a phone, the film becomes a normal block again. Move it out
    // of the pinned stage before measuring how much room the app needs.
    if (!narrow.matches && holder.parentElement === stage) intro.append(holder);
    pin(motion.matches && window.innerHeight >= 575);
    if (pinned && stage.offsetHeight + header.offsetHeight + 145 > window.innerHeight) pin(false);
    const parent = pinned && narrow.matches ? stage : intro;
    if (holder.parentElement !== parent) parent.append(holder);
    story.classList.add('is-ready');
    measure();
  }

  for (const panel of panels) {
    const video = panel.querySelector('video');
    if (!video) continue;
    const watch = panel.querySelector('[data-watch]');
    const restore = () => {
      const focused = document.activeElement === video;
      video.hidden = true;
      watch.hidden = false;
      if (focused) watch.focus({preventScroll:true});
    };
    watch.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      for (const other of panels) if (other !== panel) other.querySelector('video')?.pause();
      if (!video.src || video.error) video.src = video.dataset.src;
      video.hidden = false; watch.hidden = true;
      video.focus({preventScroll:true});
      video.play().catch(() => {});
    });
    video.addEventListener('error', restore);
    video.addEventListener('ended', restore);
    new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); }).observe(panel);
  }

  layout();
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('resize', layout);
  addEventListener('pageshow', layout);
  motion.addEventListener('change', () => { hands.pause(); layout(); });
  // A hidden panel cannot trigger native lazy loading. Have its image ready
  // when the chapter scrolls from the viewport edge to the reading line.
  const previews = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      panels[chapters.indexOf(entry.target)].querySelector('img').loading = 'eager';
      previews.unobserve(entry.target);
    }
  });
  chapters.slice(1).forEach(chapter => previews.observe(chapter));
  const observer = new ResizeObserver(measure);
  for (const box of [stage, story, intro, document.querySelector('.cover')]) observer.observe(box);
  document.fonts?.ready.then(layout);
})();
