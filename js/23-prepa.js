"use strict";
/* ============ Prépa physique (Défis) ============
   Séance à deux façon Hyrox, avec un vélo, un tapis et des haltères : l'un pédale pendant que l'autre fait sa station, puis on échange.
   16 relais, 7 stations. Tout se règle (exercices, noms, reps, secondes, durée du vélo, % du binôme) ; démos animées dans js/23-prepa-fig.js.
   Plein écran (#fsDlg), dans un shadow DOM : son style (sombre, grain, polices rondes) n'agit pas sur le reste de l'app, et l'inverse.
   Réglages : S.prepaCfg. Historique : S.prepa [{ ts, date, dur (s), reps, sec, mate }]. Séance en cours : localStorage, sur l'appareil.
   Fin : au choix, reps et minutes ajoutées aux défis du même exercice (mêmes règles que Renfo). */
const Prepa = (() => {
  const RUN = 'ftpb_prepa_run';
  const DEF = { v:'eq', bike:5, na:'', nb:'', pct:60, jump:true, voice:true, ov:{} };
  const hist = () => (S.prepa ||= []);
  const getRun = () => { try { return JSON.parse(localStorage.getItem(RUN)); } catch { return null; } };
  const setRun = r => { try { r ? localStorage.setItem(RUN, JSON.stringify(r)) : localStorage.removeItem(RUN); } catch {} };
  const me = () => { const n = (S.profile?.name || '').trim().split(/\s+/)[0]; return n.length > 1 ? n.slice(0, 14) : 'Toi'; };
  const fs = () => document.getElementById('fsDlg');
  let live = null, ac = null; // séance ouverte à l'écran

  // exercices faits par l'utilisateur [[nom, quantité, secondes ?]] → défis à créditer [{ id, name, v, label }]
  function credits(ex){
    const t = todayISO(), exs = ex.map(([n, q, s]) => s ? { name: /chaise/i.test(n) ? n : 'Gainage', reps: 0, min: q/60 } : { name: n, reps: q, min: 0 });
    const all = activeChallenges().filter(c => t >= c.start && t <= c.end), out = [];
    for (const c of all) {
      // jumeaux : chAdd recopie déjà la saisie dans les défis liés ; un défi « pour lui seul » n'est servi que s'il n'a pas de jumeau lié
      const tw = all.filter(x => x.unit === c.unit && chKind(x) === chKind(c)), linked = tw.filter(x => !x.noLink);
      if ((linked[0] || tw[0]) !== c) continue;
      const v = Renfo.amount(c, exs); if (v > 0) out.push({ id: c.id, name: c.name, v, label: fmtCh(c, v) + (c.unit === 'min' ? '' : ' reps') });
    }
    return out;
  }
  function record(r, list){
    if (r) hist().push({ ts: Date.now(), date: todayISO(), ...r });
    save(); fs().close();
    for (const c of list) chAdd(c.id, c.v);
    render(); toast(r ? `Prépa physique enregistrée : ${fmtMinSec(r.dur/60)}, ${r.reps} reps 💪` : 'Séance trop courte : rien à enregistrer');
  }

  function card(){
    const last = hist().slice(-3).reverse(), run = getRun(), n = hist().length;
    return { id:'prepa', tint:'var(--h-prog2)',
      head:() => `<div class="row between"><b>Prépa physique <span class="muted" style="font-weight:400">›</span></b><span class="num small">${run ? '<b style="color:var(--warn)">séance en cours</b>' : n ? `<b>${n}</b> séance${n > 1 ? 's' : ''}` : 'à deux, façon Hyrox'}</span></div>
        <div class="tiny muted" style="margin:8px 0">Un vélo, un tapis, des haltères : l'un pédale, l'autre fait sa station, puis vous échangez.</div>`,
      get body(){ return `<button type="button" class="prepapic" data-prepago aria-label="Ouvrir la prépa physique"><img alt="" src="${PrepaFig.image('hk', 0, 640, 260, .05, { roll:-7, zoom:1.5, dx:.2, dy:.12, halo:7 })}"><span>7 stations<br>16 relais</span></button>
        ${last.length ? `<div class="tiny muted" style="margin-top:10px">${last.map(x => `${fmtShort(x.date)} · <b style="color:var(--text)">${fmtMinSec(x.dur/60)}</b>, ${x.reps} reps`).join('<br>')}</div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn primary" data-prepago>▶ ${run ? 'Reprendre la séance' : 'Ouvrir la séance'}</button></div>`; } };
  }

  function open(){
    const d = fs(), host = document.createElement('div'); host.className = 'prepahost'; ac = new AbortController();
    d.replaceChildren(host); const root = host.attachShadow({ mode:'open' }); root.innerHTML = `<style>${CSS_}</style><div class="app">${HTML}</div>`;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    live = app(root, { cfg: () => ({ ...DEF, ...JSON.parse(JSON.stringify(S.prepaCfg || {})) }), setCfg: c => { S.prepaCfg = JSON.parse(JSON.stringify(c)); save(); },
      run: getRun, setRun, me, credits, record, close: () => d.close(), top: () => { d.scrollTop = 0; }, lock: on => { d.style.overflow = on ? 'hidden' : ''; }, signal: ac.signal });
  }
  function closed(){ if (!live) return; const l = live; live = null; l.stop(); ac.abort(); fs().style.overflow = ''; fs().replaceChildren(); render(); }

  document.addEventListener('click', e => { if (e.target.closest('[data-prepago]')) open(); });
  fs()?.addEventListener('close', closed);
  fs()?.addEventListener('cancel', e => { if (live?.esc()) e.preventDefault(); }); // Échap ferme d'abord la démo

  /* ---------- écran (dans le shadow DOM) ---------- */
  const CSS_ = `:host{all:initial;display:block;color-scheme:dark;--bg:#121113;--card:#1c1b1e;--ink:#f7f3f0;--soft:#b7b1b6;--line:#3b383e;--a:#ff8a70;--b:#a79cff;--go:#d3f56a;--on:#151316}
*{box-sizing:border-box;min-width:0}
.app{min-height:100%;background:var(--bg);color:var(--ink);font:16px/1.5 Rubik,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3,.big{font-family:Unbounded,Rubik,"Arial Black",sans-serif;font-weight:800;line-height:1.05;margin:0;letter-spacing:-.03em;transform:skewX(-10deg);transform-origin:0 100%}
h2{font-size:clamp(25px,6.6vw,38px)}p{margin:0}canvas{display:block;width:100%}
button,input{font:inherit;color:inherit}
button{min-height:48px;border:0;border-radius:14px;cursor:pointer;font-weight:700;padding:8px 16px;touch-action:manipulation;background:#2b292e}
:focus-visible{outline:3px solid var(--go);outline-offset:2px}
[hidden]{display:none!important}
.wrap{max-width:1080px;margin:auto;padding:28px 16px}
.A{background:var(--a);color:var(--on)}.B{background:var(--b);color:var(--on)}
small{color:var(--soft);font-size:14px;display:block;font-weight:400}
.cta{background:var(--go);color:var(--on);transform:skewX(-9deg);font-family:Unbounded,Rubik,sans-serif;font-weight:800;font-size:17px;min-height:60px;border-radius:18px;letter-spacing:-.02em}
.play{width:56px;height:56px;min-height:0;padding:0;border-radius:18px;background:var(--go);transform:skewX(-9deg);display:grid;place-items:center;flex:none}
.play::before{content:"";width:18px;height:20px;background:var(--on);clip-path:polygon(8% 0,100% 50%,8% 100%)}
.play.on::before{clip-path:polygon(0 0,34% 0,34% 100%,66% 100%,66% 0,100% 0,100% 100%,0 100%)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}

`;
  const HTML = `<section id="setup">
<style>
.hero{position:relative;height:min(118vw,560px);overflow:hidden}
.hero canvas{position:absolute;inset:0;height:100%}
#h0c{clip-path:polygon(0 0,71% 0,37% 100%,0 100%)}#h1c{clip-path:polygon(72.5% 0,100% 0,100% 100%,38.5% 100%)}
.hero::after{content:"";position:absolute;inset:45% 0 0;background:linear-gradient(transparent,var(--bg) 92%)}
.hero #close{position:absolute;z-index:2;right:16px;top:max(14px,env(safe-area-inset-top));transform:skewX(-9deg);background:#2b292ecc}
.hero h1{position:absolute;z-index:1;left:16px;right:16px;bottom:10px;font-size:clamp(42px,12.4vw,88px);line-height:.94;max-width:1048px;margin:auto}
#sum{font-size:18px;max-width:60ch}
#tape{display:grid;grid-template-columns:repeat(16,minmax(0,1fr));gap:3px;height:150px;margin-top:22px;transform:skewX(-9deg);padding:0 10px}
#tape div{display:grid;grid-template-rows:1fr 1fr;gap:3px}
#tape i{align-self:end;height:28%;border-radius:5px}#tape div i:last-child{align-self:start}
#tape i.w{height:100%;display:grid;place-items:center;font:700 15px Rubik,sans-serif}
.key{display:flex;justify-content:space-between;color:var(--soft);font-size:14px;margin-top:10px;gap:12px}
</style>
<div class="hero"><canvas id="h0c" aria-hidden="true"></canvas><canvas id="h1c" aria-hidden="true"></canvas><h1>Prépa physique</h1><button id="close">Fermer</button></div>
<div class="wrap"><p id="sum"></p>
<div id="tape" aria-hidden="true"></div>
<div class="key"><span>Bloc haut : station numérotée</span><span>Bloc bas : vélo</span></div>
</div>

<style>
.set{display:grid;gap:20px}
@media(min-width:760px){.set{grid-template-columns:1fr 1fr;gap:26px 44px}}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;margin-top:8px;padding:0 6px}
.seg button{transform:skewX(-9deg)}.seg button[aria-pressed=true]{background:var(--ink);color:var(--on)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 6px}
.two label{border-radius:18px;padding:12px 16px;font-size:14px;transform:skewX(-6deg)}
.two input{display:block;width:100%;background:none;border:0;border-bottom:2px solid var(--on);font-size:21px;font-weight:700;min-height:44px;border-radius:0}
.step{display:flex;align-items:center;justify-content:space-between;gap:12px}
.step>div{flex:1}.step span{flex:none;display:flex;align-items:center;gap:8px}.step b{font-size:20px;min-width:66px;text-align:center;white-space:nowrap}
.step button{transform:skewX(-9deg);min-width:48px}.tog{min-width:68px!important}
.tog[aria-pressed=true]{background:var(--go);color:var(--on)}
</style>
<div class="wrap set">
<div>Version<div class="seg" id="ver"><button data-v="eq">Équilibrée</button><button data-v="or">Gros volume</button></div></div>
<div class="two"><label class="A">Athlète 1<input id="na" maxlength="14" autocomplete="off"></label><label class="B">Athlète 2<input id="nb" maxlength="14" autocomplete="off"></label></div>
<div class="step"><div>Durée d'un relais vélo<small id="bkn"></small></div><span><button id="bm" aria-label="Moins de vélo">−</button><b id="bkv"></b><button id="bp" aria-label="Plus de vélo">+</button></span></div>
<div class="step"><div>Volume athlète 2<small>en % de l'athlète 1</small></div><span><button id="pm" aria-label="Moins de volume">−</button><b id="pct"></b><button id="pp" aria-label="Plus de volume">+</button></span></div>
<div class="step"><div>Sauts<small>Coupe-les si un mollet ou un genou tire</small></div><button class="tog" id="jump"></button></div>
<div class="step"><div>Annonces vocales<small>En plus de la cloche</small></div><button class="tog" id="voice"></button></div>
</div>

<style>
#list{list-style:none;padding:0;margin:20px 0 0;display:grid;gap:18px;align-items:start}
@media(min-width:760px){#list{grid-template-columns:1fr 1fr}}
#list li{background:var(--card);border-radius:26px;overflow:hidden}
.pic{position:relative;overflow:hidden;clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),0 100%)}
.pic canvas{height:210px}
.pic .n{position:absolute;left:14px;top:12px;font-size:64px;line-height:.9;color:var(--ink)}
.pic b{position:absolute;left:16px;right:92px;bottom:30px;font-size:clamp(23px,6.4vw,30px);overflow-wrap:anywhere;text-shadow:0 0 18px #121113,0 0 6px #121113}
.pic .play{position:absolute;right:20px;bottom:36px}
.info{padding:8px 16px 18px}
.cnt{display:flex;gap:8px;align-items:center;padding-left:4px}
.cnt em{font-weight:700;font-size:20px;font-style:normal;padding:7px 12px;border-radius:12px;min-width:62px;text-align:center;transform:skewX(-9deg)}
.cnt .row{margin-left:auto;transform:skewX(-9deg)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chips button{font-size:14px;font-weight:500;min-height:44px;padding:6px 13px 6px 11px;border-radius:12px;display:flex;align-items:center;gap:8px;text-align:left}
.chips button::before{content:"";width:9px;height:11px;flex:none;background:var(--go);clip-path:polygon(0 0,100% 50%,0 100%)}
.chips .no::before{display:none}
.ed{margin-top:18px}.ed .ln,.ed .hd{display:grid;grid-template-columns:1fr 54px 54px 44px;gap:6px;align-items:center;margin-bottom:6px}
.ed .hd{font-size:14px;font-weight:700;text-align:center}.ed .hd span{overflow:hidden;text-overflow:ellipsis}.ed .hd span:first-child{text-align:left}
.ed input{width:100%;min-height:46px;border:0;border-radius:12px;text-align:center;font-size:19px;font-weight:700;padding:0 2px;appearance:textfield;-moz-appearance:textfield}
.ed input::-webkit-inner-spin-button{display:none}
.ed .nm,.ed .tn input{text-align:left;font-size:16px;font-weight:500;padding:0 9px;background:#2b292e}
.ed .tn{display:block;font-size:14px;margin-bottom:14px}
.ed .del{min-height:46px;padding:0;font-size:24px;line-height:1}
.ed .bt{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
</style>
<div class="wrap"><h2>Les 7 stations</h2><small>Lecture : la démo de l'exercice, muscles actifs en clair. Modifier : tes exercices et tes chiffres.</small><ol id="list"></ol></div>

<style>
#bal{display:grid;gap:10px;margin:18px 0 14px}
#bal div{display:grid;grid-template-columns:104px 1fr 44px;gap:10px;align-items:center}
#bal i{display:block;height:26px;background:var(--a);border-radius:8px;min-width:6px;transform:skewX(-9deg)}#bal b{text-align:right}
#go{position:sticky;bottom:0;z-index:3;padding:12px 24px max(14px,env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--bg) 34%)}
#go button{display:block;width:100%;max-width:640px;margin:auto}
</style>
<div class="wrap"><h2 id="balt"></h2><div id="bal"></div><small>Répétitions de l'athlète 1 par zone, hors vélo et gainage. Un burpee compte pour les cuisses et la poussée. Un exercice que l'app ne reconnaît pas reste compté dans la zone de celui qu'il remplace.</small></div>
<div id="go"><button class="cta" id="start">Lancer la séance</button></div>
</section>

<section id="live" hidden>
<style>
#live{min-height:100dvh;display:flex;flex-direction:column}
.top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(9px,env(safe-area-inset-top)) 16px 9px}
.prog{height:5px;background:var(--line)}.prog i{display:block;height:100%;background:var(--go)}
#bike{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 16px 34px;clip-path:polygon(0 0,100% 0,100% calc(100% - 24px),0 100%)}
#bike.A{background:var(--card) var(--ba) center/cover;color:var(--ink)}#bike.B{background:var(--card) var(--bb) center/cover;color:var(--ink)}
#bike h3{font-size:19px;overflow-wrap:anywhere}#bike p{font-size:14px;margin-top:4px}
#bike h3,#bike p,#clock{text-shadow:0 0 14px #121113,0 0 5px #121113}
#clock{font-size:clamp(50px,15.5vw,92px);font-feature-settings:"tnum";white-space:nowrap}
#work{flex:1;background:none;color:var(--ink);padding-bottom:14px;margin-top:-24px}
#work .stage{position:relative}#lc{height:clamp(200px,31dvh,340px);cursor:pointer}
.stage>div{position:absolute;left:16px;right:88px;bottom:10px;text-shadow:0 0 16px #121113,0 0 5px #121113;pointer-events:none}
#work h3{font-size:clamp(26px,7.6vw,44px);overflow-wrap:anywhere}
#work.A h3,#work.A #wn{color:var(--a)}#work.B h3,#work.B #wn{color:var(--b)}#wn{font-weight:700}
.stage .play{position:absolute;right:20px;bottom:14px}
#wm{padding:8px 16px 0;font-size:14px;color:var(--soft)}#wm:empty{display:none}
#sets{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 20px 0}
#sets button{min-height:70px;text-align:left;line-height:1.2;overflow-wrap:anywhere;font-weight:500;font-size:15px;transform:skewX(-6deg);border-radius:16px;border:2px solid transparent}
#sets button b{display:block;font:700 27px/1.05 Rubik,sans-serif}
#work.A #sets .ok{background:var(--a);color:var(--on)}#work.B #sets .ok{background:var(--b);color:var(--on)}
#sets button.run{border-color:var(--go);color:var(--go)}
.bot{padding:10px 20px max(14px,env(safe-area-inset-bottom));display:grid;grid-template-columns:auto 1fr;gap:10px;position:sticky;bottom:0;background:var(--bg)}
.bot button{min-height:58px;transform:skewX(-9deg);border-radius:16px}
#next.hot{background:var(--go);color:var(--on)}
#swap{position:fixed;inset:0;background:var(--bg);display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:20px 24px max(24px,env(safe-area-inset-bottom));z-index:5;overflow:auto}
#sv{position:absolute;inset:0;height:62%;clip-path:polygon(0 0,100% 0,100% 84%,0 100%)}
#swap>:not(canvas){position:relative}
#sc{font-size:min(44vw,210px);line-height:.85;color:var(--go);text-shadow:0 0 30px #121113}
#swap h2{font-size:clamp(34px,10vw,56px);text-shadow:0 0 16px #121113}
#swap p{border-radius:16px;padding:13px 18px;font-size:18px;font-weight:700;transform:skewX(-6deg)}
#pz{position:fixed;inset:0;background:var(--card) var(--bb) center/cover;z-index:6;display:grid;align-content:center;gap:12px;padding:24px}
#pz h2{font-size:44px;margin-bottom:8px}#pz button{transform:skewX(-6deg);min-height:56px}
</style>
<div class="top"><span id="where"></span><b id="tot"></b></div>
<div class="prog"><i id="pr"></i></div>
<section id="bike"><div><h3 id="bn"></h3><p id="bt"></p></div><div class="big" id="clock"></div></section>
<section id="work"><div class="stage"><canvas id="lc" aria-hidden="true"></canvas><div><p id="wn"></p><h3 id="wt"></h3><p id="lt"></p></div><button class="play" id="lp" aria-label="Voir la démo de l'exercice"></button></div><p id="wm"></p><div id="sets"></div></section>
<div class="bot"><button id="pause">Pause</button><button id="next">Passer le relais</button></div>
<div id="swap" hidden><canvas id="sv" aria-hidden="true"></canvas><div class="big" id="sc"></div><h2 id="st"></h2><p id="s1"></p><p id="s2"></p><button class="cta" id="sgo">On y va</button></div>
<div id="pz" hidden><h2>En pause</h2><button class="cta" id="res">Reprendre</button><button id="prev">Revenir au relais précédent</button><button id="redo">Recommencer ce relais</button><button id="leave">Fermer et reprendre plus tard</button><button id="quit">Terminer la séance</button></div>
</section>

<section id="end" hidden>
<style>
.fin{position:relative;overflow:hidden;clip-path:polygon(0 0,100% 0,100% calc(100% - 40px),0 100%)}#ec{height:min(105vw,440px)}
.fin div{position:absolute;left:16px;bottom:38px;text-shadow:0 0 20px #121113,0 0 6px #121113}
.fin h1{font-size:clamp(28px,8vw,48px)}#ett{font-size:clamp(58px,18vw,130px);color:var(--go);white-space:nowrap}
#et{list-style:none;padding:0;margin:18px 0 10px}#et li{display:grid;grid-template-columns:1fr 78px 78px;gap:10px;align-items:center;padding:7px 4px 7px 0;font-weight:500}
#et em{font-style:normal;font-weight:700;text-align:center;border-radius:12px;padding:7px 2px;transform:skewX(-9deg)}
#end .wrap button{width:100%;margin-top:12px}
#cr{display:grid;gap:4px;margin-top:18px}#cr label{display:flex;gap:12px;align-items:center;min-height:44px}#cr input{width:22px;height:22px;flex:none;accent-color:var(--go)}
</style>
<div class="fin"><canvas id="ec" aria-hidden="true"></canvas><div><h1>Séance bouclée</h1><p class="big" id="ett"></p></div></div>
<div class="wrap"><p id="er"></p><ul id="et"></ul><small>Temps passé sur chaque station.</small><div id="cr"></div><button class="cta" id="save">Enregistrer</button><button id="copy">Copier le résumé</button><button id="new">Ne pas enregistrer</button></div>
</section>

<style>
#demo{position:fixed;inset:0;z-index:9;background:var(--bg);overflow:auto;display:flex;flex-direction:column}
#dc{height:54dvh;min-height:250px;flex:none;cursor:pointer;clip-path:polygon(0 0,100% 0,100% calc(100% - 34px),0 100%)}
#dx{position:absolute;right:16px;top:max(14px,env(safe-area-inset-top));transform:skewX(-9deg);background:#2b292ecc}
.dt{padding:0 20px 24px;margin-top:-62px;position:relative;width:100%;max-width:720px;align-self:center;display:grid;gap:12px}
.dt h2{font-size:clamp(28px,8.4vw,50px);text-shadow:0 0 18px #121113,0 0 6px #121113;overflow-wrap:anywhere}
#ds{font-weight:700;text-shadow:0 0 10px #121113,0 0 4px #121113}#dm{color:var(--go);font-weight:700}
#dl{margin:0;padding:0;list-style:none;display:grid;gap:6px}#dl li{padding-left:22px;position:relative}
#dl li::before{content:"";position:absolute;left:0;top:7px;width:11px;height:11px;border-radius:4px;background:var(--a);transform:skewX(-9deg)}
.ct{display:flex;gap:10px;align-items:center;margin-top:6px}.ct button:not(.play){transform:skewX(-9deg);min-height:56px}
#dr{flex:1}#dr[aria-pressed=true]{background:var(--ink);color:var(--on)}
#db,#df{width:56px;padding:0;font-size:24px}
</style>
<div id="demo" role="dialog" aria-modal="true" aria-labelledby="dn" hidden><canvas id="dc" aria-hidden="true"></canvas><button id="dx">Fermer</button>
<div class="dt"><div><p id="ds"></p><h2 id="dn"></h2></div><p id="dm"></p><ul id="dl"></ul><div class="ct"><button class="play" id="dp"></button><button id="dr">Ralenti</button><button id="db" aria-label="Exercice précédent">‹</button><button id="df" aria-label="Exercice suivant">›</button></div></div></div>`;

  /* ---------- séance ---------- */
  function app(root, api){
const $=i=>root.getElementById(i);
const mmss=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
// set: [nom, quantité, zones, secondes par rep, {j: remplacement sans saut, s: 1 si en secondes}]
const Q='Cuisses',P='Poussée',D='Dos, tirage',C='Fessiers, ischios',T='Abdos';
const times=(n,s)=>Array.from({length:n},()=>s);
const SQ=n=>[['Air squats',n,[Q],2],['Squats sautés',n,[Q],2,{j:'Air squats lents'}],['Squats lestés',n,[Q],2.4],['Squats sumo',n,[Q],2.2]];
const FE=n=>[['Fentes',n,[Q],2.2],['Fentes sautées',n,[Q],1.8,{j:'Fentes arrière'}],['Fentes lestées',n,[Q],2.6],['Fentes',n,[Q],2.2]];
const BU=n=>['Burpees',n,[Q,P],4.4,{j:'Burpees sans saut'}];
const AB=n=>[['Crunchs',n,[T],1.6],['Crunchs croisés',n,[T],1.6],['Relevés de jambes',n,[T],2],['Russian twists',n,[T],1.4],['Ciseaux',n,[T],1.3],['Toucher de talons',n,[T],1.3]];
const PLAN={
eq:[
 ['Squats','Jambes, comme le sled push',[...SQ(30),['Air squats',30,[Q],2]]],
 ['Pompes','Pecs et triceps, sur les genoux si besoin',times(5,['Pompes',25,[P],2.1])],
 ['Fentes','Pas alternés, total des deux jambes',[...FE(20).slice(0,3),['Fentes croisées',20,[Q],2.4],['Fentes',20,[Q],2.2]]],
 ['Tirage haltères','Dos plat, un haltère par main. Comme le rameur et le sled pull',[['Rowing penché',20,[D],2.2],['Soulevé jambes tendues',20,[C],2.8],['Rowing penché',20,[D],2.2],['Soulevé jambes tendues',20,[C],2.8],['Rowing penché',20,[D],2.2]]],
 ['Abdos','Toute la sangle',[['Crunchs',30,[T],1.6],['Crunchs jambes en l\'air',30,[T],1.6],['Relevés de jambes',20,[T],2],['Russian twists',40,[T],1.4],['Toucher de talons',60,[T],1.3]]],
 ['Burpees','Rythme régulier dès la première série',times(5,BU(12))],
 ['Gainage','Touche une position pour lancer son chrono',[['Planche',60,[],1,{s:1}],['Latéral gauche',60,[],1,{s:1}],['Latéral droit',60,[],1,{s:1}],['Superman',60,[],1,{s:1}],['Hollow',60,[],1,{s:1}]]]
],
or:[
 ['Pompes','Pecs et triceps, sur les genoux si besoin',times(10,['Pompes',15,[P],2.1])],
 ['Abdos','Toute la sangle',AB(50)],
 ['Squats','Jambes',SQ(50)],
 ['Burpees','Rythme régulier dès la première série',times(10,BU(10))],
 ['Fentes','Pas alternés, total des deux jambes',FE(40)],
 ['Haltères','Un haltère par main',[['Rowing penché',25,[D],2.2],['Développé épaules',25,[P],2.4],['Soulevé jambes tendues',25,[C],2.8],['Curls biceps',25,[D],2.2],['Oiseau',25,[D],2.2]]],
 ['Gainage','Touche une position pour lancer son chrono',[['Planche',60,[],1,{s:1}],['Latéral gauche',60,[],1,{s:1}],['Latéral droit',60,[],1,{s:1}],['Superman',60,[],1,{s:1}],['Planche',60,[],1,{s:1}]]]
]};
const KEYS=['v','bike','na','nb','pct','jump','voice','ov'];
let Z={...api.cfg(),run:api.run()},ctx=null,wl=null,lastBeep='',iv=0;
// réglages → S.prepaCfg (synchronisés avec le compte) ; séance en cours → sur cet appareil seulement
const setg=()=>JSON.stringify(KEYS.map(k=>Z[k]));
let was=setg();
const save=()=>{const g=setg();if(g!==was){was=g;api.setCfg(Object.fromEntries(KEYS.map(k=>[k,Z[k]])))}api.setRun(Z.run)};
const name=w=>w?(Z.nb.trim()||'Binôme'):(Z.na.trim()||api.me());
const cl=w=>w?'B':'A';
// chiffres modifiés : Z.ov['version-station'] = {x: séries ajoutées, d: [séries supprimées], q: {'série-athlète': valeur}, n: {série: nom}, t: nom de station}
const ov=i=>Z.ov[Z.v+'-'+i]||{};
const rows=i=>{const b=PLAN[Z.v][i][2];return b.concat(Array.from({length:ov(i).x||0},()=>b[b.length-1]))};
const gone=(i,j)=>(ov(i).d||[]).includes(j);
const qty=(i,j,w)=>{if(gone(i,j))return 0;const q=ov(i).q||{},[,n,,,o={}]=rows(i)[j],own=q[j+'-'+w];if(own!=null)return own;
 const a=q[j+'-0'],p=w?Z.pct/100:1,f=(a==null&&Z.v==='eq'?Z.bike/5:1)*p,k=f===1?1:o.s?5:2,v=(a??n)*f;return a===0?0:Math.max(1,Math.round(v/k)*k)};
const own=(i,j)=>(ov(i).n?.[j]||'').trim();
const zone=(i,j)=>{const k=own(i,j)&&PrepaFig.keyOf(own(i,j));return k?PrepaFig.EX[k].z:rows(i)[j][2]};
const lab=(i,j)=>{const x=rows(i)[j];return own(i,j)||(!Z.jump&&x[4]?.j?x[4].j:x[0])};
const title=i=>(ov(i).t||'').trim()||PLAN[Z.v][i][0];
const station=(i,w)=>{const[n0,m0,b]=PLAN[Z.v][i],n=title(i),m=n===n0?m0:'';return{n,m,sec:!!b[0][4]?.s,sets:rows(i).map((x,j)=>({n:lab(i,j),c:!!own(i,j),q:qty(i,j,w),z:zone(i,j),k:PrepaFig.keyOf(lab(i,j)),t:x[3],s:!!x[4]?.s})).filter(x=>x.q>0).map(x=>x.c&&PrepaFig.EX[x.k]?.hold?{...x,s:true,t:1}:x)}};
const allSec=s=>s.sec||s.sets.length>0&&s.sets.every(x=>x.s);
const vol=s=>s.sets.reduce((a,x)=>a+(x.s&&!allSec(s)?0:x.q),0);
const volTxt=s=>allSec(s)?mmss(vol(s)):vol(s);
const est=s=>s.sets.reduce((a,x)=>a+x.q*x.t,0)+(s.sets.length-1)*(Z.v==='eq'?8:15);
// relais : bike = qui pédale, st = station de l'autre (-1 : échauffement ou étirements)
const LEGS=[{bike:1,st:-1}];for(let i=0;i<7;i++)LEGS.push({bike:0,st:i},{bike:1,st:i});LEGS.push({bike:0,st:-1});
const legEst=l=>l.st<0?Z.bike*60:Math.max(Z.bike*60,est(station(l.st,1-l.bike)));

/* ---------- réglages ---------- */
let open=-1,shown='';
const FACE={po:0,ss:1.3,fs:.55,bu:2.1,bn:0,cx:.2,tw:.1,ro:1.1,pl:0};
function setup(){
 $('setup').hidden=false;$('live').hidden=$('end').hidden=true;
 const tot=LEGS.reduce((a,l)=>a+legEst(l),0)+16*5,h=Math.round(tot/300)*5;
 $('sum').textContent=`16 relais, environ ${h>=60?Math.floor(h/60)+' h '+String(h%60).padStart(2,'0'):h+' min'}. L'un pédale, l'autre fait la station, puis vous échangez.`;
 $('tape').innerHTML=LEGS.map(l=>{const c=w=>w===l.bike?`<i class="${cl(w)}"></i>`:l.st<0?'<i></i>':`<i class="w ${cl(w)}">${l.st+1}</i>`;return`<div>${c(0)}${c(1)}</div>`}).join('');
 for(const b of $('ver').children)b.setAttribute('aria-pressed',b.dataset.v===Z.v);
 $('bkv').textContent=Z.bike+' min';
 $('bkn').textContent=Z.v==='eq'?'Les répétitions s\'adaptent, sauf celles que tu as modifiées.':'Les répétitions ne changent pas : le vélo continue jusqu\'à la fin de la station.';
 for(const k of['na','nb'])if(root.activeElement!==$(k)){$(k).value=Z[k];$(k).placeholder=k==='na'?api.me():'Binôme'}
 $('pct').textContent=Z.pct+' %';
 for(const k of['jump','voice']){$(k).textContent=Z[k]?'Oui':'Non';$(k).setAttribute('aria-pressed',Z[k])}
 const sig=Z.v+open+JSON.stringify(PLAN[Z.v].map((_,i)=>[ov(i).x,ov(i).d]))+Z.jump;
 if(sig!==shown){shown=sig;$('list').innerHTML=PLAN[Z.v].map((p,i)=>`<li${open===i?' class="op"':''}><div class="pic"><canvas id="c${i}" aria-hidden="true"></canvas><span class="n big">${i+1}</span><b class="big" id="t${i}"></b><button class="play" data-p="${i}" aria-label="Voir la démo de la station ${i+1}"></button></div><div class="info"><div class="cnt"><em class="A" id="v${i}-0"></em><em class="B" id="v${i}-1"></em><button class="row" data-o="${i}" aria-expanded="${open===i}">${open===i?'Fermer':'Modifier'}</button></div><div class="chips" id="d${i}"></div>${open===i?`<div class="ed"><label class="tn" for="tn">Nom de la station<input id="tn" maxlength="24" autocomplete="off"></label><div class="hd"><span>Exercice${p[2][0][4]?.s?' (secondes)':''}</span><span id="h0"></span><span id="h1"></span></div>${rows(i).map((x,j)=>gone(i,j)?'':`<div class="ln"><input class="nm" id="n-${j}" maxlength="40" autocomplete="off" aria-label="Nom de l'exercice, série ${j+1}">${[0,1].map(w=>`<input class="${cl(w)}" id="q-${j}-${w}" type="number" inputmode="numeric" min="0" max="999" aria-label="Série ${j+1}, athlète ${w+1}">`).join('')}<button class="del" data-d="${j}" aria-label="Supprimer la série ${j+1}">×</button></div>`).join('')}<small>× supprime la série. Une case vidée reprend la valeur proposée. Hollow, planche et superman se comptent en secondes.</small><div class="bt"><button data-x="1">Ajouter une série</button><button data-x="0">Revenir au départ</button></div></div>`:''}</div></li>`).join('')}
 PLAN[Z.v].forEach((_,i)=>{$('t'+i).textContent=title(i);const a=station(i,0),g=[];a.sets.forEach((x,q)=>{const t=(x.s?mmss(x.q):x.q)+' '+(x.c?x.n:x.n.toLowerCase()),l=g[g.length-1];l&&l.t===t?l.k++:g.push({t,k:1,q,e:x.k})});
  $('d'+i).innerHTML=g.map(x=>`<button data-s="${i}" data-q="${x.q}"${x.e?'':' class="no"'}>${esc((x.k>1?x.k+' × ':'')+x.t)}</button>`).join('')||'<small>Station vide : récupération</small>';$(`v${i}-0`).textContent=volTxt(a);$(`v${i}-1`).textContent=volTxt(station(i,1));
  const c=$('c'+i),k=(a.sets.find(x=>x.k)||{}).k||'';if(c.dataset.k!==k){c.dataset.k=k;PrepaFig.still(c,k,i%2,{at:FACE[k]??1,roll:i%2?5:-7,zoom:1.02,dx:.1,halo:5})}});
 if(open>=0){const put=(id,v)=>{const e=$(id);if(e&&e!==root.activeElement)e.value=v};put('tn',title(open));rows(open).forEach((_,j)=>put('n-'+j,lab(open,j)));$('h0').textContent=name(0);$('h1').textContent=name(1);rows(open).forEach((_,j)=>[0,1].forEach(w=>{const e=$(`q-${j}-${w}`);if(e&&e!==root.activeElement)e.value=qty(open,j,w)}))}
 const z={[Q]:0,[P]:0,[T]:0,[D]:0,[C]:0};PLAN[Z.v].forEach((_,i)=>station(i,0).sets.forEach(x=>!x.s&&x.z.forEach(k=>z[k]+=x.q)));
 const mx=Math.max(1,...Object.values(z));
 $('bal').innerHTML=Object.entries(z).map(([k,n])=>`<div><span>${k}</span><i style="width:${n/mx*100}%"></i><b>${n}</b></div>`).join('');
 $('balt').textContent='Les cuisses font '+(z[Q]/Math.max(1,z[D]+z[C])).toFixed(1).replace('.',',')+' fois le volume du dos et des ischios';
}
const chg=f=>{f();save();setup()};
$('ver').onclick=e=>{const v=e.target.dataset.v;v&&chg(()=>{Z.v=v;open=-1})};
$('bm').onclick=()=>chg(()=>Z.bike=Math.max(1,Z.bike-1));$('bp').onclick=()=>chg(()=>Z.bike=Math.min(20,Z.bike+1));
$('list').onclick=e=>{const p=e.target.closest('[data-p]'),c=e.target.closest('[data-s]');if(p||c){const i=+(p?p.dataset.p:c.dataset.s),w=i%2;return demo(title(i),station(i,0).sets,c?+c.dataset.q:0,w)}
 const o=e.target.closest('[data-o]'),x=e.target.closest('[data-x]'),d=e.target.closest('[data-d]');
 if(o)chg(()=>open=open===+o.dataset.o?-1:+o.dataset.o);
 if(d)chg(()=>{const k=Z.v+'-'+open,c=Z.ov[k]=Z.ov[k]||{};c.d=[...(c.d||[]),+d.dataset.d]});
 if(x)chg(()=>{const k=Z.v+'-'+open,c=Z.ov[k]||{};if(x.dataset.x==='0')return void delete Z.ov[k];
  const n=rows(open).length,vis=rows(open).map((_,j)=>j).filter(j=>!gone(open,j)),l=vis[vis.length-1];if(vis.length>=20)return;
  c.q=c.q||{};for(const w of[0,1])if(c.q[l+'-'+w]!=null)c.q[n+'-'+w]=c.q[l+'-'+w];
  if(own(open,l))(c.n=c.n||{})[n]=own(open,l);
  c.x=(c.x||0)+1;Z.ov[k]=c})};
$('list').oninput=e=>{const nm=e.target.id.match(/^n-(\d+)$/);if(nm||e.target.id==='tn'){const k=Z.v+'-'+open,c=Z.ov[k]=Z.ov[k]||{},v=e.target.value;
  if(nm)(c.n=c.n||{})[nm[1]]=v;else c.t=v;save();return setup()}
 const m=e.target.id.match(/^q-(\d+-[01])$/);if(!m)return;const k=Z.v+'-'+open,c=Z.ov[k]=Z.ov[k]||{};c.q=c.q||{};
 if(e.target.value==='')delete c.q[m[1]];else c.q[m[1]]=Math.min(999,Math.max(0,Math.round(+e.target.value)||0));save();setup()};
$('list').addEventListener('focusin',e=>e.target.select?.());$('list').addEventListener('focusout',()=>setTimeout(()=>{if(!$('setup').hidden)setup()}));
$('na').oninput=e=>{Z.na=e.target.value;save()};$('nb').oninput=e=>{Z.nb=e.target.value;save()};
$('pm').onclick=()=>chg(()=>Z.pct=Math.max(30,Z.pct-5));$('pp').onclick=()=>chg(()=>Z.pct=Math.min(120,Z.pct+5));
$('jump').onclick=()=>chg(()=>Z.jump=!Z.jump);$('voice').onclick=()=>chg(()=>Z.voice=!Z.voice);

/* ---------- démo ---------- */
let dm=null;
function demo(n,sets,at,pal){const seen=[],it=[];let start=0;sets.forEach((x,q)=>{let k=seen.indexOf(x.n);if(k<0){k=seen.push(x.n)-1;it.push({n:x.n,k:x.k})}if(q===at)start=k});if(!it.length)return;
 dm={n,it,i:start,pal,slow:false,back:root.activeElement};$('demo').hidden=false;api.lock(true);pose(true);$('dx').focus()}
function pose(fresh){const x=dm.it[dm.i],e=PrepaFig.EX[x.k],c=$('dc');if(fresh)PrepaFig.views.delete(c);
 $('dn').textContent=x.n;$('ds').textContent=dm.n+(dm.it.length>1?`, ${dm.i+1} sur ${dm.it.length}`:'');
 $('dm').textContent=e?e.m:'';$('dl').innerHTML=(e?e.c:['Pas de démo pour ce nom.','Essaie un nom courant : squat, pompe, fente, rowing, curl, crunch, hollow, planche, pont, jumping jack, mountain climber, thruster.']).map(t=>`<li>${esc(t)}</li>`).join('');
 PrepaFig.show(c,x.k||'',dm.pal,{play:true,roll:-4,zoom:.94,dy:-.07,speed:dm.slow?.4:1,halo:6});
 for(const b of['db','df'])$(b).hidden=dm.it.length<2;lab2()}
function lab2(){const v=PrepaFig.views.get($('dc'));$('dp').className='play'+(v.play?' on':'');$('dp').setAttribute('aria-label',v.play?'Mettre la démo en pause':'Lire la démo');$('dr').setAttribute('aria-pressed',dm.slow)}
function shut(){if(!dm)return;const b=dm.back;dm=null;$('demo').hidden=true;api.lock(false);PrepaFig.views.delete($('dc'));b?.isConnected&&b.focus?.()}
$('dx').onclick=shut;$('dp').onclick=$('dc').onclick=()=>{const v=PrepaFig.views.get($('dc'));v.play=!v.play;lab2()};
$('dr').onclick=()=>{dm.slow=!dm.slow;PrepaFig.views.get($('dc')).o.speed=dm.slow?.4:1;lab2()};
const turn=d=>{dm.i=(dm.i+d+dm.it.length)%dm.it.length;pose(true)};$('db').onclick=()=>turn(-1);$('df').onclick=()=>turn(1);
root.addEventListener('keydown',e=>{if(dm&&dm.it.length>1&&e.key==='ArrowRight')turn(1);if(dm&&dm.it.length>1&&e.key==='ArrowLeft')turn(-1)});
/* démo de la séance : suit la première série à faire */
function follow(){const r=Z.run,l=LEGS[r.leg],w=work(),o=1-l.bike;let q=0,x;
 if(w){q=r.hold?w.sets.findIndex((_,i)=>i===r.hold.i):r.sets.findIndex(v=>!v);if(q<0)q=w.sets.length-1;x=w.sets[q]}else x=r.leg?{n:'Étirements',k:'et'}:{n:'Échauffement',k:'hk'};
 cur={n:w?w.n:x.n,sets:w?w.sets:[x],q:Math.max(0,q),pal:o};const k=x?.k||'';
 $('lt').textContent=x&&w?x.n:'';PrepaFig.show($('lc'),k,o,{roll:-5,halo:6,play:PrepaFig.views.get($('lc'))?.play??!PrepaFig.calm});
 if(r.ph==='swap')PrepaFig.show($('sv'),k,o,{roll:-7,halo:6,zoom:1.15});else PrepaFig.views.delete($('sv'))}
let cur=null;$('lp').onclick=$('lc').onclick=()=>cur&&demo(cur.n,cur.sets,cur.q,cur.pal);

/* ---------- son ---------- */
function wake(){
 try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch{}
 try{if(!wl)navigator.wakeLock?.request('screen').then(l=>{wl=l;l.onrelease=()=>wl=null}).catch(()=>{})}catch{}
}
function beep(f=880,d=.15,at=0){try{if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+at;o.frequency.value=f;g.gain.setValueAtTime(.5,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+d)}catch{}}
function bell(){beep(1175,.6);beep(1175,.6,.35);beep(1568,1,.7);try{navigator.vibrate?.([200,100,200])}catch{}}
function say(t){if(!Z.voice)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='fr-FR';speechSynthesis.speak(u)}catch{}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Z.run&&!Z.run.paused&&!Z.run.fin)wake()},{signal:api.signal});

/* ---------- séance ---------- */
const now=()=>Date.now();
const el=()=>{const r=Z.run;return((r.paused||now())-r.t0)/1000};         // temps dans la phase
const doneAll=()=>{const l=LEGS[Z.run.leg];return l.st<0||Z.run.sets.every(Boolean)};
const work=()=>{const l=LEGS[Z.run.leg];return l.st<0?null:station(l.st,1-l.bike)};
function toSwap(leg){shut();const r=Z.run;r.leg=leg;r.ph='swap';r.t0=now();r.paused=0;r.hold=null;r.rang=false;r.sets=LEGS[leg].st<0?[]:work().sets.map(()=>false);save();live();
 const l=LEGS[leg],w=work();say(`${name(l.bike)} au vélo. ${name(1-l.bike)}, ${w?w.n:leg?'étirements':'échauffement'}.`)}
function begin(){const r=Z.run;if(r.ph!=='swap')return;r.ph='leg';r.t0=now();beep(1568,.7);save();live()}
// ce qui a été fait pendant un relais : durée, reps, détail par exercice (ex : [nom, quantité, 1 si secondes])
const note=(t,w)=>{const ex=w?w.sets.filter((x,i)=>Z.run.sets[i]).map(x=>[x.n,x.q,x.s?1:0]):[];return{t,reps:ex.reduce((a,x)=>a+(x[2]?0:x[1]),0),ex}};
function relay(){const r=Z.run,w=work();if(r.ph!=='leg')return;const t=el();
 r.log[r.leg]=note(t,w);
 bell();if(r.leg>=LEGS.length-1)return finish();toSwap(r.leg+1)}
function finish(){shut();const r=Z.run;r.fin=true;if(r.ph==='leg'&&!r.log[r.leg]&&r.sets.some(Boolean))r.log[r.leg]=note(el(),work());
 r.total=r.log.reduce((a,x)=>a+(x?x.t:0),0);save();say('Séance terminée, bravo !');end()}
$('start').onclick=()=>{wake();PrepaFig.views.delete($('lc'));Z.run={leg:0,log:[]};toSwap(0);api.top()};
$('sgo').onclick=()=>{wake();begin()};
$('next').onclick=()=>{wake();relay()};
$('pause').onclick=()=>{Z.run.paused=now();save();live()};
$('res').onclick=()=>{wake();const r=Z.run;r.t0+=now()-r.paused;r.paused=0;save();live()};
$('prev').onclick=()=>toSwap(Math.max(0,Z.run.leg-1));
$('redo').onclick=()=>toSwap(Z.run.leg);
$('leave').onclick=()=>api.close();
let sure=0;$('quit').onclick=()=>{if(!sure){sure=1;$('quit').textContent='Touche encore pour terminer';setTimeout(()=>{sure=0;$('quit').textContent='Terminer la séance'},3000);return}finish()};
$('sets').onclick=e=>{const b=e.target.closest('button');if(!b)return;wake();const i=+b.dataset.i,r=Z.run,x=work().sets[i];
 if(r.sets[i])r.sets[i]=false;
 else if(x.s){r.hold=r.hold&&r.hold.i===i?null:{i,e:el()};beep()}
 else{r.sets[i]=true;beep(660,.1)}
 save();drawSets();tick()};
function drawSets(){const r=Z.run,w=work();$('sets').innerHTML=w?w.sets.map((x,i)=>{const h=r.hold&&r.hold.i===i&&!r.sets[i];
 return`<button data-i="${i}" class="${r.sets[i]?'ok':h?'run':''}" aria-pressed="${!!r.sets[i]}"><b ${h?'id="hold"':''}>${x.s?mmss(x.q):x.q}</b>${esc(x.n)}${r.sets[i]?', fait':''}</button>`}).join(''):'';follow()}
function live(){
 const r=Z.run,l=LEGS[r.leg],o=1-l.bike,w=work();
 $('setup').hidden=$('end').hidden=true;$('live').hidden=false;
 $('where').textContent=`Relais ${r.leg+1} sur 16`;$('pr').style.width=r.leg/16*100+'%';
 $('bike').className=cl(l.bike);$('work').className=cl(o);
 $('bn').textContent=name(l.bike)+', vélo';
 $('wn').textContent=name(o);$('wt').textContent=w?w.n:r.leg?'Étirements':'Échauffement';
 $('wm').textContent=w?w.m:r.leg?'Quadriceps, fessiers, mollets, pecs : 45 s par zone.':'Cercles de bras, squats lents, rotations du buste, montées de genoux, quelques pompes faciles.';
 drawSets();
 $('swap').hidden=r.ph!=='swap';$('pz').hidden=!r.paused;
 if(r.ph==='swap'){$('st').textContent=r.leg?'On échange':'En place';for(const[i,t]of[['s1',`${name(l.bike)} : vélo ${Z.bike} min`],['s2',`${name(o)} : ${w?w.n.toLowerCase()+', '+volTxt(w):r.leg?'étirements':'échauffement'}`]])$(i).textContent=t;$('s1').className=cl(l.bike);$('s2').className=cl(o)}
 tick();
}
function tick(){
 const r=Z.run;if(!r||r.fin)return;
 if(!r.paused&&now()-(r.seen||0)>2000){r.seen=now();api.setRun(r)} // app fermée en pleine séance : on reprend à cet instant
 const e=el();$('tot').textContent=mmss(r.log.slice(0,r.leg).reduce((a,x)=>a+(x?x.t:0),0)+(r.ph==='leg'?e:0));
 if(r.ph==='swap'){const n=Math.ceil(5-e);$('sc').textContent=Math.max(0,n);
  if(!r.paused){if(n<=3&&n>0&&lastBeep!=='s'+r.leg+n){lastBeep='s'+r.leg+n;beep()}if(n<=0)begin()}return}
 const left=Z.bike*60-e,over=left<=0,all=doneAll();
 $('clock').textContent=over?'+'+mmss(-left):mmss(Math.ceil(left));
 $('bt').textContent=over?'Cloche passée, roule souple':left>Z.bike*60-45?'Mets-toi en route':left<60?'Dernière minute, relance':'Allure course, tu peux dire trois mots';
 $('next').className=over||all?'hot':'';
 $('next').textContent=over&&!all?'Finis ta série, puis relais':all&&!over&&LEGS[r.leg].st>=0?'Station finie, récupère':'Passer le relais';
 if(r.paused)return;
 if(r.hold){const x=work().sets[r.hold.i],h=x.q-(e-r.hold.e);if(h<=0){r.sets[r.hold.i]=true;r.hold=null;beep(1175,.5);save();drawSets()}else if($('hold'))$('hold').textContent=mmss(Math.ceil(h))}
 const n=Math.ceil(left);if(n<=3&&n>0&&lastBeep!=='l'+r.leg+n){lastBeep='l'+r.leg+n;beep()}
 if(over&&!r.rang){r.rang=true;save();if(!doneAll()){bell();say('Cloche. Finis ta série.')}}
 if(over&&doneAll())relay();
}
iv=setInterval(tick,200);

/* ---------- bilan ---------- */
let txt='';
function end(){
 const r=Z.run;$('setup').hidden=$('live').hidden=true;$('end').hidden=false;
 PrepaFig.show($('ec'),'jj',1,{roll:-8,zoom:1.2,dx:.14,halo:7});$('ett').textContent=r.total>=3600?Math.floor(r.total/3600)+' h '+String(Math.floor(r.total%3600/60)).padStart(2,'0'):mmss(r.total);
 const reps=[0,0];LEGS.forEach((l,i)=>{if(r.log[i]&&l.st>=0)reps[1-l.bike]+=r.log[i].reps});
 $('er').textContent=`${name(0)} : ${reps[0]} répétitions. ${name(1)} : ${reps[1]} répétitions.`;
 const res=PLAN[Z.v].map((s,i)=>{const t=w=>{const k=LEGS.findIndex(l=>l.st===i&&l.bike===1-w),g=r.log[k];return g?mmss(g.t):'–'};return[title(i),t(0),t(1)]});
 $('et').innerHTML=res.map(x=>`<li><span>${esc(x[0])}</span><em class="A">${x[1]}</em><em class="B">${x[2]}</em></li>`).join('');
 txt=`Prépa physique, ${$('ett').textContent}\n${$('er').textContent}\n`+res.map(x=>`${x[0]} : ${name(0)} ${x[1]}, ${name(1)} ${x[2]}`).join('\n');
 const mine=LEGS.flatMap((l,i)=>l.bike===1&&r.log[i]?.ex||[]),cr=api.credits(mine);
 $('cr').innerHTML=cr.map((c,i)=>`<label><input type="checkbox" id="k${i}" checked><span>Ajouter ${esc(c.label)} au défi « ${esc(c.name)} »</span></label>`).join('');
 $('save').onclick=()=>{const some=mine.length>0||r.total>=60,ids=cr.filter((c,i)=>$('k'+i).checked);Z.run=null;api.setRun(null);
  api.record(some?{dur:Math.round(r.total),reps:reps[0],mate:reps[1],sec:mine.reduce((a,x)=>a+(x[2]?x[1]:0),0)}:null,ids)};
}
$('copy').onclick=()=>navigator.clipboard.writeText(txt).then(()=>$('copy').textContent='Copié',()=>$('copy').textContent='Copie refusée par le navigateur');
let drop=0;$('new').onclick=()=>{if(!drop){drop=1;$('new').textContent='Touche encore pour ne rien garder';setTimeout(()=>{drop=0;$('new').textContent='Ne pas enregistrer'},3000);return}Z.run=null;save();setup();api.top()};

for(const[k,p,E]of[['--ba',0,[[.02,-.05,.5,.22,38,255],[.95,1.1,.7,.16,-24,170],[.6,-.1,.12,.3,40,215]]],['--bb',1,[[1,-.1,.55,.2,-30,250],[.05,1.08,.6,.17,22,190],[.5,1.12,.13,.24,60,235]]]])root.host.style.setProperty(k,`url(${PrepaFig.blob(480,300,p,E)})`);
PrepaFig.show($('h0c'),'hk',0,{at:.05,roll:9,zoom:1.3,dx:-.24,dy:.06,halo:7,speed:.6});PrepaFig.show($('h1c'),'ve',1,{at:.3,roll:9,zoom:1.32,dx:.2,dy:.1,halo:7,speed:.7});
$('close').onclick=()=>api.close();
if(!Z.run)setup();else if(Z.run.fin)end();else{if(!Z.run.paused)Z.run.paused=Math.max(Z.run.seen||0,Z.run.t0)||now();live()}
return{esc(){if(!dm)return false;shut();return true},stop(){clearInterval(iv);shut();if(Z.run&&!Z.run.fin&&!Z.run.paused)Z.run.paused=now();api.setRun(Z.run);PrepaFig.views.clear();try{speechSynthesis.cancel()}catch{}try{wl?.release()}catch{}try{ctx?.close()}catch{}}};
  }
  return { card, open, credits };
})();
