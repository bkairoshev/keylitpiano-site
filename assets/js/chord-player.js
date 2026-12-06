(() => {
  const SAMPLE_ROOTS = Array.from({ length: 21 }, (_, index) => 22 + index * 4);
  const CHORD_SECONDS = 2.5;
  const RELEASE_SECONDS = 0.35;
  let context = null;
  let samples = null;
  let stopSequence = null;
  const sequenceCache = new Map();

  const nearestRoot = (midiKey) => SAMPLE_ROOTS.reduce((best, root) => (Math.abs(root - midiKey) < Math.abs(best - midiKey) ? root : best));

  const loadSamples = () => {
    samples = samples || Promise.all(SAMPLE_ROOTS.map(async (root) => {
      const response = await fetch(`/assets/audio/piano/${root}.m4a`);
      return [root, await context.decodeAudioData(await response.arrayBuffer())];
    })).then((pairs) => new Map(pairs));
    return samples;
  };

  const startContext = async () => {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    await context.resume();
    return loadSamples();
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
    const [text, loaded] = await Promise.all([sequenceText(button), startContext()]);
    delete button.dataset.busy;
    const playingContext = context;
    const secondsPerBeat = 60 / Number(button.dataset.bpm);
    const origin = context.currentTime + 0.05;
    let endSeconds = 0;
    text.trim().split(';').forEach((entry) => {
      const [beat, beats, keys] = entry.split(':');
      const keyList = keys.split('.').map(Number);
      const seconds = Number(beats) * secondsPerBeat;
      const startSeconds = Number(beat) * secondsPerBeat;
      endSeconds = Math.max(endSeconds, startSeconds + seconds);
      keyList.forEach((key) => playNote(loaded, key, origin + startSeconds, 0.9 / Math.sqrt(keyList.length), seconds));
    });
    const finish = () => { clearTimeout(timer); button.textContent = button.dataset.label; stopSequence = null; };
    const timer = setTimeout(finish, (endSeconds + RELEASE_SECONDS) * 1000);
    button.textContent = button.dataset.stop || 'Stop';
    stopSequence = () => { playingContext.close(); context = null; samples = null; finish(); };
    stopSequence.button = button;
  };

  document.addEventListener('click', async (event) => {
    const sequenceButton = event.target.closest('[data-sequence],[data-sequence-url]');
    if (sequenceButton) {
      if (!sequenceButton.dataset.busy) playSequence(sequenceButton);
      return;
    }
    const button = event.target.closest('[data-play]');
    if (!button) return;
    const keys = button.dataset.play.split(',').map(Number);
    const loaded = await startContext();
    keys.forEach((key) => playNote(loaded, key, context.currentTime, 0.9 / Math.sqrt(keys.length), CHORD_SECONDS));
    button.classList.add('is-playing');
    setTimeout(() => button.classList.remove('is-playing'), 700);
  });
})();
