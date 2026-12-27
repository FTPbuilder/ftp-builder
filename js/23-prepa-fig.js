"use strict";
/* ============ Prépa physique : silhouettes animées ============
   Démos des exercices en « caméra thermique » : un squelette 2D (poses clés + cinématique inverse) dessiné en niveaux de gris
   sur un canvas, puis coloré par palette avec du grain. Les zones chaudes (h) sont les muscles qui travaillent.
   Ajouter un exercice : une entrée dans EX (f = [durée, pose]…, h = zones, z = zone comptée, m = muscles, c = consignes,
   hold = se tient en secondes) et son nom dans RX. Aucune dépendance au reste de l'app. */
const PrepaFig = (() => {
/* ---------- silhouettes thermiques : poses, démos, grain ---------- */
const R=Math.PI/180,lerp=(a,b,t)=>a+(b-a)*t,mix=(a,b,t)=>typeof a==='number'?lerp(a,b,t):a.map((v,i)=>mix(v,b[i],t));
// pose de profil : bassin x,y ; t inclinaison du buste ; mains a (proche) b (loin) ; chevilles f, g ; kf/kg angle des pieds
const P=(o={})=>{const p={x:0,y:48,t:0,hd:0,tl:30,f:[1,2],g:[-1,2],kf:0,kg:0,a:[3,49],...o};p.b=o.b||[p.a[0]+2,p.a[1]+1];return p};
// corps droit de la cheville à l'épaule
const L=(ax,ay,sx,sy,o)=>{const d=Math.hypot(sx-ax,sy-ay),u=(sx-ax)/d,v=(sy-ay)/d;return P({x:sx-u*30,y:sy-v*30,t:Math.atan2(u,v)/R,f:[sx-u*76.2,sy-v*76.2],g:[sx-u*76.2-2,sy-v*76.2+1],kf:-75,kg:-75,...o})};
const F=o=>P({f:[7,2],g:[-7,2],a:[14,50],b:[-14,50],...o}); // de face
const sq=o=>P({x:-14,y:27,t:36,a:[30,50],...o}),st=o=>P({a:[25,72],...o});
const lu=(n,o)=>{const A=[20,2],B=[-24,8];return P({y:27,t:4,f:n?A:B,g:n?B:A,kf:n?0:-55,kg:n?-55:0,a:n?[-10,38]:[14,44],b:n?[14,44]:[-10,38],...o})};
const air=o=>P({y:63,f:[1,17],g:[-3,15],kf:-50,kg:-50,a:[-9,66],...o});
const hi=o=>L(-42,8,30,30,{a:[30,2],...o}),lo=o=>L(-42,8,33,11,{a:[30,2],...o});
const su=o=>P({x:4,y:6,t:-90,f:[30,2],g:[28,2],a:[-38,14],...o});
const B1=P({x:-12,y:21,t:68,a:[16,2],f:[2,2],g:[0,2]}),bh={a:[16,2]},BH=L(-56,8,16,30,bh),BL=L(-56,8,19,11,bh);
const sp=dy=>{const p=L(-48,6,25,20,{a:[33,2],b:[25,49],kf:-20,kg:-20});p.y+=dy;return p};
const G=['Cuisses'],V={v:[0,54,112,122]},LY={v:[2,24,104,66]},PL={v:[-3,22,122,64]};
// f: [durée, pose] ; h: zones chaudes ; z: zone comptée ; m: muscles ; c: consignes
const EX={
sq:{...V,f:[[.9,st()],[.25,sq()],[.7,sq()],[.2,st()]],h:'th gl',z:['Cuisses'],m:'Quadriceps, fessiers',c:['Pieds largeur d\'épaules, talons au sol','Descends hanches en arrière, dos droit','Genoux dans l\'axe des pieds']},
ss:{v:[0,60,112,134],f:[[.7,st()],[.12,sq({a:[-22,34]})],[.28,sq({a:[-22,34]})],[.3,air({y:72,f:[1,26],g:[-3,24]})],[.25,P({y:44,t:12})]],h:'th gl sh',z:['Cuisses'],m:'Quadriceps, fessiers, mollets',c:['Pousse fort dans le sol','Réception douce, genoux fléchis','Enchaîne sans pause en haut']},
sl:{...V,w:'v',f:[[1,P({a:[12,68]})],[.25,sq({t:28,a:[11,45]})],[.8,sq({t:28,a:[11,45]})],[.2,P({a:[12,68]})]],h:'th gl ab',z:['Cuisses'],m:'Quadriceps, fessiers, gainage',c:['Haltère collé à la poitrine','Coudes entre les genoux en bas','Buste haut, souffle en remontant']},
su:{...V,fv:1,f:[[1,F({y:42,f:[20,2],g:[-20,2],a:[2,62],b:[-2,62]})],[.25,F({y:25,f:[20,2],g:[-20,2],a:[2,44],b:[-2,44]})],[.8,F({y:25,f:[20,2],g:[-20,2],a:[2,44],b:[-2,44]})],[.2,F({y:42,f:[20,2],g:[-20,2],a:[2,62],b:[-2,62]})]],h:'th gl',z:['Cuisses'],m:'Adducteurs, fessiers, quadriceps',c:['Pieds très écartés, pointes ouvertes','Genoux poussés vers l\'extérieur','Buste vertical']},
po:{...PL,f:[[.8,hi()],[.15,lo()],[.6,lo()],[.15,hi()]],h:'ch ua',z:['Poussée'],m:'Pectoraux, triceps, épaules',c:['Corps aligné des talons à la tête','Coudes à 45°, poitrine près du sol','Sur les genoux si le dos se creuse']},
fe:{...V,f:[[.6,P()],[.2,lu(1)],[.6,lu(1)],[.2,P()],[.6,P()],[.2,lu(0)],[.6,lu(0)],[.2,P()]],h:'th gl',z:['Cuisses'],m:'Quadriceps, fessiers',c:['Grand pas, genou arrière près du sol','Genou avant au-dessus du pied','Pousse dans le talon avant']},
fs:{v:[0,58,112,130],f:[[.2,lu(1)],[.25,lu(1,{y:26})],[.22,P({y:62,f:[12,18],g:[-14,18],kf:-40,kg:-40})],[.2,P({y:62,f:[-14,18],g:[12,18],kf:-40,kg:-40})],[.2,lu(0)],[.25,lu(0,{y:26})],[.22,P({y:62,f:[-14,18],g:[12,18],kf:-40,kg:-40})],[.2,P({y:62,f:[12,18],g:[-14,18],kf:-40,kg:-40})]],h:'th gl sh',z:['Cuisses'],m:'Quadriceps, fessiers, mollets',c:['Change de jambe en l\'air','Réception silencieuse','Bras qui accompagnent le saut']},
fl:{...V,w:'h',f:[[.7,P({a:[4,49],b:[-3,49]})],[.2,lu(1,{a:[4,28],b:[-1,28]})],[.7,lu(1,{a:[4,28],b:[-1,28]})],[.2,P({a:[4,49],b:[-3,49]})],[.7,P({a:[4,49],b:[-3,49]})],[.2,lu(0,{a:[4,28],b:[-1,28]})],[.7,lu(0,{a:[4,28],b:[-1,28]})],[.2,P({a:[4,49],b:[-3,49]})]],h:'th gl fa',z:['Cuisses'],m:'Quadriceps, fessiers, grip',c:['Un haltère par main, bras relâchés','Buste droit, regard devant','Descente contrôlée']},
fr:{v:[-16,54,112,122],f:[[.7,P()],[.25,lu(1,{x:-20,f:[0,2],g:[-44,8]})],[.7,lu(1,{x:-20,f:[0,2],g:[-44,8]})],[.2,P()],[.7,P()],[.25,lu(0,{x:-20,f:[-44,8],g:[0,2]})],[.7,lu(0,{x:-20,f:[-44,8],g:[0,2]})],[.2,P()]],h:'th gl',z:['Cuisses'],m:'Quadriceps, fessiers',c:['Recule un pied, l\'autre ne bouge pas','Genou arrière près du sol','Plus doux pour les genoux']},
fc:{...V,fv:1,f:(()=>{const up=F({a:[3,68],b:[-3,68],k:[[7,25],[-7,25]],fr:0}),
 R1=F({x:3,y:31,f:[8,2],g:[31,6],k:[[14,21],[15,11]],a:[6,51],b:[0,51],fr:1}),
 L1=F({x:-3,y:31,f:[-31,6],g:[-8,2],k:[[-15,11],[-14,21]],a:[0,51],b:[-6,51],fr:-1});
 return[[.6,up],[.35,R1],[.9,R1],[.25,up],[.6,up],[.35,L1],[.9,L1],[.25,up]]})(),h:'th gl',z:['Cuisses'],m:'Fessiers, adducteurs, quadriceps',c:['Croise le pied loin derrière l\'autre','Bassin de face, buste droit','Genou avant dans l\'axe du pied']},
ho:{v:[0,24,134,66],hold:1,f:[[.6,su({f:[50,6],g:[50,5],kf:15,kg:15,a:[-55,8]})],[.6,su({t:-70,f:[47,21],g:[47,19],kf:20,kg:20,a:[-52,30]})],[2.6,su({t:-69,f:[47,22],g:[47,20],kf:20,kg:20,a:[-52,31]})],[.5,su({t:-70,f:[47,21],g:[47,19],kf:20,kg:20,a:[-52,30]})]],h:'ab',z:['Abdos'],m:'Sangle abdominale profonde',c:['Bas du dos plaqué au sol, c\'est la priorité','Épaules et jambes décollées, bras près des oreilles','Trop dur : plie les genoux ou ramène les bras devant']},
bu:{v:[-10,60,134,134],f:[[.3,P()],[.25,B1],[.25,BH],[.2,BL],[.3,BH],[.25,B1],[.3,air({y:72,f:[1,26],g:[-3,24],a:[6,130]})],[.2,P({y:45,t:8})]],h:'th ch ua',z:['Cuisses','Poussée'],m:'Tout le corps',c:['Mains au sol, saute les pieds en arrière','Poitrine au sol, puis remonte','Saut bras levés, garde ton rythme']},
bn:{v:[-10,56,134,126],f:[[.4,P()],[.35,B1],[.35,BH],[.3,BL],[.35,BH],[.35,B1],[.4,P({a:[6,106]})],[.2,P()]],h:'th ch ua',z:['Cuisses','Poussée'],m:'Tout le corps',c:['Recule un pied après l\'autre','Poitrine au sol, puis remonte','Termine debout, bras levés']},
ro:{v:[2,46,100,104],w:'h',f:[[.6,P({x:-12,y:44,t:62,f:[-4,2],g:[-7,2],a:[16,28]})],[.25,P({x:-12,y:44,t:62,f:[-4,2],g:[-7,2],a:[1,46]})],[.8,P({x:-12,y:44,t:62,f:[-4,2],g:[-7,2],a:[1,46]})],[.15,P({x:-12,y:44,t:62,f:[-4,2],g:[-7,2],a:[16,28]})]],h:'bk ua',z:['Dos, tirage'],m:'Dorsaux, biceps',c:['Dos plat, buste penché','Tire les coudes vers les hanches','Serre les omoplates en haut']},
dl:{...V,w:'h',f:[[1.2,P({a:[7,50]})],[.25,P({x:-17,y:45,t:74,a:[9,25]})],[.8,P({x:-17,y:45,t:74,a:[9,25]})],[.2,P({a:[7,50]})]],h:'gl th bk',z:['Fessiers, ischios'],m:'Ischios, fessiers, lombaires',c:['Pousse les hanches en arrière','Dos plat, haltères près des jambes','Jambes presque tendues']},
pr:{v:[0,60,112,134],fv:1,w:'h',el:-1,f:[[.7,F({a:[17,84],b:[-17,84]})],[.2,F({a:[9,107],b:[-9,107]})],[.8,F({a:[9,107],b:[-9,107]})],[.15,F({a:[17,84],b:[-17,84]})]],h:'de ua',z:['Poussée'],m:'Épaules, triceps',c:['Abdos serrés, ne cambre pas','Pousse jusqu\'aux bras tendus','Redescends aux oreilles']},
cu:{...V,w:'h',f:[[.7,P({a:[4,49]})],[.2,P({a:[14,74]})],[.9,P({a:[14,74]})],[.15,P({a:[4,49]})]],h:'ua fa',z:['Dos, tirage'],m:'Biceps',c:['Coudes collés au corps','Sans élan du buste','Descente lente']},
oi:{...V,fv:1,w:'h',f:[[.8,F({y:44,tl:14,hd:-9,a:[9,26],b:[-9,26]})],[.25,F({y:44,tl:14,hd:-9,a:[36,62],b:[-36,62]})],[.9,F({y:44,tl:14,hd:-9,a:[36,62],b:[-36,62]})],[.15,F({y:44,tl:14,hd:-9,a:[9,26],b:[-9,26]})]],h:'de bk',z:['Dos, tirage'],m:'Arrière d\'épaules, haut du dos',c:['Buste penché vers l\'avant, dos plat','Ouvre les bras sur les côtés','Haltères légers, sans élan']},
cr:{...LY,f:[[.7,su()],[.2,su({t:-60,a:[-31,31]})],[.7,su({t:-60,a:[-31,31]})],[.1,su()]],h:'ab',z:['Abdos'],m:'Grand droit',c:['Bas du dos collé au tapis','Décolle les omoplates en soufflant','Ne tire pas sur la nuque']},
cx:{...LY,f:[[.5,su({t:-58,f:[16,27],g:[48,11],a:[-29,32],b:[-20,34]})],[.12,su({t:-58,f:[16,27],g:[48,11],a:[-29,32],b:[-14,30]})],[.5,su({t:-58,g:[16,27],f:[48,11],a:[-29,32],b:[-20,34]})],[.12,su({t:-58,g:[16,27],f:[48,11],a:[-14,30],b:[-29,32]})]],h:'ab',z:['Abdos'],m:'Obliques, grand droit',c:['Coude vers le genou opposé','Tourne les épaules, pas que les bras','Jambe tendue sans toucher le sol']},
rj:{v:[4,32,104,84],f:[[.5,su({f:[54,8],g:[54,7],a:[6,3]})],[.5,su({f:[36,38],g:[36,37],a:[6,3]})],[.6,su({f:[5,52],g:[4,51],a:[6,3]})],[.6,su({f:[36,38],g:[36,37],a:[6,3]})]],h:'ab',z:['Abdos'],m:'Bas des abdos',c:['Mains le long du corps','Descends sans creuser le dos','Plie les genoux si ça tire']},
tw:{v:[0,28,96,70],fv:1,f:[[.35,F({y:9,tl:27,f:[8,7],g:[-8,7],k:[[13,24],[-13,24]],a:[24,13],b:[20,15]})],[.1,F({y:9,tl:27,f:[8,7],g:[-8,7],k:[[13,24],[-13,24]],a:[24,13],b:[20,15]})],[.35,F({y:9,tl:27,f:[8,7],g:[-8,7],k:[[13,24],[-13,24]],a:[-20,15],b:[-24,13]})],[.1,F({y:9,tl:27,f:[8,7],g:[-8,7],k:[[13,24],[-13,24]],a:[-20,15],b:[-24,13]})]],h:'ab',z:['Abdos'],m:'Obliques',c:['Assis, buste incliné, pieds décollés','Mains d\'un côté puis de l\'autre','Les épaules tournent avec les mains']},
ci:{...LY,f:[[.28,su({t:-82,f:[47,22],g:[49,9],a:[6,3]})],[.28,su({t:-82,f:[49,9],g:[47,22],a:[6,3]})]],h:'ab th',z:['Abdos'],m:'Bas des abdos',c:['Jambes tendues, petits battements','Bas du dos plaqué au sol','Monte les jambes si le dos décolle']},
ta:{...LY,f:[[.4,su({t:-66,f:[17,2],g:[15,2],a:[6,8],b:[0,10]})],[.4,su({t:-66,f:[17,2],g:[15,2],a:[0,10],b:[6,8]})]],h:'ab',z:['Abdos'],m:'Obliques',c:['Épaules décollées en continu','Main droite vers talon droit, puis gauche','Regard vers le plafond']},
pl:{hold:1,...PL,f:[[1.6,L(-50,8,25,17,{a:[39,2]})],[1.6,L(-50,8,25,18.5,{a:[39,2]})]],h:'ab de',z:[],m:'Sangle abdominale',c:['Coudes sous les épaules','Fesses serrées, bassin neutre','Respire, ne bloque pas']},
ll:{hold:1,v:[-8,28,112,72],el:1,f:[[1.5,sp(0)],[1.5,sp(2)]],h:'ab gl',z:[],m:'Obliques, moyen fessier',c:['Appui sur l\'avant-bras gauche','Hanches hautes, corps aligné','Épaule au-dessus du coude']},
sm:{hold:1,v:[6,18,122,62],f:[[.8,P({y:7,t:90,f:[-46,6],g:[-46,5],kf:180,kg:180,a:[59,6]})],[1.4,P({y:7,t:76,f:[-43,20],g:[-43,18],kf:170,kg:170,a:[56,26]})],[.9,P({y:7,t:76,f:[-43,20],g:[-43,18],kf:170,kg:170,a:[56,26]})]],h:'bk gl',z:[],m:'Lombaires, fessiers',c:['À plat ventre, bras devant','Décolle bras et jambes ensemble','Nuque longue, regard au sol']},
mc:{...PL,f:[[.25,hi({f:[4,9]})],[.25,hi({g:[4,9]})]],h:'ab de th',z:['Abdos'],m:'Abdos, épaules, cardio',c:['Mains sous les épaules','Genou vers la poitrine, vite','Bassin bas et stable']},
pt:{...LY,f:[[.7,su({f:[27,2],g:[25,2],a:[6,3]})],[.3,P({x:0,y:23,t:-122,f:[27,2],g:[25,2],a:[0,4]})],[.7,P({x:0,y:23,t:-122,f:[27,2],g:[25,2],a:[0,4]})]],h:'gl th',z:['Fessiers, ischios'],m:'Fessiers, ischios',c:['Talons près des fesses','Monte le bassin, serre en haut','Ne cambre pas']},
tr:{v:[0,60,112,134],w:'h',f:[[.7,sq({t:24,a:[8,54]})],[.4,P({a:[9,80]})],[.5,P({a:[4,107]})],[.6,P({a:[9,80]})]],h:'th gl de',z:['Cuisses','Poussée'],m:'Cuisses, épaules',c:['Squat complet, charge aux épaules','Remonte et pousse dans le même élan','Réceptionne en redescendant']},
jj:{v:[0,58,112,130],fv:1,el:-1,f:[[.3,F({a:[19,46],b:[-19,46]})],[.3,F({y:47,f:[19,3],g:[-19,3],a:[34,80],b:[-34,80]})],[.3,F({y:46,f:[21,2],g:[-21,2],a:[13,106],b:[-13,106]})],[.3,F({f:[14,4],g:[-14,4],a:[34,80],b:[-34,80]})]],h:'de sh',z:['Cuisses'],m:'Cardio, épaules',c:['Écarte bras et jambes ensemble','Reste léger sur les pointes','Rythme régulier']},
hk:{...V,f:[[.3,P({y:50,f:[9,30],g:[-1,3],kf:-20,a:[-8,58],b:[16,68]})],[.3,P({y:50,g:[9,30],f:[-1,3],kg:-20,b:[-8,58],a:[16,68]})]],h:'th sh',z:['Cuisses'],m:'Cardio, hanches',c:['Montées de genoux, buste droit','Bras actifs','Monte en rythme petit à petit']},
et:{...V,f:[[2,P({f:[-11,40],kf:200,a:[-10,44],b:[20,74]})],[2,P({f:[-12,42],kf:200,a:[-11,46],b:[20,75],t:-2})]],h:'th',z:[],m:'Quadriceps',c:['Talon vers la fesse, genoux serrés','45 s par jambe','Puis fessiers, mollets et pecs']},
ve:{v:[4,52,112,116],bike:1,per:.75,fn:t=>{const a=-t*Math.PI*2,c=Math.cos(a)*8,s=Math.sin(a)*8;return P({x:-11,y:51,t:40,f:[1+c,15+s],g:[1-c,15-s],kf:-12,kg:-12,a:[27,59]})},h:'th gl',z:[],m:'Cardio, quadriceps',c:['Selle à hauteur de hanche','Pédale rond, buste stable','Allure course, pas sprint']}
};
EX.lr={...EX.ll,mir:1,c:['Appui sur l\'avant-bras droit',...EX.ll.c.slice(1)]};
const RX=[[/fente.*crois|curtsy|reverence/,'fc'],[/hollow/,'ho'],[/fente.*saut/,'fs'],[/fente.*arri/,'fr'],[/fente.*(lest|halt)/,'fl'],[/fente|lunge/,'fe'],[/burpee.*sans/,'bn'],[/burpee/,'bu'],[/thruster|wall ?ball/,'tr'],[/squat.*saut|jump squat/,'ss'],[/sumo/,'su'],[/squat.*(lest|halt)|goblet/,'sl'],[/squat/,'sq'],[/pompe|push.?up/,'po'],[/mountain|climber|grimpeur/,'mc'],[/oiseau/,'oi'],[/rowing|tirage/,'ro'],[/souleve|deadlift/,'dl'],[/developpe.*(epaul|mili)|shoulder press|presse? epaul/,'pr'],[/curl/,'cu'],[/crunch.*crois|bicycle/,'cx'],[/crunch|sit.?up/,'cr'],[/releve.*jambe/,'rj'],[/twist/,'tw'],[/ciseau/,'ci'],[/touch.*talon/,'ta'],[/later.*droi/,'lr'],[/(gainage|planche|later).*(later|gauche)/,'ll'],[/superman/,'sm'],[/pont|hip thrust/,'pt'],[/planche|gainage/,'pl'],[/jack/,'jj'],[/mont.*genou/,'hk'],[/velo/,'ve']];
const keyOf=n=>{n=n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');return(RX.find(r=>r[0].test(n))||[])[1]||null};

/* palettes : intensité -> couleur */
const LUT=s=>{const o=new Uint8ClampedArray(768);for(let i=0;i<256;i++){const v=i/255;let k=0;while(k<s.length-2&&v>s[k+1][0])k++;const[a,c]=s[k],[b,d]=s[k+1],t=Math.min(1,(v-a)/(b-a));for(let j=0;j<3;j++)o[i*3+j]=lerp(parseInt(c.substr(j*2,2),16),parseInt(d.substr(j*2,2),16),t)}return o};
const PAL=[LUT([[0,'121113'],[.14,'2a0d18'],[.32,'a01a35'],[.5,'ff5640'],[.68,'ff9d5c'],[.84,'ffe98a'],[1,'ffffff']]),LUT([[0,'111114'],[.14,'17123a'],[.32,'3b2bb8'],[.5,'6f74ff'],[.68,'63c9ff'],[.84,'d3f56a'],[1,'ffffff']])];
const NZ=new Float32Array(65536).map(()=>Math.random()+Math.random()-1);
function grade(x,W,H,pal){const im=x.getImageData(0,0,W,H),d=im.data,l=PAL[pal];let n=Math.random()*65536|0;
 for(let i=0;i<d.length;i+=4){n=(n+1)&65535;if(!(i%(W*4)))n=(n+7919)&65535;const g=NZ[n],v=Math.max(0,Math.min(255,d[i]+g*16))|0,q=g*17;d[i]=l[v*3]+q;d[i+1]=l[v*3+1]+q;d[i+2]=l[v*3+2]+q;d[i+3]=255}x.putImageData(im,0,0)}
const gray=v=>`rgb(${v|0},${v|0},${v|0})`;
function ik(p,q,a,b,s){let dx=q[0]-p[0],dy=q[1]-p[1],d=Math.hypot(dx,dy)||.01;const m=a+b-.05;if(d>m){q=[p[0]+dx/d*m,p[1]+dy/d*m];dx=q[0]-p[0];dy=q[1]-p[1];d=m}
 const c=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-c*c));return[[p[0]+dx/d*c-dy/d*h*s,p[1]+dy/d*c+dx/d*h*s],q]}
function poseAt(e,t){if(e.fn)return e.fn(t/e.per%1);const T=e.f.reduce((a,x)=>a+x[0],0);t%=T;let i=0;while(t>e.f[i][0]){t-=e.f[i][0];i++}
 const a=e.f[i][1],b=e.f[(i+1)%e.f.length][1],u=t/e.f[i][0],k=u*u*(3-2*u),o={};for(const n in a)o[n]=n in b?mix(a[n],b[n],k):a[n];return o}
/* dessine une silhouette ; o : {zoom,dx,dy,roll,halo} */
function draw(cv,key,t,pal,o={}){
 const W=cv.width,H=cv.height,x=cv._x||(cv._x=cv.getContext('2d',{willReadFrequently:true})),e=EX[key];
 x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.fillStyle='#000';x.fillRect(0,0,W,H);x.lineCap=x.lineJoin='round';
 // lumière diagonale
 x.globalCompositeOperation='lighten';const S=Math.max(W,H);
 for(let k=0;k<14;k++){x.strokeStyle=gray(4+k*(o.halo||4));x.lineWidth=S*(.62-k*.04);x.beginPath();x.moveTo(-W*.1,H*1.25);x.lineTo(W*1.1,H*.55);x.stroke()}
 x.globalCompositeOperation='source-over';
 if(e){
 const p=poseAt(e,t),[cx,cy,vw,vh]=e.v,s=Math.min(W/vw,H/vh)*(o.zoom||1.06),m=e.mir?-1:1;
 x.translate(W/2+(o.dx||0)*W,H/2+(o.dy||0)*H);x.rotate((o.roll??-4)*R);x.scale(s*m,-s);x.translate(-cx,-cy);
 const hot=new Set(e.h.split(' ')),ht=(k,b=124)=>hot.has(k)?238:b,u=[Math.sin(p.t*R),Math.cos(p.t*R)],fr=[u[1],-u[0]],fv=e.fv;
 const hip=[p.x,p.y],sh=[p.x+u[0]*p.tl,p.y+u[1]*p.tl],at=(q,a,b)=>[q[0]+u[0]*a+fr[0]*b,q[1]+u[1]*a+fr[1]*b];
 const line=(pts,w,v)=>{x.strokeStyle=gray(v);x.lineWidth=w;x.beginPath();x.moveTo(...pts[0]);for(const q of pts.slice(1))x.lineTo(...q);x.stroke()};
 const limb=(segs,dim=1)=>{for(const[a,b,w]of segs)line([a,b],w+3.4,6);for(let k=0;k<8;k++)for(const[a,b,w,h]of segs)line([a,b],w*(1-k*.115),lerp(52,h,k/7)*dim)};
 const spot=(q,w,l=3)=>{x.globalCompositeOperation='lighten';for(let k=0;k<8;k++)line([at(q,-l,0),at(q,l,0)],w*(1-k*.11),lerp(90,245,k/7));x.globalCompositeOperation='source-over'};
 const dumb=q=>{const v=e.w==='v',d=v?[0,5]:[5.5,0],A=[q[0]-d[0],q[1]-d[1]],B=[q[0]+d[0],q[1]+d[1]],n=v?[2.6,0]:[0,2.6];line([A,B],7,4);line([A,B],2.4,200);for(const c of[A,B]){const g=[[c[0]-n[0],c[1]-n[1]],[c[0]+n[0],c[1]+n[1]]];line(g,6.6,4);line(g,4.2,150);line(g,2,215)}};
 const leg=(near)=>{const i=near?0:1,sg=fv?(near?1:-1):1,r=fv?[hip[0]+5.5*sg,hip[1]]:hip,f=near?p.f:p.g;let[kn,an]=ik(r,f,23,23,fv?sg:1);if(p.k){kn=p.k[i];an=f}
  const fa=(near?p.kf:p.kg)*R,tw=fv?[an[0]+4*sg,an[1]-1.5]:[an[0]+Math.cos(fa)*8,an[1]+Math.sin(fa)*8];
  limb([[r,kn,11.5,ht('th')],[kn,an,8,ht('sh')],[an,tw,5.2,95]],fv?1-.42*Math.max(0,near?-(p.fr||0):(p.fr||0)):near?1:.6)};
 const arm=near=>{const sg=fv?(near?1:-1):1,r=fv?[sh[0]+10*sg,sh[1]-2]:at(sh,-2,0),h=near?p.a:p.b;const[el,ha]=ik(r,h,15,15,fv?sg*(e.el||1):(e.el&&!near?1:-1));
  limb([[r,el,7.6,ht('ua')],[el,ha,6,ht('fa')]],near||fv?1:.6);if(e.w&&(near||fv||e.w==='h'))dumb(ha)};
 if(e.bike){const g=(a,w,v)=>line(a,w,v);const wh=(c,r,v,w)=>{x.strokeStyle=gray(v);x.lineWidth=w;x.beginPath();x.arc(...c,r,0,7);x.stroke()};g([[-22,0],[34,0]],4,74);g([[1,15],[-13,46]],4,74);g([[1,15],[20,34],[24,57]],4,74);g([[24,57],[30,59]],4,120);g([[-19,47],[-7,47]],5,110);wh([22,16],13,88,4);wh([22,16],6,50,2);g([p.f,p.g],2.4,130)}
 else{x.globalCompositeOperation='lighten';for(let k=0;k<5;k++)line([[-160,-3],[160,-3]],6-k,24+k*8);x.globalCompositeOperation='source-over'}
 if(!fv){arm(0);leg(0)}
 const hc=at(sh,(fv?13:12)+p.hd,fv?0:1.5);
 const body=()=>{if(fv){limb([[[hip[0]-5,hip[1]+1],[hip[0]+5,hip[1]+1],11,ht('gl')],[hip,sh,17,112],[[sh[0]-7,sh[1]-3],[sh[0]+7,sh[1]-3],11,112]])}else limb([[at(sh,0,0),hc,6,100],[at(hip,0,0),at(sh,-3,0),16,124]]);
  const T=p.tl;if(hot.has('ab'))spot(at(hip,T*.36,fv?0:3),11,T*.14);if(hot.has('ch'))spot(at(hip,T*.8,4),10,2);if(hot.has('bk'))spot(at(hip,T*.66,fv?0:-4),11,T*.13);if(hot.has('gl')&&!fv)spot(at(hip,-1,-4),12,1);if(hot.has('de'))for(const s of fv?[-1,1]:[0])spot(at(hip,T-2,s*9),9.5,.5)};
 const head=()=>limb([[at(hc,-1,0),at(hc,1.5,0),12.5,140]]);
 if(fv){if(p.k)body();if(p.fr<0){leg(1);leg(0)}else{leg(0);leg(1)}if(!p.k)body();head();arm(0);arm(1);}else{body();head();leg(1);if(hot.has('gl'))spot(at(hip,0,-3.5),10,1);arm(1)}
 x.setTransform(1,0,0,1,0,0)}
 grade(x,W,H,pal)}

/* texture de fond : ellipses inclinées, grain */
function blob(W,H,pal,E){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#000';x.fillRect(0,0,W,H);x.globalCompositeOperation='lighten';
 for(const[a,b,r,q,an,mx]of E)for(let k=0;k<26;k++){x.fillStyle=gray(mx*(k+1)/26);x.beginPath();x.ellipse(a*W,b*H,r*W*(1-k/28),q*W*(1-k/28),an*R,0,7);x.fill()}
 grade(x,W,H,pal);return c.toDataURL('image/jpeg',.82)}

/* lecture : une seule boucle pour toutes les vues animées */
const views=new Map(),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
function size(cv){const w=Math.min(720,Math.round(cv.clientWidth)),h=Math.round(cv.clientHeight*(w/(cv.clientWidth||1)));if(!w||!h)return false;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}return true}
function show(cv,key,pal,o={}){const old=views.get(cv),same=old&&old.key===key;views.set(cv,{key,pal,o,t:same?old.t:o.at||0,play:o.play??!calm,dirty:true});kick()}
const still=(cv,key,pal,o={})=>show(cv,key,pal,{...o,play:false});
let last=0,raf=0;const kick=()=>{raf||=requestAnimationFrame(loop)};
function loop(n){raf=views.size?requestAnimationFrame(loop):0;if(n-last<30)return;const dt=Math.min(.1,(n-last)/1000);last=n;
 for(const[cv,v]of views){if(!cv.isConnected){views.delete(cv);continue}if(!v.play&&!v.dirty)continue;const r=cv.getBoundingClientRect();if(!r.width||r.bottom<-100||r.top>innerHeight+100)continue;if(!size(cv))continue;if(v.play)v.t+=dt*(v.o.speed||1);v.dirty=false;draw(cv,v.key,v.t,v.pal,v.o)}}
addEventListener('resize',()=>views.forEach(v=>v.dirty=true));
// image fixe (carte du module dans Défis), gardée en mémoire
const IMG={};function image(key,pal,W,H,t,o){const id=[key,pal,W,H].join();if(!IMG[id]){const c=document.createElement('canvas');c.width=W;c.height=H;draw(c,key,t,pal,o);IMG[id]=c.toDataURL('image/jpeg',.85)}return IMG[id]}
return {EX,keyOf,show,still,views,blob,image,calm};
})();
