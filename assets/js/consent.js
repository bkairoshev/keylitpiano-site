(() => {
  const dialog = document.getElementById('site-consent');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const open = document.querySelector('[data-consent-open]');
  const previousKey = 'keylit.site-consent.v1';
  const storageKey = dialog.dataset.measurement ? 'keylit.measurement.v2' : previousKey;
  const clarityId = dialog.dataset.clarityId;
  const limited = dialog.dataset.measurement === 'limited';
  const disabled = dialog.dataset.measurement === 'off';
  const privacySignal = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const empty = {analytics: false, replay: false};
  let replayLoaded = false;

  function readChoice() {
    try {
      const raw = localStorage.getItem(storageKey) ?? localStorage.getItem(previousKey);
      if (raw === null) return null;
      const saved = JSON.parse(raw);
      return {analytics: saved?.analytics === true, replay: saved?.replay === true};
    } catch { return empty; }
  }

  function effective(saved) {
    if (disabled || (limited && privacySignal)) return empty;
    return saved ?? (limited ? {analytics: true, replay: true} : empty);
  }

  function apply(choice) {
    const analytics = choice?.analytics === true;
    const replay = choice?.replay === true;
    window.keylitAnalyticsConsent?.(analytics && limited ? 'limited' : analytics);
    if (clarityId && replay && !replayLoaded) {
      replayLoaded = true;
      window.clarity = window.clarity || function (...args) { (window.clarity.q ||= []).push(args); };
      window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: limited ? 'denied' : 'granted' });
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(clarityId);
      document.head.appendChild(script);
    }
    if (clarityId && replayLoaded && !replay) {
      window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
    }
  }

  const saved = readChoice();
  let choice = effective(saved);
  apply(choice);

  function save(next) {
    const withdrew = (choice?.analytics && !next.analytics) || (choice?.replay && !next.replay);
    choice = effective(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep in-page choice. */ }
    apply(choice);
    if (withdrew) location.reload();
  }

  function show() {
    const shown = disabled ? readChoice() ?? {analytics: !privacySignal, replay: !privacySignal} : choice;
    if (form.elements.analytics) form.elements.analytics.checked = shown?.analytics === true;
    if (form.elements.replay) form.elements.replay.checked = shown?.replay === true;
    if (!dialog.open) dialog.showModal();
  }

  open.hidden = false;
  open.addEventListener('click', show);
  dialog.querySelector('[data-consent-reject]').addEventListener('click', () => {
    save({ analytics: false, replay: false });
    dialog.close();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    save({ analytics: form.elements.analytics?.checked === true, replay: form.elements.replay?.checked === true });
    dialog.close();
  });
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== previousKey && event.key !== null) return;
    const next = effective(readChoice());
    const withdrew = (choice?.analytics && !next?.analytics) || (choice?.replay && !next?.replay);
    choice = next;
    // Reload on withdrawal to unload scripts and stop cookieless collection too.
    if (withdrew) { apply(choice); location.reload(); }
  });
  if (!saved && dialog.dataset.consentPrompt === 'true') show();
})();
