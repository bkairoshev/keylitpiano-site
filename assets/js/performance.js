// The assembled keys start the phrase on contact. Scrolling itself is silent.
(() => {
  const bed = document.querySelector('.piano-bed');
  if (!bed) return;
  const keys = [...bed.querySelectorAll('[data-pitch]')];
  const stage = bed.querySelector('.piano-stage');
  const hint = document.querySelector('.piano-hint');
  hint.hidden = false;
  const opening = JSON.parse(bed.dataset.opening).map(([pitch]) => pitch);
  const samples = new Map();
  const shortcuts = {KeyA:67,KeyW:68,KeyS:69,KeyE:70,KeyD:71,KeyF:72,KeyT:73,KeyG:74,KeyY:75,KeyH:76,KeyJ:77,KeyI:78,KeyK:79};
  let audio, step = 0;
  async function sound(pitch) {
    const root = 22 + 4 * Math.round((pitch - 22) / 4);
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      await audio.resume();
      if (!samples.has(root)) samples.set(root, fetch('/assets/audio/piano/' + root + '.m4a')
        .then(response => {
          if (!response.ok) throw new Error('Missing piano sample');
          return response.arrayBuffer();
        }).then(buffer => audio.decodeAudioData(buffer)).catch(error => { samples.delete(root); throw error; }));
      const buffer = await samples.get(root);
      if (document.hidden || stage.inert) return;
      const source = audio.createBufferSource(), gain = audio.createGain(), now = audio.currentTime;
      source.buffer = buffer;
      source.playbackRate.value = 2 ** ((pitch-root)/12);
      gain.gain.setValueAtTime(.85,now);
      gain.gain.setValueAtTime(.85,now+.32);
      gain.gain.exponentialRampToValueAtTime(.001,now+.80);
      source.connect(gain).connect(audio.destination);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start(now); source.stop(now+.82);
    } catch { /* Note guidance remains available without audio. */ }
  }
  function focusKey(key) {
    for (const other of keys) other.tabIndex = other === key ? 0 : -1;
    key.focus({preventScroll:true});
  }
  stage.addEventListener('click', event => {
    const key = event.target.closest('[data-pitch]');
    if (!key || stage.inert) return;
    const pitch = Number(key.dataset.pitch);
    void sound(pitch);
    key.parentElement.animate?.([{filter:'brightness(.74)'},{filter:'brightness(1)'}],{duration:140});
    if (step === opening.length) step = 0;
    if (pitch === opening[step]) step++;
    const next = keys.find(item => Number(item.dataset.pitch) === opening[step]);
    keys.forEach(item => item.parentElement.classList.toggle('expected', item === next));
    hint.textContent = next ? bed.dataset.next + ' ' + next.getAttribute('aria-label') + ' · ' + (step+1) + '/' + opening.length : bed.dataset.success;
  });
  stage.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const visible = keys.filter(key => key.offsetWidth);
    const index = visible.indexOf(event.target);
    if (index < 0) return;
    const key = visible.find(item => Number(item.dataset.pitch) === shortcuts[event.code]);
    if (key && !event.repeat) { event.preventDefault(); focusKey(key); key.click(); return; }
    const positions = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:visible.length-1};
    if (!(event.key in positions)) return;
    event.preventDefault();
    focusKey(visible[Math.max(0,Math.min(visible.length-1,positions[event.key]))]);
  });
  matchMedia('(max-width:700px)').addEventListener('change', () => {
    if (keys.some(key => key.tabIndex === 0 && key.parentElement.classList.contains('wing'))) {
      keys.forEach(key => { key.tabIndex = Number(key.dataset.pitch) === 76 ? 0 : -1; });
    }
  });
})();
