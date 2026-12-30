"use strict";
// FTP Builder · explications des chiffres, défis
/* ============ explications des chiffres ============ */
const lastLoad = () => { const L = loadSeries(); return L[L.length-1] || null; };
const scale = (rows, v) => `<div class="infoscale">${rows.map(([lo,hi,lab,txt]) => `<div class="${v!=null && v>=lo && v<hi ? 'on':''}"><b>${lab}</b><span>${txt}</span></div>`).join('')}</div>`;
const INFO = {
  periodisation: () => ({ t:'La méthode du plan vélo', body:`<p><b>Périodisation par blocs de 4 semaines</b> : 3 semaines de charge progressive puis 1 semaine allégée (schéma 3:1). L'adaptation se fait pendant la récupération, pas pendant l'effort.</p>
      <p><b>Progression des intensités</b> : Base (sweet spot 88–94 % FTP, force en cadence basse) → Build 1 (seuil 95–105 %) → Build 2 (seuil + VO2max) → Peak / Spécifique, puis affûtage d'une semaine avant le test final ou la course. Dans chaque bloc, la même famille de séance s'allonge ou se durcit d'une semaine à l'autre (surcharge progressive).</p>
      <p><b>Mesure</b> : zones de Coggan en % de FTP, test rampe (FTP = 75 % de la meilleure minute) ou 20 min (95 %), retest toutes les ~6 semaines pour recaler les watts. Charge en TSS ; fitness (CTL, 42 j) et fatigue (ATL, 7 j) selon le modèle impulsion-réponse de Banister.</p>
      <p><b>Ce que dit la recherche, honnêtement</b> : le sweet spot est très rentable quand le temps est compté (≈ 6–8 h / semaine), mais beaucoup d'études sur des athlètes d'endurance favorisent une répartition <b>polarisée</b> (≈ 80 % facile, 20 % dur). Le plan s'en rapproche avec 2–3 séances clés par semaine, le reste en endurance facile. En mode triathlon, les sorties longues et les blocs nat / course augmentent la part facile.</p>
      <p class="muted">Aucun plan ne garantit un résultat : les tests disent si la trajectoire tient.</p>` }),
  ctl: () => { const l = lastLoad(); const v = l ? Math.round(l.ctl) : null;
    const L = loadSeries(); const w = L.length > 7 ? Math.round(l.ctl - L[L.length-8].ctl) : null;
    return { t:'Fitness (CTL)', body:`<p>Ton <b>niveau d'entraînement de fond</b> : la moyenne de ta charge quotidienne sur les <b>42 derniers jours</b> (6 semaines). Plus il monte, plus ton corps est habitué à encaisser du travail. C'est lui qui porte la progression de ta FTP.</p>
      <p>Chaque séance donne un score de charge (TSS : 1 h pile à ta FTP = 100). Le CTL lisse ces scores sur 6 semaines.</p>
      ${scale([[0,30,'< 30','Reprise, base légère'],[30,50,'30 – 50','Pratiquant régulier'],[50,70,'50 – 70','Bien entraîné'],[70,999,'> 70','Très chargé (triathlète en préparation)']], v)}
      <p><b>Toi : ${v ?? '—'}</b>${w!=null?` · ${w>=0?'+':''}${w} sur 7 jours`:''}. Une hausse de <b>+3 à +6 par semaine</b> est productive et tenable ; au-delà de +8, le risque de fatigue ou de blessure grimpe.</p>` }; },
  atl: () => { const l = lastLoad(); const v = l ? Math.round(l.atl) : null;
    return { t:'Fatigue (ATL)', body:`<p>Ta <b>charge récente</b> : la même moyenne que le CTL mais sur <b>7 jours</b> seulement. Elle réagit vite : une grosse séance la fait bondir, deux jours de repos la font redescendre.</p>
      <p>On la compare toujours au CTL : si la fatigue dépasse nettement la fitness, tu es en train de charger (normal en bloc dur) ; si elle passe en dessous, tu récupères.</p>
      <p><b>Toi : ${v ?? '—'}</b>${l?` (fitness ${Math.round(l.ctl)})`:''}. ${l ? (l.atl > l.ctl + 10 ? 'Tu charges en ce moment : surveille le sommeil et les jambes.' : l.atl < l.ctl - 10 ? 'Charge récente faible : tu es en phase de récupération.' : 'Charge récente équilibrée avec ton niveau de fond.') : ''}</p>` }; },
  tsb: () => { const l = lastLoad(); const v = l ? Math.round(l.tsb) : null;
    return { t:'Forme (TSB)', body:`<p><b>Forme = Fitness − Fatigue</b> (CTL − ATL, valeurs de la veille). C'est ta « fraîcheur » du jour : positif, tu es reposé ; négatif, tu portes de la fatigue d'entraînement.</p>
      ${scale([[-999,-30,'< −30','Fatigue élevée : risque de surmenage, lève le pied'],[-30,-10,'−30 à −10','Zone de travail : fatigue productive, c’est là que tu progresses'],[-10,5,'−10 à +5','Neutre : séances normales'],[5,25,'+5 à +25','Frais : idéal pour un test FTP ou une course'],[25,999,'> +25','Très frais : si ça dure, tu perds en forme']], v)}
      <p><b>Toi : ${v ?? '—'}</b>. ${v==null?'':v>=5?'Bon moment pour un test ou une séance qualitative.':v>=-10?'Rien à signaler, suis le plan.':v>=-30?'Normal en plein bloc ; les semaines allégées sont là pour remonter.':'Allège : passe la prochaine séance clé en endurance.'}</p>` }; },
  loadchart: () => ({ t:'Le graphique forme & fatigue', body:`<p><span style="color:var(--z2)">■</span> <b>Fitness</b> (CTL, 6 semaines) : la courbe lente, ton niveau de fond. Tu veux qu'elle monte doucement jusqu'à mars.</p>
      <p><span style="color:var(--z5)">■</span> <b>Fatigue</b> (ATL, 7 jours) : la courbe nerveuse, elle suit tes séances de la semaine.</p>
      <p><span style="color:var(--z3)">■</span> <b>Forme</b> (TSB) : l'écart entre les deux. Elle plonge pendant les blocs et remonte pendant les semaines allégées : c'est le rythme voulu par le plan.</p>
      <p class="muted small">Ta fitness de départ (${S.profile?.ctl0 ?? 40}) vient du questionnaire ; elle s'affine au fil des séances importées.</p>` }),
  ftp: () => { const f = ftp(), w = S.profile.weightKg;
    return { t:'FTP', body:`<p>La <b>Functional Threshold Power</b> : la puissance que tu peux tenir environ <b>1 heure</b> à fond. C'est la référence de toutes tes zones : chaque séance est exprimée en % de ta FTP, puis convertie en watts.</p>
      <p>Elle ne change qu'après un <b>test</b> (20 min × 0,95, ou meilleure minute de la rampe × 0,75).</p>
      <p><b>Toi : ${f} W</b> · ${(f/w).toFixed(2)} W/kg. Objectif ${S.profile.goalFtp} W (+${S.profile.goalFtp-f} W).</p>` }; },
  wkg: () => { const v = ftp()/S.profile.weightKg;
    return { t:'W/kg', body:`<p>Ta FTP divisée par ton poids. C'est ce qui compte <b>en montée</b> : à puissance égale, 1 kg de moins = un peu plus vite dans les cols.</p>
      ${scale([[0,2.5,'< 2,5','Débutant / loisir'],[2.5,3.2,'2,5 – 3,2','Cyclosportif régulier'],[3.2,4,'3,2 – 4,0','Bon amateur'],[4,4.8,'4,0 – 4,8','Très bon amateur / compétiteur'],[4.8,99,'> 4,8','Élite']], v)}
      <p><b>Toi : ${v.toFixed(2)} W/kg</b>. Avec ${S.profile.goalFtp} W au même poids : ${(S.profile.goalFtp/S.profile.weightKg).toFixed(2)} W/kg.</p>` }; },
  proj: () => ({ t:'Projection', body:`<p>Où devrait se situer ta FTP à la date du test final si tu continues au <b>rythme mesuré entre tes tests</b> (plafonné à +3 W/semaine pour rester réaliste).</p><p>Avant ton 2e test, l'app utilise une hypothèse prudente de +1,5 W/semaine. Elle devient fiable à partir de 2 tests.</p>` }),
  sessions: () => ({ t:'Séances', body:`<p>Le nombre de séances réalisées : celles du plan marquées comme faites, plus les sorties libres de plus de 30 min. Ton objectif : <b>${S.profile.minSessions}</b> d'ici le ${fmtShort(S.profile.endDate)}.</p>` }),
  goal: () => ({ t:'Objectif', body:`<p>La FTP visée au test final du ${fmtShort(S.profile.goalDate)}. Modifiable dans Profil.</p>` }),
  rec: k => ({ t:`Record ${k}`, body:`<p>Ta meilleure puissance moyenne sur <b>${k}</b>, toutes séances importées confondues.</p>
      <ul><li><b>5 s</b> : sprint, puissance explosive.</li><li><b>1 min</b> : capacité anaérobie (sert au test rampe).</li><li><b>5 min</b> : ta puissance VO2max, ton plafond aérobie.</li><li><b>20 min</b> : la base du test FTP (× 0,95).</li></ul>
      <p class="muted small">Les records ne viennent que des séances avec puissance (home trainer).</p>` }),
  np: () => ({ t:'Puissance normalisée (NP)', body:`<p>La puissance « ressentie » par ton corps. Elle pondère plus fort les efforts intenses : une séance à intervalles a une NP bien supérieure à sa puissance moyenne, parce que les à-coups coûtent plus cher qu'un effort régulier.</p>` }),
  if: () => ({ t:'Intensité (IF)', body:`<p>NP ÷ FTP. 1,00 = séance entière au seuil.</p>${scale([[0,.75,'< 0,75','Endurance, récup'],[.75,.85,'0,75 – 0,85','Tempo'],[.85,.95,'0,85 – 0,95','Sweet spot / seuil fractionné'],[.95,1.05,'0,95 – 1,05','Seuil, test'],[1.05,9,'> 1,05','Effort court très intense']], null)}` }),
  tss: () => ({ t:'Charge (TSS)', body:`<p>Le coût d'une séance : durée × intensité². <b>1 h à ta FTP = 100</b>. Sans capteur de puissance, il est estimé à la fréquence cardiaque.</p>${scale([[0,50,'< 50','Facile, récupéré le lendemain'],[50,100,'50 – 100','Séance normale'],[100,150,'100 – 150','Grosse séance, fatigue le lendemain'],[150,9999,'> 150','Très dure, 2 jours pour récupérer']], null)}` }),
  avgp: () => ({ t:'Puissance moyenne', body:`<p>La moyenne simple des watts sur toute la séance, récupérations comprises. Pour juger l'effort réel, regarde plutôt la NP.</p>` }),
  hr: () => ({ t:'Fréquence cardiaque', body:`<p>Moyenne et maximum de la séance, mesurés par ta ceinture. À puissance égale, une FC qui baisse au fil des semaines est un bon signe de progression ; une FC anormalement haute signale souvent fatigue, chaleur ou déshydratation.</p>` }),
  hrv: () => ({ t:'VFC (variabilité cardiaque)', body:`${trendChart('hrv')}<p>La variation du temps entre deux battements, mesurée par ta montre surtout la nuit. <b>Plus elle est haute par rapport à TA normale, mieux tu es récupéré.</b> Les valeurs ne se comparent pas entre personnes : seule ta tendance compte.</p><p>Une VFC sous ta moyenne de 30 jours plusieurs jours de suite = fatigue, stress, maladie ou alcool.</p>` }),
  rhr: () => ({ t:'FC au repos', body:`${trendChart('rhr')}<p>Ton pouls au repos (mesuré par la montre). Elle baisse quand ta forme s'améliore. <b>+5 bpm ou plus</b> par rapport à ta moyenne : signe de fatigue ou d'infection qui arrive, à prendre au sérieux avant une séance dure.</p>` }),
  sleep: () => ({ t:'Sommeil', body:`${sleepDetail()}<p>Le temps réellement endormi la nuit dernière. C'est pendant le sommeil profond que le corps assimile l'entraînement : sous <b>6 h</b>, la séance clé du jour rapportera moins et coûtera plus.</p><p>Profond = récupération physique ; paradoxal = récupération nerveuse et mémoire.</p>` }),
  weight: () => ({ t:'Poids', body:`${trendChart('weight')}<p>Ta dernière pesée Apple Santé (Withings). Il sert au calcul des W/kg. Si elle diffère de ton profil, l'app te propose de le mettre à jour.</p>` }),
  score: () => { const sc = Health.score(); if (!sc) return { t:'Énergie', body:'<p>Pas encore assez de données Santé.</p>' };
    const B = dayBattery();
    return { t:`Énergie · ${B ? B.now : sc.v}/100`, body:`${energyDayHTML()}<h3 style="margin:16px 0 0">Au réveil · ${sc.v}/100</h3>${trendChart('score')}<p>Ton état de récupération au réveil, calculé à partir de <b>tes propres habitudes</b> (60 derniers jours), pas d'une norme générale.</p>
      <div class="infoscale">${sc.parts.map(p => `<div><b>${p.k} · ${Math.round(p.s)}</b><span>${esc(p.d)} <span class="muted">(poids ${Math.round(p.w*100)} %)</span></span></div>`).join('')}</div>
      <ul><li><b>VFC</b> : comparée à ta moyenne et ta variabilité habituelles (échelle logarithmique, méthode utilisée en recherche sur l'entraînement).</li><li><b>FC repos</b> : chaque bpm au-dessus de ta moyenne fait baisser l'indice.</li><li><b>Sommeil</b> : la nuit dernière (60 %) et les 3 dernières (40 %) ; 8 h = plein score, 5 h = zéro.</li><li><b>Charge</b> : ta forme (TSB) ; très fatigué = pénalité.</li></ul>
      ${scale([[75,101,'75 – 100','Prêt : bon jour pour pousser'],[55,75,'55 – 75','Correct : séance prévue'],[40,55,'40 – 55','Prudence : cibles −3 à −5 %'],[0,40,'< 40','Récupère : endurance ou repos']], sc.v)}
      <p class="muted small">C'est un indicateur, pas un diagnostic : si tu te sens mal, écoute ton corps avant le chiffre.</p>` }; },
  ftpchart: () => ({ t:'FTP vs objectif', body:`<p>La ligne pointillée grise est la <b>trajectoire</b> qui mène de ta FTP de départ à ton objectif. Les points orange sont tes <b>tests</b>. Au-dessus de la ligne : tu es en avance.</p><p>Les petits points bleus = 95 % de ton meilleur 20 min de chaque séance : un indicateur, pas une FTP officielle.</p>` }),
  recov: () => ({ t:'Récupération', body:`<p>La VFC (vert) qui monte et la FC repos (rouge) qui baisse sur plusieurs semaines = tu encaisses bien l'entraînement. L'inverse pendant plusieurs jours = il faut alléger.</p><p>Les barres = durée de tes nuits (bleu ≥ 7 h, orange 6-7 h, rouge &lt; 6 h).</p>` }),
};
function infoKey(label){
  const l = label.trim();
  if (/CTL|^Fitness/.test(l)) return 'ctl'; if (/ATL|^Fatigue/.test(l)) return 'atl'; if (/TSB|^Forme/.test(l)) return 'tsb';
  if (/^FTP/i.test(l)) return 'ftp'; if (/W\/kg/i.test(l) && !/^(5 s|1 min|5 min|20 min)/i.test(l)) return 'wkg'; if (/^Projection/i.test(l)) return 'proj';
  if (/^Séances/i.test(l)) return 'sessions'; if (/^Objectif/i.test(l)) return 'goal';
  const r = l.match(/^(5 s|1 min|5 min|20 min)/i); if (r) return 'rec:' + r[1];
  if (/^NP$/i.test(l)) return 'np'; if (/^IF$/i.test(l)) return 'if'; if (/^TSS$/i.test(l)) return 'tss'; if (/^P\. moy/i.test(l)) return 'avgp';
  if (/^FC (moy|max)/i.test(l)) return 'hr'; if (/^VFC/i.test(l)) return 'hrv'; if (/^FC repos/i.test(l)) return 'rhr'; if (/^Sommeil/i.test(l)) return 'sleep'; if (/^Poids/i.test(l)) return 'weight';
  return null;
}
const H2INFO = { 'Forme & fatigue':'loadchart', 'FTP vs objectif':'ftpchart', 'Récupération (6 sem.)':'recov' };
function decorateInfo(root = document){
  root.querySelectorAll('.kpi:not([data-act])').forEach(k => { const l = k.querySelector('.l'); const key = l && infoKey(l.textContent); if (key) k.dataset.i = key; });
  root.querySelectorAll('h2').forEach(h2 => { const key = H2INFO[h2.textContent.trim()]; if (key) h2.dataset.i = key; });
}
function showInfo(key){
  const [k, arg] = key.split(':'); const f = INFO[k === 'rec' ? 'rec' : k]; if (!f) return;
  const { t, body } = f(arg);
  const d = $('#infoDlg'); $('#infoBody').innerHTML = `<button class="x" data-closeinfo aria-label="Fermer">×</button><h2 style="margin-bottom:8px">${esc(t)}</h2><div class="small" style="line-height:1.55">${body}</div><div class="row" style="margin-top:12px"><button class="btn" data-closeinfo>Compris</button></div>`;
  if (!d.open) d.showModal();
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-closeinfo]') || e.target.id === 'infoDlg') { $('#infoDlg').close(); return; }
  const el = e.target.closest('[data-i]'); if (el && !e.target.closest('button,input,select,a')) showInfo(el.dataset.i);
});
new MutationObserver(() => decorateInfo()).observe(document.body, { childList:true, subtree:true });

let recGoal = false; // records de puissance : afficher la projection à la FTP objectif
document.addEventListener('click', e => { if (e.target.closest('[data-recgoal]')) { recGoal = !recGoal; render(); } });

/* ============ défis (squats, chaise…) ============ */
const BULGARES = start => ({ id:'bulgares', name:'Squats bulgares', unit:'reps', target:2500, step:[16,32,64], start, end:'2027-03-15', entries:{} });
const DEFAULT_CHALLENGES = () => [
  BULGARES('2026-10-21'),
  { id:'chaise', name:'Chaise', unit:'min', target:300, step:[1,2,5], start:'2026-10-21', end:'2027-03-15', entries:{} },
];
function challenges(){
  if (!S.challenges) S.challenges = DEFAULT_CHALLENGES();
  // nov. 2026 : les squats au poids du corps laissent la place aux squats bulgares lestés ; l'historique des squats est archivé
  const sq = S.challenges.find(c => c.id === 'squats');
  if (sq && !sq.archived && !S.challenges.some(c => c.id === 'bulgares')) {
    const t = todayISO(); sq.archived = t; S.challenges.splice(S.challenges.indexOf(sq), 1, BULGARES(t)); S.challenges.push(sq); save();
  }
  return S.challenges;
}
const activeChallenges = () => challenges().filter(c => !c.archived);
const CH_UNIT = { squats:'squats', reps:'répétitions', min:'de chaise' };
const chDays = c => c.sport ? SportCh.days(c) : c.entries; // défi de sport : séances importées + saisies à la main
const chTotal = c => Object.values(chDays(c)).reduce((a,b)=>a+b,0);
// minutes affichées en min + s (1,5 → « 1 min 30 »), au-delà d'une heure en h + min
function fmtMinSec(v){ const neg = v < 0, t = Math.round(Math.abs(v)*60), m = Math.floor(t/60), s = t % 60;
  const r = m >= 60 ? `${Math.floor(m/60)} h ${pad(m % 60)}` : m && s ? `${m} min ${pad(s)}` : m ? `${m} min` : `${s} s`;
  return (neg ? '−' : '') + r; }
const fmtCh = (c, v) => c.unit === 'min' ? fmtMinSec(c.sport ? Math.round(v) : v) : c.unit === 'km' ? `${v.toLocaleString('fr-FR', { maximumFractionDigits: c.sport === 'swim' ? 2 : 1 })} km` : Math.round(v).toLocaleString('fr-FR');
// lit une durée saisie : champs minutes + secondes, ou texte « 1:30 », « 1'30 », « 1 min 30 », « 1m30s » ; renvoie des minutes
function chParseMin(mRaw, sRaw = ''){
  const m = String(mRaw || '').trim().toLowerCase(), sTxt = String(sRaw || '').trim();
  const x = m.match(/^(\d+)\s*(?:[:'’]|m(?:in)?\.?)\s*(\d{1,2})?\s*(?:s|sec)?$/);
  if (x) return +x[1] + (+x[2] || 0)/60;
  const sec = sTxt ? parseInt(sTxt, 10) : 0, mm = m ? parseFloat(m.replace(',', '.')) : 0;
  if ((m && isNaN(mm)) || (sTxt && isNaN(sec))) return NaN;
  return m || sTxt ? mm + sec/60 : NaN;
}
// champ de saisie d'un défi : minutes + secondes pour les défis en minutes, un nombre sinon
const chInputHTML = (c, id, h = 32) => c.unit === 'min'
  ? `<span class="row" style="gap:4px;flex-wrap:nowrap;align-items:center"><input type="text" inputmode="numeric" id="${id}" placeholder="min" aria-label="Minutes" style="width:52px;min-height:${h}px;padding:4px 8px"><span class="small muted">:</span><input type="text" inputmode="numeric" id="${id}s" placeholder="s" maxlength="2" aria-label="Secondes" style="width:46px;min-height:${h}px;padding:4px 8px"></span>`
  : `<input type="text" inputmode="decimal" id="${id}" placeholder="${c.unit === 'km' ? 'km' : 'nb'}" style="width:76px;min-height:${h}px;padding:4px 8px">`;
const chEl = id => document.getElementById(id); // getElementById : les ids de défi contiennent « ~ », invalide dans un sélecteur CSS
const chReadInput = (c, id) => c.unit === 'min' ? chParseMin(chEl(id)?.value, chEl(id+'s')?.value) : parseFloat(String(chEl(id)?.value || '').replace(',','.'));
function archivedChallengesHTML(){
  const arch = challenges().filter(c => c.archived);
  if (!arch.length) return '';
  return `<div class="card"><h2>Défis archivés</h2>${arch.map(c => `<div class="hist" data-chedit="${c.id}" role="button" tabindex="0" style="cursor:pointer"><div style="flex:1"><b>${esc(c.name)}</b><div class="tiny muted">Du ${fmtShort(c.start)} au ${fmtShort(c.archived)} · ${Object.values(chDays(c)).filter(v => v > 0).length} jours actifs</div></div><span class="chip num">${fmtCh(c, chTotal(c))} ${c.unit !== 'reps' && c.unit !== 'squats' ? '' : CH_UNIT[c.unit] || ''}</span></div>`).join('')}</div>`;
}
// défis jumeaux : deux défis du même exercice en cours (ex. « Chaise » perso et « Défi chaise » entre amis) reçoivent les mêmes saisies
const CH_KW = [[/burpee/, 'burpees'], [/bulgare/, 'bulgares'], [/chaise/, 'chaise'], [/gainage|planche/, 'gainage'], [/fente/, 'fentes'], [/pompe/, 'pompes'], [/squat/, 'squats']];
const chNorm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function chKind(c){ if (c.sport) return 'sport:' + c.sport; const n = chNorm(c.name), base = String(c.id).split('~')[0];
  for (const [re, k] of CH_KW) if (re.test(n) || base === k) return k;
  return 'n:' + n; }
const chTwins = (c, d = todayISO()) => activeChallenges().filter(x => x !== c && !x.noLink && x.unit === c.unit && chKind(x) === chKind(c) && d >= x.start && d <= x.end);
function chPut(c, d, v, extra = {}){ // ajoute v (peut être négatif) au jour d
  const n = +(((c.entries[d] || 0) + v)).toFixed(4); if (n > 0) c.entries[d] = n; else delete c.entries[d]; // 4 décimales : 1 min 20 = 1,3333 min, sans dérive de secondes
  (c.log ||= []).push({ ts: extra.ts || Date.now(), v: +v.toFixed(4), ...extra });
}
// jour de la saisie : aujourd'hui par défaut, ou un jour passé choisi sur la carte (« Hier », « Autre jour ») ; revient à aujourd'hui après l'ajout
let CH_DAY = null; // { id, d, pick }
const chDayOf = id => CH_DAY?.id === id ? CH_DAY.d : todayISO();
function chDayHTML(c){
  const t = todayISO(), y = addDays(t, -1), p = CH_DAY?.id === c.id ? CH_DAY : null, k = !p ? 't' : p.pick ? 'o' : 'y';
  if (c.start > y) return ''; // défi commencé aujourd'hui : aucun jour à rattraper
  const b = (v, l) => `<button type="button" data-chday="${v}" data-chid="${c.id}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${l}</button>`;
  return `<div class="chday" style="margin-top:8px"><div class="seg">${b('t', "Aujourd'hui")}${b('y', 'Hier')}${b('o', 'Autre jour')}</div>
    <input type="date" data-chdate="${c.id}" aria-label="Jour de la saisie" min="${c.start}" max="${t}" value="${p?.d || y}" style="margin-top:6px${k === 'o' ? '' : ';display:none'}"></div>`;
}
// sans render() : une durée déjà tapée reste dans le champ
document.addEventListener('click', e => { const b = e.target.closest('[data-chday]'); if (!b) return;
  const k = b.dataset.chday, id = b.dataset.chid, box = b.closest('.chday'), inp = box.querySelector('input');
  CH_DAY = k === 't' ? null : { id, d: k === 'y' ? addDays(todayISO(), -1) : inp.value, pick: k === 'o' };
  for (const x of box.querySelectorAll('[data-chday]')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }
  inp.style.display = k === 'o' ? '' : 'none'; });
document.addEventListener('change', e => { const i = e.target.closest?.('[data-chdate]'); if (i) CH_DAY = { id: i.dataset.chdate, d: i.value, pick: true }; });
function chAdd(id, v, day){
  const c = challenges().find(x => x.id === id); if (!c || !(v > 0)) return toast(c?.unit === 'min' ? 'Indique une durée (min et/ou s)' : 'Indique un nombre');
  const now = todayISO(), t = day || now, late = t !== now;
  if (!/^\d{4}-\d\d-\d\d$/.test(t) || t > now || t < c.start) return toast(`Choisis un jour entre le ${fmtShort(c.start)} et aujourd'hui`);
  if (c.sport) { const a = SportCh.days(c) && c.auto[t] || 0; if (a > 0) return toast(`Déjà ${fmtCh(c, a)} lus dans tes séances ce jour-là. Pour en ajouter : Détail › Corriger.`); }
  // jour passé : horodaté à midi ce jour-là (+ quelques ms : la synchro distingue deux ajouts identiques)
  const ts = late ? Date.parse(t + 'T12:00:00') + Date.now() % 3600000 : Date.now(), tw = c.noLink ? [] : chTwins(c, t), x0 = late ? { ts, late: true } : { ts };
  const dup = Renfo.counted([c, ...tw], t, late); // l'inverse : la séance Hevy est déjà passée, la saisie ferait doublon
  if (dup && !confirm(`« ${dup.name} » a déjà compté ${fmtCh(dup.c, dup.v)}${c.unit === 'reps' ? ' reps' : ''} dans « ${dup.c.name} ». Ajouter quand même ${fmtCh(c, v)} en plus ?`)) return toast('Rien ajouté : déjà compté');
  CH_DAY = null;
  chPut(c, t, v, { ...x0 }); // journal horodaté : qui voit « +50 à 12:51 »
  for (const x of tw) chPut(x, t, v, { ...x0, from: c.id });
  save(); render(); toast(`+${fmtCh(c, v)}${c.sport ? '' : ' ' + (CH_UNIT[c.unit] || c.unit)}${late ? ` le ${fmtShort(t)}` : ''} 💪${tw.length ? ` · aussi dans ${tw.map(x => `« ${x.name} »`).join(', ')}` : ''}`);
}
// détail d'un défi : chiffres clés, 30 derniers jours, journal jour par jour avec l'heure de chaque ajout, corrections
function chEditDlg(id){
  const c = challenges().find(x => x.id === id); if (!c) return;
  const t = todayISO(), E = chDays(c), days = Object.keys(E).filter(d => E[d] > 0).sort().reverse();
  const done = chTotal(c), active = days.length;
  let streak = 0; for (let d = E[t] > 0 ? t : addDays(t, -1); E[d] > 0; d = addDays(d, -1)) streak++;
  const best = days.reduce((m, d) => E[d] > (E[m] || 0) ? d : m, null);
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(t, i - 29)), max30 = Math.max(c.sport ? 0.1 : 1, ...last30.map(d => E[d] || 0));
  const byDay = {}; for (const e of c.log || []) { const d = iso(new Date(e.ts)); (byDay[d] ||= []).push(e); }
  const hm = ts => { const x = new Date(ts); return `${pad(x.getHours())}:${pad(x.getMinutes())}`; };
  const kpi = (v, l) => `<div class="kpi"><div class="v num" style="font-size:22px">${v}</div><div class="l">${l}</div></div>`;
  openDlg(`<span class="muted small">Du ${fmtShort(c.start)} au ${fmtShort(c.end)}</span><h2 style="margin:4px 0 10px">${esc(c.name)}</h2>
    <div class="grid4">${kpi(fmtCh(c, done), `sur ${fmtCh(c, c.target)}`)}${kpi(active, `jour${active > 1 ? 's' : ''} actif${active > 1 ? 's' : ''}`)}${kpi(streak, 'jours d\'affilée')}${kpi(best ? fmtCh(c, E[best]) : '—', best ? `record · ${fmtShort(best)}` : 'record')}</div>
    <div style="display:flex;align-items:flex-end;gap:3px;height:80px;margin:14px 0 4px">${last30.map(d => `<div title="${fmtShort(d)} · ${fmtCh(c, E[d] || 0)}" style="flex:1;height:${Math.max(3, (E[d] || 0)/max30*100)}%;border-radius:3px 3px 0 0;background:${E[d] ? 'var(--accent)' : 'var(--line)'}${d === t ? ';outline:1.5px solid var(--text);outline-offset:1px' : ''}"></div>`).join('')}</div>
    <div class="row between tiny muted"><span>${fmtShort(last30[0])}</span><span>30 derniers jours</span><span>aujourd'hui</span></div>
    <h3 style="margin-top:16px">Ce que tu as fait</h3>
    <div>${days.length ? days.slice(0, chShowAll ? days.length : 14).map(d => `<div class="hist" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>${fmtDate(d)}</b>
        ${c.sport ? `<div class="tiny muted">${SportCh.dayLog(c, d)}</div>` : byDay[d]?.length ? `<div class="tiny muted">${byDay[d].sort((x, y) => x.ts - y.ts).map(e => `${e.v < 0 ? '' : '+'}${fmtCh(c, e.v)} ${e.ref ? `lu dans « ${esc(e.name || 'séance de renfo')} »` : e.late ? 'ajouté après coup' : `à ${hm(e.ts)}`}`).join(' · ')}</div>` : '<div class="tiny muted">total du jour (saisi avant l\'horodatage)</div>'}</div>
        <b class="num">${fmtCh(c, E[d])}</b></div>`).join('') + (days.length > 14 && !chShowAll ? `<button class="btn ghost more" id="chMore">+ Découvrir (${days.length} jours)</button>` : '')
      : '<p class="muted small">Aucune saisie pour l’instant.</p>'}</div>
    <details style="margin-top:14px"><summary class="small" style="cursor:pointer;font-weight:600">Corriger ou modifier l'objectif</summary>
      <div class="grid2"><div><label class="f" for="chT">Objectif (${c.unit==='min'?'minutes':c.unit==='km'?'km':'répétitions'})</label><input type="number" id="chT" step="any" value="${c.target}"></div><div><label class="f" for="chE">Échéance</label><input type="date" id="chE" value="${c.end}"></div></div>
      <label class="f" for="chD">Total d'un jour (0 pour l'effacer)</label><div class="row"><input type="date" id="chD" value="${t}" style="flex:1">${c.unit === 'min' ? chInputHTML(c, 'chV', 40) : '<input type="text" inputmode="decimal" id="chV" placeholder="total du jour" style="width:120px">'}<button class="btn" id="chSet">Appliquer</button></div>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="chSave">Enregistrer l'objectif</button></div></details>
    ${chLinkHTML(c)}${chActionsHTML(c)}`);
  chBindActions(c);
  $('#chMore') && ($('#chMore').onclick = () => { chShowAll = true; chEditDlg(id); });
  $('#chSet').onclick = () => { const d = $('#chD').value, v = chReadInput(c, 'chV'); if (!d || isNaN(v)) return toast(c.unit === 'min' ? 'Date et durée (min + s)' : 'Date et valeur');
    if (c.sport && v < (c.auto?.[d] || 0)) return toast(`${fmtCh(c, c.auto[d])} viennent de tes séances ce jour-là : le total ne peut pas être plus bas`);
    const before = c.entries[d] || 0, delta = +(Math.max(v, 0) - before).toFixed(4); if (!delta) return;
    const ts = Date.parse(d + 'T12:00:00') || Date.now();
    chPut(c, d, delta, { ts, fix: true }); if (!c.noLink) for (const x of chTwins(c, d)) chPut(x, d, delta, { ts, fix: true, from: c.id });
    save(); chEditDlg(id); render(); };
  const lk = $('#chLink'); if (lk) lk.onchange = () => { if (lk.checked) delete c.noLink; else c.noLink = true; save(); render(); toast(lk.checked ? 'Saisies partagées avec les défis jumeaux' : 'Ce défi garde ses saisies pour lui'); };
  $('#chSave').onclick = () => { const tv = +$('#chT').value; if (tv > 0) c.target = tv; if ($('#chE').value) c.end = $('#chE').value; save(); closeDlg(); render(); };
}
let chShowAll = false;
/* --- arrêter, remettre à zéro, relancer, supprimer, créer un défi --- */
const chBase = id => String(id).split('~')[0]; // « chaise~1734600000000 » → « chaise » (couleur, origine du défi)
const chNewId = base => `${chBase(base)}~${Date.now()}`; // nouvel id : la synchro ne recolle pas l'ancien journal sur le défi remis à zéro
const chDurDays = c => Math.max(diffDays(c.start, c.end), 7);
function chLinkHTML(c){
  if (c.archived) return '';
  const tw = activeChallenges().filter(x => x !== c && x.unit === c.unit && chKind(x) === chKind(c));
  if (!tw.length) return '';
  return `<label class="row" style="gap:8px;align-items:flex-start;margin-top:14px;flex-wrap:nowrap"><input type="checkbox" id="chLink"${c.noLink ? '' : ' checked'} style="width:auto;min-height:0;margin-top:3px">
    <span class="small">Ajouter aussi mes saisies dans ${tw.map(x => `« ${esc(x.name)} »`).join(', ')}<span class="tiny muted" style="display:block">Une seule saisie compte pour les deux défis (à partir de maintenant).</span></span></label>`;
}
function chActionsHTML(c){
  if (c.shared && !Social.gone(c)) return `<p class="tiny muted" style="margin-top:14px">Défi entre amis : pour le quitter, ouvre le menu ⋯ du défi dans « Défis partagés ».</p>`;
  if (c.archived) return `<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn" id="chRestart">↻ Relancer ce défi</button><button class="btn ghost danger" id="chDel">Supprimer définitivement</button></div>`;
  return `<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn primary" id="chShare">👥 Partager avec des amis</button><button class="btn" id="chStop">⏹ Arrêter le défi</button><button class="btn ghost danger" id="chReset">↺ Remettre à zéro</button></div>
    <p class="tiny muted" style="margin:6px 0 0">Arrêter : le défi passe dans « Défis archivés » avec son historique. Remettre à zéro : tout est effacé et le défi repart d'aujourd'hui.</p>`;
}
function chBindActions(c){
  const on = (sel, f) => { const b = $(sel); if (b) b.onclick = f; };
  const fresh = () => { const t = todayISO(), n = { ...c, id: chNewId(c.id), start: t, end: addDays(t, chDurDays(c)), entries: {}, log: [] }; delete n.archived; delete n.auto; delete n.shared; return n; };
  on('#chShare', () => Social.shareDlg(c));
  on('#chStop', () => { if (!confirm(`Arrêter « ${c.name} » ? Il passe dans les défis archivés, avec tout ce que tu as fait.`)) return;
    c.archived = todayISO(); if (DSEL === c.id) DSEL = null; save(); closeDlg(); render(); toast('Défi arrêté'); });
  on('#chReset', () => { const n = Object.values(chDays(c)).filter(v => v > 0).length;
    if (!confirm(`Remettre « ${c.name} » à zéro ?${n ? ` Tes ${n} jour${n > 1 ? 's' : ''} de saisie seront effacés.` : ''} Même objectif, nouveau départ aujourd'hui.`)) return;
    const x = fresh(); S.challenges.splice(S.challenges.indexOf(c), 1, x); DSEL = x.id; save(); closeDlg(); render(); toast('Défi remis à zéro'); });
  on('#chRestart', () => { const x = fresh(); S.challenges.push(x); DSEL = x.id; save(); closeDlg(); render(); toast(`« ${c.name} » relancé jusqu'au ${fmtShort(x.end)}`); });
  on('#chDel', () => { if (!confirm(`Supprimer définitivement « ${c.name} » et son historique ?`)) return;
    S.challenges.splice(S.challenges.indexOf(c), 1); save(); closeDlg(); render(); toast('Défi supprimé'); });
}
// période d'un défi : mois calendaire (les séances déjà faites ce mois-ci comptent) ou durée à partir d'aujourd'hui
const chMonth = k => { const [y, m] = todayISO().split('-').map(Number), x = y*12 + m - 1 + k, f = `${Math.floor(x/12)}-${pad(x%12 + 1)}-01`;
  return { start: f, end: addDays(`${Math.floor((x + 1)/12)}-${pad((x + 1)%12 + 1)}-01`, -1) }; };
const chPeriodDef = () => +todayISO().slice(8) >= 20 ? 'm1' : 'm0';
const chPeriodOpts = sel => ['m0', 'm1'].map(k => { const s = chMonth(+k[1]).start; return `<option value="${k}"${k === sel ? ' selected' : ''}>${MONTHS_L[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}</option>`; }).join('')
  + [1,2,3,4,6].map(m => `<option value="${m}"${String(m) === String(sel) ? ' selected' : ''}>${m} mois dès aujourd'hui</option>`).join('');
const chPeriod = v => v[0] === 'm' ? chMonth(+v[1]) : { start: todayISO(), end: addDays(todayISO(), Math.round(+v*30.4)) };
const MONTHS_L = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const CH_PRESETS = [
  { k:'run', sport:'run', name:'Course à pied', unit:'km' },
  { k:'bike', sport:'bike', name:'Vélo', unit:'km' },
  { k:'swim', sport:'swim', name:'Natation', unit:'km' },
  { k:'chaise', name:'Chaise', unit:'min', target:300, step:[1,2,5] },
  { k:'gainage', name:'Gainage', unit:'min', target:300, step:[1,2,5] },
  { k:'fentes', name:'Fentes', unit:'reps', target:3000, step:[10,20,50] },
  { k:'bulgares', name:'Squats bulgares', unit:'reps', target:2500, step:[16,32,64] },
  { k:'pompes', name:'Pompes', unit:'reps', target:2000, step:[10,20,50] },
  { k:'burpees', name:'Burpees', unit:'reps', target:2000, step:[10,20,50] },
  { k:'perso', name:'', unit:'reps', target:1000, step:[10,20,50] },
];
function newChDlg(k = 'run'){
  const p0 = CH_PRESETS.find(x => x.k === k) || CH_PRESETS[0], p = p0.sport ? { ...p0, ...SportCh.defs(p0.sport, p0.unit) } : p0;
  openDlg(`<h2>Nouveau défi</h2><p class="small muted" style="margin:0 0 10px">Un objectif à cumuler d'ici l'échéance : l'app te donne le rythme du jour et ton avance ou ton retard.</p>
    <div class="seg" style="flex-wrap:wrap;margin-bottom:10px">${CH_PRESETS.map(x => `<button type="button" data-chpreset="${x.k}" class="${x.k === p.k ? 'on' : ''}">${x.sport ? SportCh.SP[x.sport].ic + ' ' : ''}${x.name || 'Personnalisé'}</button>`).join('')}</div>
    <label class="f" for="chNName">Nom</label><input type="text" id="chNName" maxlength="40" value="${esc(p.name)}" placeholder="ex. Abdos, corde à sauter…">
    <div class="grid2"><div><label class="f" for="chNUnit">Compté en</label><select id="chNUnit">${p.sport ? '<option value="km" selected>kilomètres</option>' : `<option value="reps"${p.unit === 'reps' ? ' selected' : ''}>répétitions</option>`}<option value="min"${p.unit === 'min' ? ' selected' : ''}>minutes</option></select></div>
      <div><label class="f" for="chNTarget">Objectif total</label><input type="number" id="chNTarget" min="0" step="any" value="${p.target}"></div></div>
    <label class="f" for="chNDur">Durée</label><select id="chNDur">${chPeriodOpts(p.sport ? chPeriodDef() : 4)}</select>
    ${p.sport ? `<p class="tiny muted" style="margin:8px 0 0">${SportCh.hint(p)}</p>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn primary" id="chNGo">Lancer le défi</button></div>`);
  if (p.sport) $('#chNUnit').onchange = e => { $('#chNTarget').value = SportCh.defs(p.sport, e.target.value).target; };
  $('#chNGo').onclick = () => {
    const name = $('#chNName').value.trim(), unit = $('#chNUnit').value, target = +$('#chNTarget').value, per = chPeriod($('#chNDur').value);
    if (name.length < 2) return toast('Donne un nom au défi'); if (!(target > 0)) return toast('Indique un objectif');
    const step = p.sport ? SportCh.defs(p.sport, unit).step : unit === p.unit ? p.step : unit === 'min' ? [1,2,5] : [10,20,50];
    const c = { id: chNewId(p.k), name, unit, target, step, ...per, entries: {}, ...(p.sport ? { sport: p.sport } : {}) };
    challenges().push(c); DSEL = c.id; save(); closeDlg(); render(); toast(`Défi « ${name} » lancé 💪`, { label: 'Partager', fn: () => Social.shareDlg(c) });
  };
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-chadd]');
  if (a) { const id = a.dataset.chadd; const c = challenges().find(x => x.id === id); const v = a.dataset.v ? +a.dataset.v : c ? chReadInput(c, 'chIn-'+id) : NaN; chAdd(id, v, chDayOf(id)); return; }
  const ed = e.target.closest('[data-chedit]'); if (ed) chEditDlg(ed.dataset.chedit);
  if (e.target.closest('[data-chnew]')) newChDlg();
  const pr = e.target.closest('[data-chpreset]'); if (pr) newChDlg(pr.dataset.chpreset);
  const ti = e.target.closest('[data-toggleindoor]'); if (ti) { const a = S.activities.find(x => x.id === ti.dataset.toggleindoor); if (a) { a.indoor = !isIndoor(a); a.cat = a.indoor ? 'ht' : 'out'; save(); activityDlg(a.id); render(); } }
});

let DSEL = null; // carte ouverte dans la pile « Mes défis »
const CH_TINT = { bulgares:'var(--accent)', squats:'var(--accent)', chaise:'var(--h-def)', mobilite:'var(--h-prog1)' };
function challengesHTML(){
  const t = todayISO(), act = activeChallenges();
  const cards = act.map(c => {
    const done = chTotal(c), pct = clamp(done/c.target*100, 0, 100);
    const totalDays = Math.max(diffDays(c.start, c.end) + 1, 1), elapsed = clamp(diffDays(c.start, t) + 1, 0, totalDays);
    const expected = c.target * elapsed / totalDays, ahead = done - expected;
    const left = Math.max(c.target - done, 0), daysLeft = Math.max(diffDays(c.start > t ? c.start : t, c.end) + 1, 1);
    const perDay = left / daysLeft, today = chDays(c)[t] || 0, soon = c.start > t;
    const stCol = ahead >= 0 ? 'var(--ok)' : ahead > -c.target*0.03 ? 'var(--warn)' : 'var(--bad)';
    return { id:c.id, tint: c.sport ? SportCh.SP[c.sport].tint : CH_TINT[chBase(c.id)] || (c.shared ? 'var(--h-prog2)' : 'var(--accent)'),
      head:(open) => `<div class="row between${open ? ' chhead' : ''}"${open ? ` data-chedit="${c.id}" role="button" tabindex="0" title="Voir le détail"` : ''}><b>${c.sport ? SportCh.SP[c.sport].ic + ' ' : ''}${esc(c.name)}${c.shared ? ' <span class="chip tiny">entre amis</span>' : ''} <span class="muted" style="font-weight:400">›</span></b><span class="num small"><b>${fmtCh(c, done)}</b> / ${fmtCh(c, c.target)} · ${Math.floor(pct)} %</span></div>
        <div class="bar" style="margin:8px 0;position:relative"><i style="width:${pct}%"></i><span title="Rythme prévu" style="position:absolute;top:-3px;bottom:-3px;left:${clamp(expected/c.target*100,0,100)}%;width:2px;background:var(--text);opacity:.5"></span></div>`,
      body: soon ? `<div class="tiny muted">Commence le ${fmtShort(c.start)} · ~${fmtCh(c, perDay)} par jour, ${fmtCh(c, perDay*7)} par semaine</div>${c.sport ? `<div class="tiny muted" style="margin-top:4px">${SportCh.hint(c)}</div>` : ''}<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-chedit="${c.id}">Détail</button></div>` : `<div class="tiny muted">Aujourd'hui : <b style="color:var(--text)">${fmtCh(c, today)}</b> · objectif du jour ~${fmtCh(c, perDay)} · <span style="color:${stCol};white-space:nowrap">${ahead >= 0 ? `${fmtCh(c, ahead)} d'avance` : `${fmtCh(c, -ahead)} de retard`}</span></div>
      ${c.sport ? `<div class="tiny muted" style="margin-top:4px">${SportCh.hint(c)} <button class="btn sm ghost" data-chedit="${c.id}">Détail</button></div><details style="margin-top:6px"><summary class="small" style="cursor:pointer;min-height:32px">Séance sans montre ? Ajoute-la à la main</summary>` : ''}${chDayHTML(c)}<div class="row" style="margin-top:8px;gap:6px">${c.step.map(s => `<button class="btn sm" data-chadd="${c.id}" data-v="${s}">+${String(s).replace('.', ',')}${c.unit==='min'?' min':c.unit==='km'?' km':''}</button>`).join('')}
        ${chInputHTML(c, 'chIn-'+c.id)}
        <button class="btn sm primary" data-chadd="${c.id}">Ajouter</button>
        ${c.sport ? '</div></details>' : `<button class="btn sm ghost" data-chedit="${c.id}">Détail</button></div>`}` };
  });
  cards.push(Mobility.card());
  if (typeof Emom !== 'undefined') cards.push(Emom.card()); // chrono EMOM en échelle (js/23-emom.js)
  if (typeof Prepa !== 'undefined') cards.push(Prepa.card()); // séance à deux façon Hyrox (js/23-prepa.js)
  if (!cards.some(x => x.id === DSEL)) DSEL = cards[0].id;
  return `<div class="card"><div class="row between" style="align-items:center"><h2 style="margin:0">Mes défis</h2><button class="btn sm primary" data-chnew>+ Nouveau défi</button></div>
    ${act.length ? '' : '<p class="small muted" style="margin:8px 0 0">Aucun défi en cours : lance-en un avec « + Nouveau défi ».</p>'}
    <div class="dstack" style="margin-top:10px">${cards.map(x => { const open = x.id === DSEL;
      return `<div class="dcard${open ? ' open' : ' shut'}" style="--tint:${x.tint}"${open ? '' : ` data-dsel="${x.id}" role="button" tabindex="0" aria-label="Ouvrir ${x.id}"`}>${x.head(open)}${open ? `<div class="dbody">${x.body}</div>` : ''}</div>`; }).join('')}</div></div>` + archivedChallengesHTML();
}
document.addEventListener('click', e => { const s = e.target.closest('[data-dsel]'); if (s) { DSEL = s.dataset.dsel; render(); } });

/* ============ Batterie de la journée ============ */
// Part de l'Énergie au réveil, se vide doucement en journée (1 pt / h éveillé) et à chaque séance selon sa charge
// (≈ 0,3 pt par point de TSS, réparti sur la durée de la séance). Un modèle simple, pas une mesure.
const DRAIN_H = 1.0, DRAIN_TSS = 0.3;
function daySessions(t = todayISO()){
  const out = [];
  for (const a of S.activities.filter(a => a.date === t && a.startTs)) {
    const vt = isVelotaf(a);
    out.push({ s: a.startTs, d: a.durationS || 0, tss: a.tss || 0, ic: vt ? '🚲' : '🚴', l: vt ? 'Vélotaf' : isIndoor(a) ? 'Home trainer' : 'Sortie vélo', sport:'bike', vt });
  }
  for (const e of Health.extraWorkouts().filter(e => e.date === t)) {
    const L = { swim:['🏊','Natation'], run:['🏃','Course'], bike:['🚴','Vélo'], strength:['🏋️','Renfo'], walk:['🚶','Marche'], mobility:['🧘','Mobilité'] }[e.sport] || [otherIcon(e.w.type), e.w.type || 'Séance'];
    const vt = e.sport === 'bike' && isVelotafW(e.w);
    out.push({ s: Math.floor(Date.parse(e.w.start_at)/1000), d: Math.round((+e.w.duration_min || 0)*60), tss: e.tss || 0, ic: vt ? '🚲' : L[0], l: vt ? 'Vélotaf' : L[1], sport: e.sport, vt });
  }
  return out.filter(x => x.d >= 60).sort((a, b) => a.s - b.s).map(x => ({ ...x, cost: Math.max(1, Math.round(x.tss * DRAIN_TSS)) }));
}
function dayBattery(t = todayISO(), nowS = Math.floor(Date.now()/1000)){
  const sc = Health.score(t); if (!sc) return null;
  const ses = daySessions(t), d0 = Math.floor(Date.parse(t + 'T00:00:00')/1000);
  const sl = Health.H.sleep.find(s => s.night === t), be = sl?.bed_end ? Math.floor(Date.parse(sl.bed_end)/1000) : null;
  let wake = be && be > d0 && be < d0 + 14*3600 ? be : d0 + 7*3600;
  if (ses.length && ses[0].s - 1800 < wake) wake = ses[0].s - 1800;
  const end = Math.min(nowS, d0 + 24*3600 - 60);
  const at = x => { let v = sc.v - DRAIN_H * Math.max(0, x - wake)/3600;
    for (const s of ses) v -= s.cost * clamp((x - s.s)/(s.d || 1), 0, 1);
    return clamp(v, 0, 100); };
  const pts = []; for (let x = wake; x < end; x += 600) pts.push([x, at(x)]); pts.push([end, at(end)]);
  return { v0: sc.v, now: Math.round(at(end)), wake, end, ses, pts, at, sleepMin: sl?.asleep_min || null };
}
const hm = s => { const d = new Date(s*1000); return `${d.getHours()}h${pad(d.getMinutes())}`; };
const momentOf = s => { const h = new Date(s*1000).getHours(); return h < 12 ? 'ce matin' : h < 14 ? 'ce midi' : h < 18 ? 'cet après-midi' : 'ce soir'; };
// Conseils selon la journée : coût des séances, ce qui reste à faire, la séance clé qui arrive, la nuit
function energyTips(B){
  const t = todayISO(), tips = [], kg = S.profile?.weightKg || 75, big = B.ses.filter(s => s.cost >= 10 && !s.vt), done = B.ses.filter(s => s.s + s.d <= B.end);
  const left = typeof todayItems === 'function' ? todayItems(t).filter(i => !i.done && i.hard) : [];
  const tom = addDays(t, 1), nextHard = [...S.plan.filter(s => s.status === 'planned' && s.date === tom && isHard(s.workoutId)).map(s => WORKOUTS[s.workoutId].name),
    ...(triOn() ? (S.triPlan || []).filter(x => x.date === tom && triStatus(x) === 'planned' && /qual|seuil|vma|interv/i.test(x.wid || '')).map(x => triWorkout(x).name) : [])][0];
  const last = [...big].reverse().find(s => s.s + s.d <= B.end);
  if (left.length) tips.push(B.now < 40
    ? `Il te reste « ${left[0].name} » avec une batterie à ${B.now} : passe-la en version facile ou décale-la, tu en tireras plus demain.`
    : `Avant « ${left[0].name} » : une collation riche en glucides 1 à 2 h avant (banane, pain, compote) pour arriver avec du jus.`);
  if (last) tips.push(nextHard
    ? `Demain, « ${nextHard} » : recharge en glucides ce soir (féculents au dîner) et ~${Math.round(kg*0.3)} g de protéines pour réparer ta séance de ${momentOf(last.s).replace(/^ce(t)? /, '')} (${last.l.toLowerCase()}).`
    : `Après ta séance de ${momentOf(last.s).replace(/^ce(t)? /, '')} (${last.l.toLowerCase()}), un repas avec glucides et ~${Math.round(kg*0.3)} g de protéines dans les 2 h aide la récupération.`);
  const minS = done.filter(s => !s.vt).reduce((a, s) => a + s.d, 0)/60;
  if (done.filter(s => !s.vt).length >= 2 && minS >= 75) tips.push(`${Math.round(minS)} min de sport aujourd'hui : bois régulièrement ce soir, avec un peu de sel si tu as beaucoup transpiré.`);
  if (B.sleepMin && B.sleepMin < 390) tips.push(`Nuit courte (${fmtDur(B.sleepMin*60)}) : vise 8 h cette nuit, c'est elle qui rechargera la batterie de demain.`);
  else if (B.now < 40) tips.push(`Batterie à ${B.now} : couche-toi tôt, le sommeil est la meilleure recharge.`);
  if (!tips.length) tips.push(B.ses.some(s => !s.vt) ? 'Journée bien gérée : rien de spécial, garde ton rythme habituel ce soir.' : 'Journée calme : ta batterie se garde pour la prochaine séance.');
  return tips.slice(0, 3);
}
function energyDayHTML(){
  const B = dayBattery(); if (!B) return '';
  const W = 320, Hh = 150, L = 26, R = 10, T = 14, Bt = 22, x0 = B.wake, x1 = Math.max(B.end, B.wake + 6*3600);
  const X = x => L + (x - x0)/(x1 - x0)*(W - L - R), Y = v => T + (Hh - T - Bt)*(1 - v/100);
  const line = B.pts.map(([x, v]) => `${X(x).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const area = `${X(B.pts[0][0]).toFixed(1)},${Y(0)} ${line} ${X(B.end).toFixed(1)},${Y(0)}`;
  let g = [75, 55, 40].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${L - 4}" y="${Y(v) + 3}" text-anchor="end" style="font-size:9px">${v}</text>`).join('');
  for (let h = Math.ceil(x0/10800)*10800; h <= x1; h += 10800) g += `<text x="${X(h)}" y="${Hh - 6}" text-anchor="middle" style="font-size:9px">${new Date(h*1000).getHours()}h</text>`;
  g += `<polygon points="${area}" fill="${battCol(B.now)}" opacity=".16"/><polyline points="${line}" fill="none" stroke="${battCol(B.now)}" stroke-width="2.5" stroke-linejoin="round"/>`;
  let px = -99, lift = 0; // icônes rapprochées (vélotaf puis nat) : empilées au lieu de se chevaucher
  for (const s of B.ses.filter(s => s.s <= B.end)) { const x = X(s.s); lift = x - px < 16 ? lift + 15 : 0; px = x;
    g += `<text x="${x}" y="${Math.max(12, Y(B.at(s.s)) - 8 - lift)}" text-anchor="middle" style="font-size:13px">${s.ic}</text>`; }
  g += `<circle cx="${X(B.end)}" cy="${Y(B.now)}" r="4.5" fill="${battCol(B.now)}" stroke="var(--card)" stroke-width="2"/><text x="${Math.min(X(B.end), W - R - 12)}" y="${Y(B.now) - 9}" text-anchor="middle" style="fill:var(--text);font-weight:700;font-size:12px">${B.now}</text>`;
  const rows = B.ses.filter(s => s.s <= B.end).map(s => `<div><b>${s.ic} ${hm(s.s)}</b><span>${esc(s.l)} · ${fmtDur(s.d)} : <b style="color:var(--bad)">−${s.cost} pts</b></span></div>`).join('');
  const awake = Math.round(DRAIN_H * Math.max(0, B.end - B.wake)/3600);
  const lab = B.now >= 75 ? 'Prêt' : B.now >= 55 ? 'Correct' : B.now >= 40 ? 'Prudence' : 'Récupère';
  return `<div class="eday"><div class="row between" style="align-items:baseline"><h3 style="margin:0">Batterie de la journée</h3><span class="small"><b style="color:${battCol(B.now)}">${B.now}</b> maintenant · <span class="muted">${B.v0} au réveil</span></span></div>
    <svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Énergie de ${B.v0} au réveil à ${B.now} maintenant (${lab})" style="margin:6px 0 4px">${g}</svg>
    ${rows ? `<div class="infoscale">${rows}<div><b>⏳ éveillé</b><span>${fmtDur(B.end - B.wake)} debout : <b style="color:var(--bad)">−${awake} pts</b></span></div></div>` : '<p class="small muted" style="margin:4px 0">Pas encore de séance aujourd\'hui.</p>'}
    <div class="note eday-tips"><b>Pour la suite</b><ul>${energyTips(B).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <p class="tiny muted" style="margin:6px 0 0">Estimation : l'énergie au réveil, moins une petite usure par heure éveillé et le coût de chaque séance selon sa charge (TSS).</p></div>`;
}
