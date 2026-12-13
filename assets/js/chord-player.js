(() => {
  const SAMPLE_ROOTS = Array.from({ length: 21 }, (_, index) => 22 + index * 4);
  const CHORD_SECONDS = 2.5;
  const RELEASE_SECONDS = 0.35;
  let context = null;
  const samples = new Map();
  let stopSequence = null;
  const sequenceCache = new Map();

  const nearestRoot = (midiKey) => SAMPLE_ROOTS.reduce((best, root) => (Math.abs(root - midiKey) < Math.abs(best - midiKey) ? root : best));

  const loadSamples = async (keys, audio) => {
    const roots = new Set(keys.map(nearestRoot));
    const pairs = await Promise.all([...roots].map(async root => {
      if (!samples.has(root)) samples.set(root, fetch(`/assets/audio/piano/${root}.m4a`)
        .then(response => response.arrayBuffer())
        .then(bytes => audio.decodeAudioData(bytes))
        .catch(error => { samples.delete(root); throw error; }));
      return [root, await samples.get(root)];
    }));
    return new Map(pairs);
  };

  const startContext = async () => {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    const audio = context;
    await audio.resume();
    return audio;
  };

  const playNote = (loaded, midiKey, startTime, gainScale, seconds) => {
    const root = nearestRoot(midiKey);
    const source = context.createBufferSource();
    const envelope = context.createGain();
    source.buffer = loaded.get(root);
    source.playbackRate.value = 2 ** ((midiKey - root) / 12);
    const releaseStart = startTime + Math.max(seconds, 0.05);
    envelope.gain.setValueAtTime(gainScale, startTime);
    envelope.gain.setValueAtTime(gainScale, releaseStart);
    envelope.gain.exponentialRampToValueAtTime(0.0001, releaseStart + RELEASE_SECONDS);
    source.connect(envelope).connect(context.destination);
    source.start(startTime);
    source.stop(releaseStart + RELEASE_SECONDS + 0.05);
  };

  const sequenceText = (button) => {
    if (button.dataset.sequence) return Promise.resolve(button.dataset.sequence);
    const url = button.dataset.sequenceUrl;
    if (!sequenceCache.has(url)) sequenceCache.set(url, fetch(url).then((response) => response.text()));
    return sequenceCache.get(url);
  };

  const playSequence = async (button) => {
    if (stopSequence) {
      const sameButton = stopSequence.button === button;
      stopSequence();
      if (sameButton) return;
    }
    button.dataset.busy = '1';
    const [text, playingContext] = await Promise.all([sequenceText(button), startContext()]);
    const notes = text.trim().split(';').map(entry => {
      const [beat, beats, keys] = entry.split(':');
      return {beat:Number(beat), beats:Number(beats), keys:keys.split('.').map(Number)};
    });
    const loaded = await loadSamples(notes.flatMap(note => note.keys), playingContext);
    if (playingContext !== context) return;
    const secondsPerBeat = 60 / Number(button.dataset.bpm);
    const origin = context.currentTime + 0.05;
    let endSeconds = 0;
    notes.forEach(({beat, beats, keys}) => {
      const seconds = beats * secondsPerBeat;
      const startSeconds = beat * secondsPerBeat;
      endSeconds = Math.max(endSeconds, startSeconds + seconds);
      keys.forEach((key) => playNote(loaded, key, origin + startSeconds, 0.9 / Math.sqrt(keys.length), seconds));
    });
    const finish = () => { clearTimeout(timer); button.setAttribute('aria-pressed','false'); button.textContent = button.dataset.label; stopSequence = null; };
    const timer = setTimeout(finish, (endSeconds + RELEASE_SECONDS) * 1000);
    button.setAttribute('aria-pressed','true');
    button.textContent = button.dataset.stop || 'Stop';
    stopSequence = () => { playingContext.close(); context = null; finish(); };
    stopSequence.button = button;
  };

  // Cancel even a pending piano preview when the viewer opens the video.
  document.querySelector('.video__start')?.addEventListener('click', () => {
    if (stopSequence) stopSequence();
    else if (context) { context.close(); context = null; }
  });

  document.addEventListener('click', async (event) => {
    const preview = event.target.closest('[data-preview-chord]');
    if (preview) {
      const button = document.querySelector(`${preview.hash} [data-play]`);
      if (button) { event.preventDefault(); button.click(); }
      return;
    }
    const sequenceButton = event.target.closest('[data-sequence],[data-sequence-url]');
    if (sequenceButton) {
      if (!sequenceButton.dataset.busy) {
        try { await playSequence(sequenceButton); }
        finally { delete sequenceButton.dataset.busy; }
      }
      return;
    }
    const button = event.target.closest('[data-play]');
    if (!button) return;
    const keys = button.dataset.play.split(',').map(Number);
    const audio = await startContext();
    const loaded = await loadSamples(keys, audio);
    if (audio !== context) return;
    keys.forEach((key) => playNote(loaded, key, context.currentTime, 0.9 / Math.sqrt(keys.length), CHORD_SECONDS));
    button.classList.add('is-playing');
    setTimeout(() => button.classList.remove('is-playing'), 700);
  });
})();
