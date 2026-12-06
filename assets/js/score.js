(() => {
  const container = document.querySelector('[data-score]');
  if (!container) return;
  const libraryPath = document.currentScript.dataset.library;
  const RESIZE_DELAY_MILLISECONDS = 250;

  const loadLibrary = () => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = libraryPath;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });

  const render = async () => {
    await loadLibrary();
    const musicXml = await (await fetch(container.dataset.score)).text();
    container.textContent = '';
    const display = new opensheetmusicdisplay.OpenSheetMusicDisplay(container, {
      autoResize: false, backend: 'svg', drawTitle: false, drawComposer: false, drawPartNames: false, drawMeasureNumbers: false, autoBeam: true,
    });
    await display.load(musicXml);
    display.render();
    let resizeTimer = null;
    let renderedWidth = container.clientWidth;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (container.clientWidth === renderedWidth) return;
        renderedWidth = container.clientWidth;
        display.render();
      }, RESIZE_DELAY_MILLISECONDS);
    });
  };

  render().catch(() => { container.hidden = true; });
})();
