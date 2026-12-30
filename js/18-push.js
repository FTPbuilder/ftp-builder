"use strict";
/* ============ Notifications push ============
   Facultatives, par appareil : demandes d'amis, invitations, dépassement et objectif atteint dans un défi partagé.
   La base prépare les messages (migration 20261231_push_notifications.sql), la fonction « push » les envoie, sw.js les affiche.
   iPhone : seulement si l'app est ajoutée à l'écran d'accueil (iOS 16.4 ou plus). */
const Push = (() => {
  let D = { loaded: false, busy: false, key: null, on: false, prefs: { social: true, ranking: true }, err: false }, forUser = null;
  const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const LATER = 'ftpb_push_later', later = () => { try { return !!localStorage.getItem(LATER); } catch (e) { return true; } };
  async function call(body){ const { data, error } = await Cloud.sb.functions.invoke('push', { body }); if (error || data?.error) throw new Error(data?.error || 'service injoignable'); return data; }
  const reg = async () => { const r = await navigator.serviceWorker.getRegistration(); return r?.active ? r : Promise.race([navigator.serviceWorker.ready, new Promise((_, ko) => setTimeout(() => ko(new Error('recharge l\'app puis réessaie')), 8000))]); };
  const current = async () => supported() && (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null;
  async function load(){
    if (!Cloud.user || !supported() || D.busy) return; D.busy = true; const u = Cloud.user.id;
    try { const s = await current(), r = await call({ action: 'status', endpoint: s?.endpoint }); if (Cloud.user?.id !== u) return;
      D = { ...D, loaded: true, err: false, key: r.key, prefs: r.prefs, on: !!s && r.on && Notification.permission === 'granted' }; forUser = u; }
    catch (e) { D.err = true; console.warn('push', e); } finally { D.busy = false; }
    if ((TAB === 'profile' || (TAB === 'today' && TODAY_PANE === 'defis')) && !dlg.open && !document.activeElement?.matches?.('input, select, textarea')) render();
  }
  const bytes = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function enable(){
    // l'autorisation se demande tout de suite après le toucher, sinon l'iPhone la refuse
    const p = await Notification.requestPermission(); if (p !== 'granted') { render(); return toast(p === 'denied' ? 'Notifications refusées : change-le dans les réglages du téléphone' : 'Notifications non activées'); }
    try { const r = await reg(); if (!D.key) D.key = (await call({ action: 'status' })).key;
      let s = await r.pushManager.getSubscription();
      if (s && s.options?.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(bytes(D.key))) { await s.unsubscribe(); s = null; }
      s ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(D.key) });
      const j = s.toJSON(); await call({ action: 'subscribe', endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
      D.on = true; D.loaded = true; forUser = Cloud.user?.id; toast('Notifications activées 🔔'); }
    catch (e) { toast('Notifications : ' + (e?.message || e)); }
    render();
  }
  async function disable(quiet){
    try { const s = await current(); if (s) { try { await call({ action: 'unsubscribe', endpoint: s.endpoint }); } finally { await s.unsubscribe(); } } D.on = false; if (!quiet) toast('Notifications coupées sur cet appareil'); }
    catch (e) { console.warn('push', e); if (!quiet) toast('Notifications : ' + (e?.message || e)); }
    if (!quiet) render();
  }
  const fresh = () => { if (Cloud.user && forUser !== Cloud.user.id) { D.loaded = false; D.on = false; } if (Cloud.user && !D.loaded && !D.err) load(); };
  function settingsHTML(){
    if (!Cloud.user) return '';
    const card = x => `<div class="card" id="pushCard"><h2>Notifications</h2>${x}</div>`;
    if (!supported()) return card(`<p class="small muted" style="margin:0">${ios() && !installed() ? "Sur iPhone, ajoute d'abord l'app à l'écran d'accueil : dans Safari, <b>Partager</b> › <b>Sur l'écran d'accueil</b>. Ouvre-la ensuite depuis son icône et reviens ici (iOS 16.4 ou plus)." : 'Ce navigateur ne prend pas en charge les notifications.'}</p>`);
    fresh();
    if (Notification.permission === 'denied') return card(`<p class="small muted" style="margin:0">Bloquées sur cet appareil. Autorise FTP Builder dans les réglages de notifications du téléphone ou du navigateur, puis reviens ici.</p>`);
    if (D.err) return card(`<p class="small muted" style="margin:0 0 8px">Service injoignable pour l'instant.</p><button class="btn sm" data-push="retry">Réessayer</button>`);
    if (!D.loaded) return card(`<p class="small muted" style="margin:0">Chargement…</p>`);
    if (!D.on) return card(`<p class="small muted" style="margin:0 0 10px">Invitations, demandes d'amis, et quand un ami te double dans un défi.</p><button class="btn primary" data-push="on">Activer sur cet appareil</button>`);
    const box = (k, l, s) => `<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" data-pushpref="${k}" ${D.prefs[k] ? 'checked' : ''} style="width:auto;min-height:0"><span class="small">${l}<span class="tiny muted" style="display:block">${s}</span></span></label>`;
    return card(`${box('social', "Amis et invitations", "Demande d'ami, invitation à un défi, ami qui rejoint le tien")}${box('ranking', 'Classement des défis', 'Un ami te double ou atteint son objectif, entre 8 h et 22 h')}
      <div class="row" style="margin-top:10px"><button class="btn sm" data-push="test">Envoyer un test</button><button class="btn sm ghost" data-push="off">Désactiver ici</button></div>`);
  }
  // proposition discrète dans « Défis partagés », tant que rien n'est choisi
  function nudgeHTML(){
    if (!Cloud.user || later() || !(supported() || (ios() && !installed()))) return '';
    if (supported()) { fresh(); if (!D.loaded || D.on || Notification.permission === 'denied') return ''; }
    return `<div class="card" id="pushNudge"><b>🔔 Être prévenu quand un ami te double ?</b><div class="row" style="margin-top:10px"><button class="btn sm primary" data-push="${supported() ? 'on' : 'how'}">${supported() ? 'Activer les notifications' : 'Comment faire'}</button><button class="btn sm ghost" data-push="later">Non merci</button></div></div>`;
  }
  function open(target){ TAB = 'today'; TODAY_PANE = 'defis'; Social.show(target === 'friends' ? 'friends' : 'chals'); if (dlg.open) closeDlg(); if (S.profile) { render(); window.scrollTo(0, 0); } if (Cloud.user) Social.load().then(() => render()); }
  document.addEventListener('click', async e => { const b = e.target.closest('[data-push]'); if (!b || b.disabled) return; const a = b.dataset.push;
    if (a === 'retry') { D.err = false; return render(); }
    if (a === 'later') { try { localStorage.setItem(LATER, '1'); } catch (x) {} return render(); }
    if (a === 'how') { PROFILE_PANE = 'settings'; TAB = 'profile'; render(); return $('#pushCard')?.scrollIntoView({ block: 'center' }); }
    b.disabled = true;
    if (a === 'on') await enable(); else if (a === 'off') await disable();
    else if (a === 'test') { try { const r = await call({ action: 'test' }); toast(r.sent ? 'Test envoyé : il arrive dans quelques secondes' : "Le test n'est pas parti : désactive puis réactive"); } catch (x) { toast('Notifications : ' + x.message); } }
    b.disabled = false; });
  document.addEventListener('change', async e => { const k = e.target.dataset?.pushpref; if (!k) return; const old = { ...D.prefs }; D.prefs = { ...D.prefs, [k]: e.target.checked };
    try { await call({ action: 'prefs', ...D.prefs }); toast('Réglage enregistré'); } catch (x) { D.prefs = old; render(); toast('Notifications : ' + x.message); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open) open(e.data.open); });
  // ouverture depuis une notification, app fermée
  function boot(){ const t = new URLSearchParams(location.search).get('notif'); if (!t) return; history.replaceState(null, '', location.pathname + location.hash); if (S.profile) open(t); }
  return { settingsHTML, nudgeHTML, disable, boot, open, load, get data(){ return D; } };
})();
