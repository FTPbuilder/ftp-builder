"use strict";
/* ============ Mon club de triathlon (Profil) ============
   Recherche en direct dans le registre officiel des associations (API Recherche d'entreprises, données Sirene, licence ouverte) ; saisie à la main sinon.
   L'annuaire de la FFTRI n'est pas recopié : son contenu demande l'accord de la fédération.
   Le club n'est montré à personne ; « visible » permet seulement aux membres du même club, visibles eux aussi, de se trouver. */
const Club = (() => {
  const API = 'https://recherche-entreprises.api.gouv.fr/search', FFTRI = 'https://www.fftri.com/annuaires/les-clubs-fftri/?vue=liste';
  let D = { uid: null, loaded: false, busy: false, err: false, me: null, mates: [] }, T = null, N = 0, R = [];
  const sb = () => Cloud.sb, small = /^(de|du|des|la|le|les|et|en|sur|sous|aux?)$/i;
  // « AS POISSY TRIATHLON » → « AS Poissy Triathlon »
  const nice = s => String(s || '').replace(/\s*\(.*\)\s*$/, '').split(' ').map((w, i) => small.test(w) && i ? w.toLowerCase() : w.length > 3 || small.test(w) ? w.toLowerCase().replace(/(^|[-'’.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : w).join(' ');
  async function load(){
    if (!Cloud.user || D.busy) return; const u = Cloud.user.id; D.busy = true;
    try { const { data, error } = await sb().from('member_clubs').select('club_key, name, city, visible').eq('user_id', u).maybeSingle(); if (error) throw error;
      let mates = []; if (data?.visible) { const r = await sb().rpc('club_mates'); if (r.error) throw r.error; mates = r.data || []; }
      if (Cloud.user?.id === u) D = { uid: u, loaded: true, err: false, me: data, mates }; }
    catch (e) { console.warn('club', e); D.err = true; D.uid = u; } finally { D.busy = false; }
    if (TAB === 'profile' && !PROFILE_PANE && !dlg.open && !document.activeElement?.matches?.('input, select, textarea')) render();
  }
  function cardHTML(){
    if (!Cloud.user) return '';
    if (D.uid !== Cloud.user.id) { D = { uid: null, loaded: false, busy: D.busy, err: false, me: null, mates: [] }; load(); }
    const c = D.me, card = x => `<div class="card" id="clubCard"><h2>Mon club</h2>${x}</div>`;
    if (D.err) return card(`<p class="small muted" style="margin:0 0 8px">Impossible de charger ton club pour l'instant.</p><button class="btn sm" data-club="retry">Réessayer</button>`);
    if (!D.loaded) return card('<p class="small muted" style="margin:0">Chargement…</p>');
    if (!c) return card(`<p class="small muted" style="margin:0 0 10px">Indique ton club de triathlon pour retrouver tes partenaires sur l'app.</p><button class="btn primary" data-club="pick">Choisir mon club</button>`);
    const row = m => `<div class="hist"><b style="flex:1;min-width:0">${esc(m.display_name)}</b>${m.rel === 'friend' ? '<span class="tiny muted">ami</span>' : m.rel === 'sent' ? '<span class="tiny muted">demande envoyée</span>' : `<button class="btn sm${m.rel === 'received' ? ' primary' : ''}" data-club="${m.rel === 'received' ? 'accept' : 'add'}" data-u="${m.user_id}">${m.rel === 'received' ? 'Accepter' : 'Ajouter'}</button>`}</div>`;
    return card(`<div class="row between" style="gap:8px;flex-wrap:nowrap"><div style="min-width:0"><b>${esc(c.name)}</b>${c.city ? `<div class="tiny muted">${esc(c.city)}</div>` : ''}</div><button class="btn sm ghost" data-club="pick" style="flex:0 0 auto">Changer</button></div>
      <label style="display:flex;gap:10px;margin-top:8px;align-items:center;min-height:44px"><input type="checkbox" id="clubVis" ${c.visible ? 'checked' : ''} style="width:auto;min-height:0"><span class="small">Apparaître dans la recherche des membres de mon club<span class="tiny muted" style="display:block">Ils voient ton pseudo, et tu vois le leur s'ils ont coché aussi.</span></span></label>
      ${c.visible ? `<h3 style="margin:12px 0 2px;font-size:14px">Dans mon club</h3>${D.mates.length ? D.mates.map(row).join('') : '<p class="small muted" style="margin:0">Personne d\'autre pour l\'instant.</p>'}` : ''}`);
  }
  async function find(q){
    const get = async t => { const r = await fetch(`${API}?${new URLSearchParams({ q: t, est_association: 'true', etat_administratif: 'A', minimal: 'true', include: 'siege', per_page: '10' })}`, { signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()).results || []; };
    let xs = await get(/tri/i.test(q) ? q : q + ' triathlon'); if (!xs.length && !/tri/i.test(q)) xs = await get(q); // club omnisports : son nom ne contient pas « triathlon »
    return xs.filter(x => /^\d{9}$/.test(x.siren) && !/^(ligue|comite|federation)\b/i.test(chNorm(x.nom_complet))).map(x => ({ siren: x.siren, name: nice(x.nom_raison_sociale || x.nom_complet).slice(0, 80), city: [nice(x.siege?.libelle_commune), x.siege?.departement && `(${x.siege.departement})`].filter(Boolean).join(' ').slice(0, 60) }));
  }
  function pickDlg(){
    R = []; openDlg(`<h2>Mon club</h2><label class="f" for="clubQ">Nom du club ou ville</label><input type="text" enterkeyhint="search" id="clubQ" autocomplete="off" maxlength="60" placeholder="ex. Issy, Poissy triathlon…">
      <div id="clubRes" aria-live="polite" style="margin-top:8px"><p class="small muted" style="margin:0">Tape au moins 3 lettres.</p></div>
      <details style="margin-top:14px"><summary class="small" style="cursor:pointer;min-height:32px">Mon club n'est pas dans la liste</summary>
        <label class="f" for="clubN">Nom exact</label><input type="text" id="clubN" maxlength="80"><label class="f" for="clubC">Ville (facultatif)</label><input type="text" id="clubC" maxlength="60">
        <p class="tiny muted" style="margin:6px 0 10px">Reprends l'orthographe de l'<a href="${FFTRI}" target="_blank" rel="noopener">annuaire FFTRI</a> : tes partenaires te trouveront plus facilement.</p><button class="btn" data-club="manual">Enregistrer ce club</button></details>
      ${D.me ? '<div class="row" style="margin-top:14px"><button class="btn sm ghost danger" data-club="remove">Ne plus indiquer de club</button></div>' : ''}
      <p class="tiny muted" style="margin:14px 0 0">Source : registre Sirene (Insee), licence ouverte.</p>`);
    $('#clubQ').oninput = () => { clearTimeout(T); const q = $('#clubQ').value.trim(); N++; if (q.length < 3) { $('#clubRes').innerHTML = '<p class="small muted" style="margin:0">Tape au moins 3 lettres.</p>'; return; } T = setTimeout(() => search(q), 450); };
    $('#clubQ').focus();
  }
  async function search(q){
    const n = ++N, box = () => n === N ? $('#clubRes') : null; if (box()) box().innerHTML = '<p class="small muted" style="margin:0">Recherche…</p>';
    const [a, b] = await Promise.allSettled([sb().rpc('club_suggest', { q }).then(r => r.error ? [] : r.data || []), find(q)]); if (!box()) return;
    const own = a.status === 'fulfilled' ? a.value.map(x => ({ key: x.club_key, name: x.name, city: x.city, n: x.n })) : [], reg = b.status === 'fulfilled' ? b.value : [];
    R = [...own, ...reg.filter(x => !own.some(o => o.key === 'siren:' + x.siren))];
    box().innerHTML = R.map((x, i) => `<button type="button" class="btn" data-club="choose" data-i="${i}" style="display:block;width:100%;text-align:left;margin-top:6px;white-space:normal"><b>${esc(x.name)}</b><span class="tiny muted" style="display:block">${[x.city && esc(x.city), x.n && `${x.n} membre${x.n > 1 ? 's' : ''} sur l'app`].filter(Boolean).join(' · ')}</span></button>`).join('')
      + (b.status === 'rejected' ? '<p class="small muted" style="margin:8px 0 0">Le registre ne répond pas : réessaie, ou saisis ton club plus bas.</p>' : R.length ? '' : '<p class="small muted" style="margin:0">Aucun club trouvé : essaie la ville, ou saisis-le plus bas.</p>');
  }
  async function set(p){ const visible = D.me?.visible === true, r = p.key ? await sb().rpc('club_join', { p_key: p.key, p_visible: visible }) : await sb().rpc('club_set', { p_siren: p.siren || null, p_name: p.name, p_city: p.city || null, p_visible: visible });
    if (r.error) throw r.error; closeDlg(); await load(); render(); toast('Club enregistré'); }
  document.addEventListener('click', async e => { const b = e.target.closest('[data-club]'); if (!b || b.disabled) return; const a = b.dataset.club, u = b.dataset.u;
    if (a === 'pick') return pickDlg(); if (a === 'retry') { D.err = false; D.loaded = false; render(); return load(); }
    b.disabled = true;
    try {
      if (a === 'choose') await set(R[+b.dataset.i]);
      else if (a === 'manual') { const name = $('#clubN').value.trim(); if (name.length < 2) toast('Indique le nom du club'); else await set({ name, city: $('#clubC').value.trim() }); }
      else if (a === 'remove') { const { error } = await sb().from('member_clubs').delete().eq('user_id', Cloud.user.id); if (error) throw error; closeDlg(); await load(); render(); toast('Club retiré'); }
      else { const r = a === 'add' ? await sb().from('friendships').insert({ a: Cloud.user.id, b: u }) : await sb().from('friendships').update({ status: 'accepted' }).eq('a', u).eq('b', Cloud.user.id);
        if (r.error) throw r.error; await Promise.all([load(), Social.load()]); render(); toast(a === 'add' ? "Demande d'ami envoyée" : 'Vous êtes amis 🤝'); }
    } catch (x) { toast('Club : ' + (x?.message || x)); }
    b.disabled = false; });
  document.addEventListener('change', async e => { if (e.target.id !== 'clubVis') return; const v = e.target.checked, { error } = await sb().from('member_clubs').update({ visible: v }).eq('user_id', Cloud.user.id);
    if (error) { e.target.checked = !v; return toast('Club : ' + error.message); } e.target.blur(); await load(); render(); toast(v ? 'Les membres de ton club peuvent te trouver' : "Tu n'apparais plus auprès de ton club"); });
  return { cardHTML, load, nice, get data(){ return D; } };
})();

/* ============ Boîte à idées (Profil) : le membre écrit et suit ses idées, l'admin les lit dans 📮 ============ */
const Ideas = (() => {
  const ST = { nouveau: ['📬', 'Reçue'], prevu: ['🛠️', 'Prévue'], fait: ['✅', 'En ligne'], refuse: ['✖️', 'Non retenue'] };
  const cardHTML = () => Cloud.user ? `<button class="card set-btn" data-idea="open" style="width:100%"><span class="set-ic" aria-hidden="true" style="font-size:22px">💡</span><span style="flex:1;min-width:0;text-align:left"><b>Boîte à idées</b><span class="tiny muted" style="display:block">Une envie, un bug, une amélioration ? Écris-moi</span></span><span class="muted" aria-hidden="true">›</span></button>` : '';
  let draft = '';
  async function open(){
    openDlg(`<h2>Boîte à idées</h2><p class="small muted" style="margin:0 0 8px">Ton idée m'arrive directement, avec ton prénom.</p>
      <label class="f" for="ideaT">Ton idée</label><textarea id="ideaT" rows="5" maxlength="1500" placeholder="Ce qui manque, ce qui te gêne, ce que tu aimerais…" style="width:100%;font-size:16px">${esc(draft)}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-idea="send">Envoyer</button></div><div id="ideaMine"></div>`);
    $('#ideaT').oninput = e => { draft = e.target.value; };
    const { data } = await Cloud.sb.from('ideas').select('id, at, body, status').eq('user_id', Cloud.user.id).order('at', { ascending: false }).limit(20);
    const box = $('#ideaMine'); if (box && data?.length) box.innerHTML = `<h3 style="margin:18px 0 4px">Mes idées</h3>${data.map(x => `<div class="hist" style="align-items:flex-start"><div style="flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere" class="small">${esc(x.body)}</div><span class="tiny" style="white-space:nowrap">${(ST[x.status] || ST.nouveau).join(' ')}</span></div>`).join('')}`;
  }
  async function send(b){
    const body = ($('#ideaT')?.value || '').trim(); if (body.length < 5) return toast('Écris quelques mots de plus');
    b.disabled = true; const { error } = await Cloud.sb.from('ideas').insert({ body, who: (S.profile?.name || '').trim().slice(0, 60) || null, app_version: APP_VERSION });
    if (error) { b.disabled = false; return toast(error.code === '42501' ? "Déjà 10 idées aujourd'hui : garde celle-ci pour demain 😉" : 'Envoi impossible : ' + error.message); }
    draft = ''; closeDlg(); toast('Idée envoyée, merci ! 💡'); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-idea]'); if (!b || b.disabled) return; if (b.dataset.idea === 'open') open(); else if (b.dataset.idea === 'send') send(b); });
  /* côté admin */
  const text = x => `Idée pour FTP Builder (v${x.app_version || '?'}, n° ${x.id}) de ${x.who || 'un membre'} : « ${x.body} »`;
  function adminHTML(L){
    const card = x => `<div class="card gr-req"><div class="row between" style="gap:8px"><b>${esc(x.who || 'Membre')}</b><span class="tiny muted">${fmtShort(String(x.at).slice(0, 10))}${x.app_version ? ' · v' + esc(x.app_version) : ''} · ${(ST[x.status] || ST.nouveau).join(' ')}</span></div>
      <div class="small" style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4px">${esc(x.body)}</div>
      <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-req="ideacopy" data-iid="${x.id}">📋 Copier pour Claude</button>${Object.entries(ST).filter(([k]) => k !== x.status && k !== 'nouveau').map(([k, s]) => `<button class="btn sm ghost" data-req="ideaset" data-s="${k}" data-iid="${x.id}">${s.join(' ')}</button>`).join('')}</div></div>`;
    const nw = L.filter(x => x.status === 'nouveau'), old = L.filter(x => x.status !== 'nouveau');
    return `<p class="small muted">Le membre voit le statut que tu choisis.</p><div class="row" style="gap:8px;margin:8px 0"><button class="btn sm ghost" data-req="reload">↻ Actualiser</button></div>` + (nw.length ? nw.map(card).join('') : '<div class="card"><p class="small muted" style="margin:0">Aucune nouvelle idée 📭</p></div>') + (old.length ? `<h3 style="margin:16px 0 6px">Traitées</h3>${old.map(card).join('')}` : '');
  }
  return { cardHTML, open, adminHTML, text, ST };
})();
