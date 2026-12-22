(() => {
  const dialog = document.getElementById('site-consent');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const open = document.querySelector('[data-consent-open]');
  const storageKey = 'keylit.site-consent.v1';
  const clarityId = dialog.dataset.clarityId;
  let replayLoaded = false;

  function readChoice() {
    try { return JSON.parse(localStorage.getItem(storageKey)); }
    catch { return null; }
  }

  function apply(choice) {
    const analytics = choice?.analytics === true;
    const replay = choice?.replay === true;
    window.keylitAnalyticsConsent?.(analytics);
    if (clarityId && replay && !replayLoaded) {
      replayLoaded = true;
      window.clarity = window.clarity || function (...args) { (window.clarity.q ||= []).push(args); };
      window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(clarityId);
      document.head.appendChild(script);
    }
    if (clarityId && replayLoaded && !replay) {
      window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
    }
  }

  let choice = readChoice();
  apply(choice);

  function save(next) {
    const withdrew = (choice?.analytics && !next.analytics) || (choice?.replay && !next.replay);
    choice = next;
    try { localStorage.setItem(storageKey, JSON.stringify(choice)); } catch { /* Keep in-page choice. */ }
    apply(choice);
    if (withdrew) location.reload();
  }

  function show() {
    if (form.elements.analytics) form.elements.analytics.checked = choice?.analytics === true;
    if (form.elements.replay) form.elements.replay.checked = choice?.replay === true;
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
    if (event.key !== storageKey && event.key !== null) return;
    const next = readChoice();
    const withdrew = (choice?.analytics && !next?.analytics) || (choice?.replay && !next?.replay);
    choice = next;
    // Reload on withdrawal to unload scripts and stop cookieless collection too.
    if (withdrew) { apply(choice); location.reload(); }
  });
  if (!choice && dialog.dataset.consentPrompt === 'true') show();
})();
