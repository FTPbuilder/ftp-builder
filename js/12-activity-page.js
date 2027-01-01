"use strict";
// FTP Builder · page d'une activité, ouverte depuis le Fil : l'affiche (même DA), nom, amis, musique, puis toute la fiche de la séance.
// Elle habille la fiche habituelle (#dlg) en plein écran : graphiques, ressenti, recomposition et comparaison marchent à l'identique.
const ActPage = (() => {
  let K = null, edit = false; // activité ouverte, nom en cours de saisie
  const cur = () => K && Feed.find(K);
  function open(key){ const x = Feed.find(key); if (!x) return; K = key; edit = false; dayItems(x.date).find(i => i.key === key)?.open(); dress(key); dlgBody.scrollTop = 0; }
  // fiche reconstruite (ouverture, retour de « Modifier », du ressenti…) : on remet l'affiche au-dessus
  function dress(key){
    if (!K || key !== K || dlgBody.querySelector('.ppost')) return; const x = cur(); if (!x) return;
    dlg.classList.add('page'); const back = dlgBody.querySelector('.x'), rest = document.createElement('div'); rest.className = 'pinfo';
    back.textContent = '‹'; back.setAttribute('aria-label', 'Retour au fil'); dlgBody.querySelector('h2')?.remove();
    while (back.nextSibling) rest.append(back.nextSibling);
    const top = document.createElement('div'), mine = document.createElement('div'); top.id = 'pTop'; mine.className = 'pmine'; mine.innerHTML = '<div id="pName"></div><div id="pTags"></div><div id="pMusic"></div>';
    rest.querySelectorAll('.kpi').forEach(k => { if (k.querySelector('.v')?.textContent.trim() === '—') k.remove(); }); // mesures absentes
    back.after(top, mine, rest); poster(); name(); tags(); music();
    if (!Social.data.loaded && Cloud.user) Promise.resolve(Social.load()).then(() => { if (K === key) tags(); }).catch(() => {});
  }
  function poster(){ const el = $('#pTop'), x = cur(); if (!el || !x) return; el.innerHTML = Feed.page(x); Feed.fit(); Feed.watch(el); }
  const head = () => { const h = $('#pTop .fhead'), x = cur(); if (!h || !x) return; const d = document.createElement('div'); d.innerHTML = Feed.page(x); h.innerHTML = d.querySelector('.fhead').innerHTML; }; // sans relancer la carte
  function name(){ const el = $('#pName'), x = cur(); if (!el || !x) return;
    el.innerHTML = edit ? `<h3>Nom</h3><form class="pline" data-pform="name"><input id="pNameI" maxlength="80" aria-label="Nom de l'activité" value="${esc(Feed.title(x))}" placeholder="${esc(Feed.origTitle(x))}"><button class="pbtn">OK</button></form><p class="tiny muted">Laisse vide pour reprendre le nom d'origine.</p>`
      : '<button type="button" class="pbtn alt" data-pact="name">Modifier le nom</button>'; }
  const friends = () => { const D = Social.data, me = Cloud.user?.id; return !me ? [] : D.friends.filter(f => f.status === 'accepted').map(f => f.a === me ? f.b : f.a).map(id => ({ id, n: D.members[id]?.display_name || 'Membre' })); };
  function tags(){ const el = $('#pTags'), x = cur(); if (!el || !x) return; const on = Feed.meta(x).tags || [], L = [...friends()]; for (const t of on) if (!L.some(f => f.id === t.id)) L.push(t); // ancien ami : encore retirable
    el.innerHTML = L.length ? `<h3>Avec qui ?</h3><div class="pchips">${L.map(f => `<button type="button" data-ptag="${esc(f.id)}" aria-pressed="${on.some(t => t.id === f.id)}">${esc(f.n)}</button>`).join('')}</div>` : ''; }
  function music(){ const el = $('#pMusic'), x = cur(); if (!el || !x) return; const m = Music.parse(Feed.meta(x).music);
    el.innerHTML = '<h3>La bande-son</h3>' + (m ? `${Music.player(m)}<div class="pline"><a class="pbtn" href="${esc(m.open)}" target="_blank" rel="noopener">Ouvrir dans ${esc(m.app)}</a><button type="button" class="pbtn alt" data-pact="nomusic">Retirer</button></div>`
      : '<form class="pline" data-pform="music"><input id="pMusI" type="text" inputmode="url" autocomplete="off" aria-label="Lien du titre ou de la playlist" placeholder="Lien d\'un titre ou d\'une playlist"><button class="pbtn">Ajouter</button></form><p class="tiny muted">Spotify, Apple Music, Deezer, YouTube ou SoundCloud : Partager, puis Copier le lien.</p>'); }
  document.addEventListener('submit', e => { const f = e.target.closest('[data-pform]'); if (!f) return; e.preventDefault(); const x = cur(); if (!x) return;
    if (f.dataset.pform === 'name') { const v = $('#pNameI').value.trim(); Feed.setMeta(x, { name: v && v !== Feed.origTitle(x) ? v : null }); edit = false; name(); head(); toast('Nom enregistré'); return; }
    const t = $('#pMusI').value; if (!t.trim()) return; if (!Music.parse(t)) return toast(Music.why(t)); Feed.setMeta(x, { music: Music.parse(t).open }); music(); head(); });
  document.addEventListener('click', e => { const x = K && e.target.closest('[data-pact],[data-ptag]') && cur(); if (!x) return; const a = e.target.closest('[data-pact]')?.dataset.pact, t = e.target.closest('[data-ptag]');
    if (a === 'name') { edit = true; name(); $('#pNameI').select(); } else if (a === 'nomusic') { Feed.setMeta(x, { music: null }); music(); head(); }
    else if (t) { const on = Feed.meta(x).tags || [], id = t.dataset.ptag; Feed.setMeta(x, { tags: on.some(f => f.id === id) ? on.filter(f => f.id !== id) : [...on, { id, n: t.textContent }] }); tags(); head(); } });
  // fermeture : de la page, retour au fil ; d'une fenêtre ouverte depuis la page (modifier, ressenti…), retour à la page
  dlg.addEventListener('close', () => { if (!K || dlg.open) return; const key = K;
    if (dlg.classList.contains('page') || TAB !== 'feed' || !cur()) { K = null; if (dlg.classList.contains('page')) { dlg.classList.remove('page'); dlgBody.innerHTML = ''; if (TAB === 'feed') { const y = scrollY; render(); scrollTo(0, y); } } return; } // vide la page : la musique s'arrête
    open(key); });
  return { open, dress, get key(){ return K; } };
})();
