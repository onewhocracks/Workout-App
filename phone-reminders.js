(function () {
  'use strict';
  const KEY = 'gymCompanion_phone_reminders';
  const defaultLead = 30;

  function mount({ snapshot, toast }) {
    const dialog = document.querySelector('#reminder-dialog');
    const form = dialog.querySelector('form');
    const notice = dialog.querySelector('[role=status]');
    const enable = form.querySelector('[type=submit]');
    const testButton = form.querySelector('[data-reminder-test]');
    const disableButton = form.querySelector('[data-reminder-disable]');
    const codeInput = form.elements.code;
    let device;
    try { device = JSON.parse(localStorage.getItem(KEY)); } catch { device = null; }
    let lastSynced = '', latest = '', queue = Promise.resolve(), busy = false, registration, syncProblem = '';
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if (supported) navigator.serviceWorker.ready.then(value => { registration = value; });

    function status(message) { notice.textContent = message; }
    function persist(value) {
      if (value) localStorage.setItem(KEY, JSON.stringify(value));
      else localStorage.removeItem(KEY);
      device = value;
    }
    function refresh() {
      enable.disabled = busy || !supported;
      testButton.hidden = disableButton.hidden = !device?.enabled;
      testButton.disabled = disableButton.disabled = busy;
      form.elements.service.readOnly = !!device?.enabled;
      codeInput.closest('label').hidden = !!device?.enabled;
      codeInput.required = !device?.enabled;
      enable.textContent = device?.enabled ? 'Save reminder settings' : 'Enable phone reminders';
    }
    async function request(config, path, method, body) {
      const response = await fetch(config.service + path, {
        method, headers: { Authorization: 'Bearer ' + config.token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000), redirect: 'error'
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'The reminder service did not respond.');
      return data;
    }
    function payload(config, subscription) {
      return { ...snapshot(), lead: config.lead, subscription: subscription.toJSON() };
    }
    function sync() {
      if (!device?.enabled || !navigator.onLine || !supported || busy) return queue;
      const config = device;
      const data = snapshot();
      const key = JSON.stringify([config.token, config.lead, data]);
      if (key === lastSynced || key === latest) return queue;
      latest = key;
      queue = queue.then(async () => {
        if (key !== latest || device !== config) return;
        const sub = await registration?.pushManager.getSubscription();
        if (!sub) {
          syncProblem = 'Phone subscription expired. Turn reminders off and enable them again.';
          status(syncProblem);
          return;
        }
        await request(config, '/device', 'PUT', { ...data, lead: config.lead, subscription: sub.toJSON() });
        lastSynced = key;
        syncProblem = '';
        status('Reminders are on and synced.');
      }).catch(() => {
        syncProblem = 'Reminder sync is pending. Open the app online to update it.';
        status(syncProblem);
      }).finally(() => { if (latest === key) latest = ''; });
      return queue;
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !supported) return;
      const lead = Number(form.elements.lead.value);
      const code = codeInput.value.trim();
      const service = form.elements.service.value.trim().replace(/\/$/, '');
      let url;
      try { url = new URL(service); } catch { status('Enter the deployed HTTPS reminder service URL.'); return; }
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || !Number.isInteger(lead) || lead < 5 || lead > 120) {
        status('Enter an HTTPS service address and a lead time from 5 to 120 minutes.'); return;
      }
      if (!registration) { status('The app is still getting ready. Try again in a moment.'); return; }
      busy = true; refresh();
      try {
        // Ask inside the click gesture so Home Screen web apps can show the prompt.
        if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') throw Error('Allow notifications in your phone’s settings, then try again.');
        await queue;
        const token = device?.token ?? Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
        const config = { service, token, lead, enabled: !!device?.enabled };
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          const { key } = await request(config, '/key', 'GET');
          const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4)), char => char.charCodeAt(0));
          subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
        }
        const data = payload(config, subscription);
        // Save the device token before transmitting so a retried setup uses the same device.
        if (!device?.enabled) persist(config);
        const result = await request(config, '/device', 'PUT', { ...data, code });
        if (!result.enabled) throw Error('The reminder service could not enable this phone.');
        persist({ ...config, enabled: true });
        lastSynced = JSON.stringify([token, lead, { plan: data.plan, zone: data.zone, logged: data.logged }]);
        codeInput.value = '';
        status('Reminders are on. Send a test to check this phone.');
        toast('Phone reminders enabled.');
      } catch (error) { status(error.message || 'The reminder service could not be reached.'); }
      finally { busy = false; refresh(); sync(); }
    });

    testButton.addEventListener('click', async () => {
      if (busy || !device?.enabled) return;
      busy = true; refresh();
      try { await request(device, '/test', 'POST'); status('Test sent. Check your phone’s notifications.'); }
      catch (error) { status(error.message); }
      finally { busy = false; refresh(); sync(); }
    });
    disableButton.addEventListener('click', async () => {
      if (busy || !device?.enabled) return;
      busy = true; refresh();
      try {
        await queue;
        await request(device, '/device', 'DELETE');
        persist(null); lastSynced = '';
        const subscription = await registration?.pushManager.getSubscription();
        await subscription?.unsubscribe().catch(() => {});
        status('Reminders are off.');
      } catch (error) { status(error.message); }
      finally { busy = false; refresh(); }
    });
    dialog.querySelector('[data-reminder-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { codeInput.value = ''; });
    if (supported) navigator.serviceWorker.ready.then(() => sync());
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    return {
      sync,
      open() {
        form.elements.service.value = device?.service || '';
        form.elements.lead.value = device?.lead ?? defaultLead;
        status(!supported ? 'This browser cannot receive push notifications. On iPhone, open Gym Companion from your Home Screen.' : device?.enabled ? syncProblem || 'Reminders are on.' : 'Connect the reminder service and allow notifications on this phone.');
        refresh(); dialog.showModal();
      }
    };
  }
  window.GymPhoneReminders = { mount };
})();
