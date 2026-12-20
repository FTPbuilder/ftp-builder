"use strict";
/* ============ Chrono EMOM en échelle (Défis) ============
   Chaque minute, l'exercice démarre au top : N reps à la minute 1, N+k à la minute 2… On récupère le reste de la minute
   et on tient le plus longtemps possible. Plein écran (#fsDlg), bips 3-2-1 + bip long au top, vibration, écran gardé allumé.
   Fin : minutes tenues, reps de la minute ratée, total ; enregistré dans S.emom et, au choix, ajouté au défi du même exercice. */
const Emom = (() => {
  const EX = ['Burpees', 'Pompes', 'Squats', 'Fentes'];
  const cfg = () => (S.emomCfg ||= { ex:'Burpees', s0:1, inc:1, prep:10 });
  const hist = () => (S.emom ||= []);
  const target = (c, m) => c.s0 + (m - 1)*c.inc;
  const cum = (c, n) => n*c.s0 + c.inc*n*(n - 1)/2; // somme des n premiers paliers
  const fmt = s => `${Math.floor(s/60)}:${pad(s % 60)}`;
  const best = ex => hist().filter(x => chNorm(x.ex) === chNorm(ex)).reduce((b, x) => !b || x.min > b.min || (x.min === b.min && x.tot > b.tot) ? x : b, null);
  const matchCh = ex => { const k = chKind({ name: ex, id: '' }); const l = activeChallenges().filter(c => c.unit === 'reps' && chKind(c) === k); return l.find(c => !c.noLink) || l[0] || null; };

  function card(){
    const c = cfg(), b = best(c.ex), last = hist().slice(-3).reverse();
    return { id:'emom', tint:'var(--bad)',
      head:() => `<div class="row between"><b>Chrono EMOM <span class="muted" style="font-weight:400">›</span></b><span class="num small">${b ? `record <b>${b.min} min</b> · ${b.tot} ${esc(c.ex.toLowerCase())}` : 'pas encore de record'}</span></div>
        <div class="tiny muted" style="margin:8px 0">Chaque minute, une rep de plus. Tiens le plus longtemps possible.</div>`,
      body:`<div class="seg" style="flex-wrap:wrap;margin:4px 0 10px">${EX.map(x => `<button type="button" data-emomex="${x}" class="${chNorm(x) === chNorm(c.ex) ? 'on' : ''}">${x}</button>`).join('')}</div>
        <div class="grid3 emomset"><div><label class="f" for="emS0">Minute 1</label><input type="number" inputmode="numeric" min="1" id="emS0" value="${c.s0}"></div>
          <div><label class="f" for="emInc">+ par minute</label><input type="number" inputmode="numeric" min="1" id="emInc" value="${c.inc}"></div>
          <div><label class="f" for="emPrep">Prépa (s)</label><input type="number" inputmode="numeric" min="0" id="emPrep" value="${c.prep}"></div></div>
        ${last.length ? `<div class="tiny muted" style="margin-top:10px">${last.map(x => `${fmtShort(x.date)} · ${esc(x.ex)} : <b style="color:var(--text)">${x.min} min</b>, ${x.tot} reps`).join('<br>')}</div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn primary" data-emomgo>▶ Lancer l'EMOM ${esc(c.ex.toLowerCase())}</button></div>` };
  }

  /* --- séance plein écran --- */
  let st = null, iv = null, ac = null, wl = null;
  const fs = () => document.getElementById('fsDlg');
  const beep = (f, d) => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch {} };
  const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
  const lock = async () => { try { wl = await navigator.wakeLock?.request('screen'); } catch {} };
  const unlock = () => { try { wl?.release(); } catch {} wl = null; };
  const el = id => fs().querySelector('#' + id);
  const elapsed = () => (performance.now() - st.t0 - st.paused)/1000;
  const R = 553; // périmètre du cercle (r = 88)

  function start(){
    const c = cfg(); readCfg();
    try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {}
    st = { c: { ...c }, t0: performance.now(), paused: 0, pAt: 0, run: true, lastMin: 0, lastBeep: '' };
    const d = fs();
    d.innerHTML = `<div class="emom"><div class="fshead"><h3>EMOM ${esc(c.ex.toLowerCase())} · +${c.inc}/min</h3><button type="button" data-fsclose aria-label="Fermer">×</button></div>
      <div class="emring" id="emRing"><svg viewBox="0 0 200 200"><circle class="tr" cx="100" cy="100" r="88"/><circle class="pg" id="emPg" cx="100" cy="100" r="88" stroke-dasharray="${R}"/></svg>
        <div class="emmid"><div class="muted small" id="emLab">Préparation</div><div class="embig num" id="emReps">${target(c, 1)}</div><div class="muted small">${esc(c.ex.toLowerCase())}</div><div class="emsec num" id="emSec"></div></div></div>
      <div class="grid3 emstats"><div><b class="num" id="emMin">0</b><span>minute</span></div><div><b class="num" id="emTot">0</b><span>faits</span></div><div><b class="num" id="emNext">${target(c, 2)}</b><span>minute suivante</span></div></div>
      <div class="row emctl"><button class="btn" id="emPause">Pause</button><button class="btn primary" id="emStop">J'ai craqué</button></div>
      <div id="emEnd" hidden></div></div>`;
    if (!d.open) d.showModal();
    el('emPause').onclick = pause; el('emStop').onclick = stop;
    lock(); clearInterval(iv); iv = setInterval(tick, 100); tick();
  }
  function tick(){
    if (!st?.run) return;
    const c = st.c, e = elapsed(), ring = el('emRing'); if (!ring) return;
    let left, m;
    if (e < c.prep) {
      m = 0; left = Math.ceil(c.prep - e);
      el('emLab').textContent = 'Préparation'; el('emReps').textContent = target(c, 1);
      el('emPg').style.strokeDashoffset = R*(1 - (c.prep - e)/c.prep); ring.className = 'emring rest';
    } else {
      const w = e - c.prep, into = w % 60; m = Math.floor(w/60) + 1; left = Math.ceil(60 - into);
      if (m !== st.lastMin) { st.lastMin = m; beep(1320, .6); buzz(300); ring.classList.remove('go'); void ring.offsetWidth; }
      el('emLab').textContent = `Minute ${m}`; el('emReps').textContent = target(c, m);
      el('emPg').style.strokeDashoffset = R*(into/60); ring.classList.add('go'); ring.classList.remove('rest');
      el('emMin').textContent = m; el('emTot').textContent = cum(c, m - 1); el('emNext').textContent = target(c, m + 1);
    }
    el('emSec').textContent = fmt(left);
    const k = m + ':' + left; if (left <= 3 && left >= 1 && st.lastBeep !== k) { st.lastBeep = k; beep(880, .15); buzz(80); }
  }
  function pause(){
    if (!st) return;
    if (st.run) { st.run = false; st.pAt = performance.now(); el('emPause').textContent = 'Reprendre'; el('emLab').textContent = 'En pause'; unlock(); }
    else { st.paused += performance.now() - st.pAt; st.run = true; el('emPause').textContent = 'Pause'; lock(); tick(); }
  }
  function stop(){
    if (!st) return; clearInterval(iv); unlock();
    const c = st.c, done = Math.max(0, st.lastMin - 1); st.run = false; st.done = done;
    const ch = matchCh(c.ex);
    el('emRing').className = 'emring'; el('emLab').textContent = 'Terminé'; el('emSec').textContent = '';
    fs().querySelector('.emctl').hidden = true; fs().querySelector('.emstats').hidden = true; el('emRing').hidden = true;
    const box = el('emEnd'); box.hidden = false;
    box.innerHTML = `<h2>${done} minute${done > 1 ? 's' : ''} tenue${done > 1 ? 's' : ''}</h2>
      <p class="small muted" style="margin:2px 0 8px">${done ? `Dernier palier validé : ${target(c, done)} ${esc(c.ex.toLowerCase())}.` : 'Aucun palier complet : on remet ça.'}</p>
      ${done ? `<div class="embars">${Array.from({ length: done }, (_, i) => `<i style="height:${target(c, i + 1)/target(c, done)*100}%"></i>`).join('')}</div>` : ''}
      <label class="f" for="emPart">Reps faites pendant la minute ratée</label><input type="number" inputmode="numeric" min="0" id="emPart" value="0">
      <p class="emtotal">Total : <b class="num" id="emTotal">${cum(c, done)}</b> ${esc(c.ex.toLowerCase())}</p>
      ${ch ? `<label class="row" style="gap:8px;flex-wrap:nowrap;margin:8px 0"><input type="checkbox" id="emToCh" checked style="width:auto;min-height:0"><span class="small">Ajouter au défi « ${esc(ch.name)} »</span></label>` : ''}
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn primary" id="emSave">Enregistrer</button><button class="btn ghost" id="emAgain">Recommencer</button></div>`;
    const total = () => cum(c, done) + Math.max(0, Math.round(+el('emPart').value || 0));
    el('emPart').oninput = () => { el('emTotal').textContent = total(); };
    el('emAgain').onclick = start;
    el('emSave').onclick = () => {
      const tot = total(), prev = best(c.ex);
      if (tot > 0 || done > 0) hist().push({ ts: Date.now(), date: todayISO(), ex: c.ex, s0: c.s0, inc: c.inc, min: done, tot });
      const add = ch && tot > 0 && el('emToCh')?.checked;
      save(); st = null; fs().close();
      if (add) chAdd(ch.id, tot); else render();
      toast(prev && (done > prev.min || (done === prev.min && tot > prev.tot)) ? `Nouveau record : ${done} min 🔥` : `EMOM enregistré : ${done} min, ${tot} reps 💪`);
    };
  }
  function readCfg(){
    const c = cfg(), n = (id, min, d) => { const v = Math.round(+document.getElementById(id)?.value); return Number.isFinite(v) && v >= min ? v : d; };
    if (document.getElementById('emS0')) { c.s0 = n('emS0', 1, c.s0); c.inc = n('emInc', 1, c.inc); c.prep = Math.min(n('emPrep', 0, c.prep), 120); save(); }
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-emomgo]')) { start(); return; }
    const x = e.target.closest('[data-emomex]'); if (x) { readCfg(); cfg().ex = x.dataset.emomex; save(); render(); }
  });
  document.addEventListener('change', e => { if (/^em(S0|Inc|Prep)$/.test(e.target.id) && !e.target.closest('#fsDlg')) readCfg(); });
  document.getElementById('fsDlg')?.addEventListener('close', () => { if (fs().querySelector('.emom') || st) { clearInterval(iv); unlock(); st = null; } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st?.run) lock(); });
  return { card, target, cum };
})();
