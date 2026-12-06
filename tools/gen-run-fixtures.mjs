// Génère les fixtures de course (format workout_laps.laps : { v, intervals, s:{ t, d, hr, alt } }) pour les tests d'analyse.
// Usage : node tools/gen-run-fixtures.mjs  → écrit tests/fixtures/run-*.json et trail-30k.json (déterministe).
import fs from 'fs';
const out = new URL('../tests/fixtures/', import.meta.url);
let seed = 7; const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647 - 0.5;
// segs : [durée s, allure s/km, FC cible, pente %] ; un point toutes les 5 s
function build(segs, { hr = true, alt = false } = {}){
  const t = [], d = [], h = [], a = []; let T = 0, D = 0, H = 110, A = 120;
  for (const [dur, pace, hrT, grade = 0] of segs) for (let k = 0; k < dur; k += 5) {
    const v = 1000/(pace*(1 + rnd()*0.02)); T += 5; D += v*5; H += (hrT - H)*0.08 + rnd(); A += v*5*grade/100;
    t.push(T); d.push(Math.round(D*10)/10); h.push(Math.round(H)); a.push(Math.round(A*10)/10);
  }
  const s = { t, d }; if (hr) s.hr = h; if (alt) s.alt = a; return { v:2, intervals:[], s };
}
const w = (name, o) => { fs.writeFileSync(new URL(name, out), JSON.stringify(o)); console.log('écrit', name, o.s.t.length, 'points'); };
// 6 × 1000 m cible 4'00/km faits en 3'45–3'50, récup 2 min trot
const rep = []; for (let i = 0; i < 6; i++) rep.push([1000*(225 + (i % 2)*5)/1000, 225 + (i % 2)*5, 172], [120, 400, 135]);
w('run-6x1000-fast.json', build([[900, 330, 140], ...rep, [600, 340, 135]]));
// sortie longue 90 min allure stable 5'20, FC qui dérive (+7 % en 2e moitié)
w('run-long-drift.json', build([[2700, 320, 142], [2700, 320, 152]]));
// footing 45 min sans FC
w('run-nohr.json', build([[2700, 330, 0]], { hr:false }));
// trail 30 km, 1 500 m D+ : alternance montées 10 % / descentes / plat
const tr = []; for (let i = 0; i < 6; i++) tr.push([1500, 600, 160, 10], [900, 330, 140, -10], [900, 360, 145, 0]);
w('trail-30k.json', build(tr, { alt:true }));
