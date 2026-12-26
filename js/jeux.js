// Mini-jeux kanji (bouton 🎮 de la barre du haut) : Swipe (flashcards), Paires (contre la montre), Pluie (arcade).
// Jouent les kanji « du moment » de l'appli kanji (leçon en cours, 3 dernières leçons faites, kanji ratés) :
// voir js/jeux-donnees.js. Actif seulement si js/config.js donne `jeux` (clé des statistiques, sur l'appareil).
// Lit la progression de l'appli (CONFIG.storageKey) sans jamais l'écrire.

import { CONFIG } from './config.js';
import { esc, rich } from './text.js';
import { fichesDuCours, kanjiDuMoment, leurres, sansLecture, tirage } from './jeux-donnees.js';

const KEY = CONFIG.jeux;
const SWIPE_N = 12; // cartes par partie de Swipe
const PAIRES_MANCHES = 4;
const PAIRES_N = 5;
const PLUIE_VIES = 3;

let mem = null;
let lecons = null; // fiches du cours (chargées à la 1re ouverture)
let moment = null; // { liste, enCours, recentes }
let box = null;
let jeu = null; // partie en cours
let boucle = 0; // requestAnimationFrame de la Pluie
let chrono = 0; // setInterval des Paires

// ---------- Mémoire ----------

function load() {
  const base = { stats: {}, records: {} };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return base; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* stockage indisponible */ }
}
function noter(k, ok) {
  const st = mem.stats[k] || { ok: 0, ko: 0 };
  if (ok) st.ok++; else st.ko++;
  st.t = Date.now();
  mem.stats[k] = st;
  save();
}
function record(id, valeur, mieux) {
  const avant = mem.records[id];
  const nouveau = avant == null || mieux(valeur, avant);
  if (nouveau) { mem.records[id] = valeur; save(); }
  return nouveau;
}

const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const pick = a => a[Math.floor(Math.random() * a.length)];
const motHTML = m => `<span class="jp">${rich(m.jp)}</span> <span class="muted">${esc(m.fr)}</span>`;

// ---------- Données ----------

async function charger() {
  if (!lecons) {
    const json = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
    const man = await json('data/manifest.json');
    lecons = fichesDuCours(await Promise.all(man.blocks.map(json)));
  }
  let etat = {};
  try { etat = JSON.parse(localStorage.getItem(CONFIG.storageKey) || '{}'); } catch { /* illisible */ }
  moment = kanjiDuMoment(lecons, etat, mem.stats);
}

const tousLesMots = () => lecons.flatMap(l => l.fiches.flatMap(f => f.mots));
const tousLesSens = () => lecons.flatMap(l => l.fiches.map(f => f.sens));

// ---------- Fenêtre ----------

function show(html) {
  box.querySelector('.jx').innerHTML = html;
  box.hidden = false;
  document.documentElement.classList.add('jeux-open');
}

function fermer() {
  arreter();
  jeu = null;
  box.hidden = true;
  document.documentElement.classList.remove('jeux-open');
}

function arreter() {
  cancelAnimationFrame(boucle);
  clearInterval(chrono);
  boucle = 0;
  chrono = 0;
}

const tete = (titre, sous = '') => `<div class="jx-head"><button class="jx-back" data-j="menu" aria-label="Retour aux jeux">‹</button>
  <h2>${titre}</h2>${sous ? `<span class="jx-sous">${sous}</span>` : ''}<button class="jx-x" data-j="fermer" aria-label="Fermer">✕</button></div>`;

function viewMenu() {
  const n = moment.liste.length;
  const quoi = moment.enCours ? `leçon en cours ${moment.enCours}` : 'leçons faites';
  const rec = (id, f) => (mem.records[id] != null ? `<small>Record : ${f(mem.records[id])}</small>` : '<small>Pas encore de record</small>');
  return `<div class="jx-head"><h2>🎮 Jeux kanji</h2><button class="jx-x" data-j="fermer" aria-label="Fermer">✕</button></div>
  <p class="small muted">${n} kanji en jeu : ${esc(quoi)}${moment.recentes.length ? ` et tes ${moment.recentes.length} dernières leçons` : ''},
    plus ceux que tu rates. Ce que tu rates revient plus souvent.</p>
  <div class="jx-menu">
    <button class="jx-carte" data-j="swipe"><span class="jx-ico">🃏</span><span><strong>Swipe</strong>
      <small>Retourne la carte. Droite : je savais. Gauche : à revoir.</small>${rec('swipe', v => `${v} % du premier coup`)}</span></button>
    <button class="jx-carte" data-j="paires"><span class="jx-ico">🔗</span><span><strong>Paires</strong>
      <small>Relie chaque kanji à son sens ou à sa lecture, le plus vite possible.</small>${rec('paires', v => `${v.toFixed(1)} s`)}</span></button>
    <button class="jx-carte" data-j="pluie"><span class="jx-ico">🌧️</span><span><strong>Pluie</strong>
      <small>Réponds avant que le kanji touche le sol. Ça accélère !</small>${rec('pluie', v => `${v} points`)}</span></button>
  </div>`;
}

function menu() {
  arreter();
  jeu = null;
  show(viewMenu());
}

// ---------- 1. Swipe : flashcards ----------

function swipeDebut() {
  const cartes = tirage(moment.liste, SWIPE_N, mem.stats);
  jeu = { type: 'swipe', file: [...cartes], total: cartes.length, rates: new Set(), faites: 0, retournee: false };
  swipeVue();
}

function dosCarte(f) {
  const lect = [f.on && `<span class="jx-on">${esc(f.on)}</span>`, f.kun && `<span class="jx-kun">${esc(f.kun)}</span>`].filter(Boolean).join(' · ');
  return `<div class="jx-dos"><div class="jx-petit-k jp">${f.k}</div><div class="jx-sens">${esc(f.sens)}</div>
    ${lect ? `<div class="jx-lect jp">${lect}</div>` : ''}${f.aide ? `<p class="jx-aide">${esc(f.aide)}</p>` : ''}
    <ul class="jx-mots">${f.mots.slice(0, 3).map(m => `<li>${motHTML(m)}</li>`).join('')}</ul></div>`;
}

function swipeVue() {
  const j = jeu;
  if (!j.file.length) return swipeFin();
  const f = j.file[0];
  const suivante = j.file[1];
  show(`${tete('🃏 Swipe', `${j.faites} / ${j.total}`)}
  <div class="jx-barre"><span style="width:${(100 * j.faites) / j.total}%"></span></div>
  <div class="jx-pile">
    ${suivante ? `<div class="jx-fiche jx-derriere"><div class="jx-face jp">${suivante.k}</div></div>` : ''}
    <div class="jx-fiche${j.retournee ? ' retournee' : ''}" data-j="retourner">
      <span class="jx-tampon ok">JE SAVAIS</span><span class="jx-tampon ko">À REVOIR</span>
      ${j.retournee ? dosCarte(f) : `<div class="jx-face jp">${f.k}</div><p class="jx-indice">Sens ? Lecture ? Pense à ta réponse, puis touche la carte.</p>`}
    </div>
  </div>
  <div class="jx-boutons">${j.retournee
    ? '<button class="btn jx-ko" data-j="ko">✗ À revoir</button><button class="btn jx-ok" data-j="ok">✓ Je savais</button>'
    : '<button class="btn primary" data-j="retourner">Retourner la carte</button>'}</div>`);
  if (j.retournee) glisser(box.querySelector('.jx-fiche:not(.jx-derriere)'));
}

// Glisser la carte du doigt : à droite = je savais, à gauche = à revoir.
function glisser(el) {
  let x0 = null;
  let dx = 0;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { x0 = e.clientX; dx = 0; el.setPointerCapture(e.pointerId); el.classList.add('tenue'); });
  el.addEventListener('pointermove', e => {
    if (x0 == null) return;
    dx = e.clientX - x0;
    el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    el.querySelector('.jx-tampon.ok').style.opacity = Math.max(0, Math.min(1, dx / 90));
    el.querySelector('.jx-tampon.ko').style.opacity = Math.max(0, Math.min(1, -dx / 90));
  });
  const fin = () => {
    if (x0 == null) return;
    x0 = null;
    el.classList.remove('tenue');
    if (Math.abs(dx) > 90) swipeChoix(dx > 0);
    else { el.style.transform = ''; el.querySelectorAll('.jx-tampon').forEach(t => { t.style.opacity = 0; }); }
  };
  el.addEventListener('pointerup', fin);
  el.addEventListener('pointercancel', fin);
}

function swipeChoix(ok) {
  const j = jeu;
  if (!j?.retournee) return;
  const el = box.querySelector('.jx-fiche:not(.jx-derriere)');
  const f = j.file.shift();
  noter(f.k, ok);
  if (ok) j.faites++;
  else {
    j.rates.add(f.k);
    j.file.splice(Math.min(3, j.file.length), 0, f); // revient 3 cartes plus loin
  }
  j.retournee = false;
  if (el) {
    el.style.transition = 'transform .25s ease-in';
    el.style.transform = `translateX(${ok ? 140 : -140}vw) rotate(${ok ? 25 : -25}deg)`;
    setTimeout(swipeVue, 220);
  } else swipeVue();
}

function swipeFin() {
  const j = jeu;
  const pct = Math.round((100 * (j.total - j.rates.size)) / j.total);
  const nouveau = record('swipe', pct, (a, b) => a > b);
  const rates = [...j.rates].map(k => moment.liste.find(x => x.f.k === k)?.f).filter(Boolean);
  show(`${tete('🃏 Swipe')}
  <div class="jx-fin"><div class="jx-gros">${pct} %</div><p>${j.total} kanji, ${j.total - j.rates.size} du premier coup${nouveau ? ' · <strong>nouveau record !</strong>' : ''}</p>
  ${rates.length ? `<p class="small muted">À retravailler :</p><ul class="jx-liste">${rates.map(f => `<li><span class="jp jx-k">${f.k}</span> ${esc(f.sens)}</li>`).join('')}</ul>` : '<p>Tout bon du premier coup 🎉</p>'}
  <div class="jx-boutons"><button class="btn primary" data-j="swipe">Rejouer</button><button class="btn" data-j="menu">Autre jeu</button></div></div>`);
}

// ---------- 2. Paires : relier, contre la montre ----------

function pairesDebut() {
  jeu = { type: 'paires', manche: 0, t0: Date.now(), penalite: 0, erreurs: 0, rates: new Set() };
  pairesManche();
  chrono = setInterval(() => {
    const el = box.querySelector('.jx-chrono');
    if (el && jeu?.type === 'paires') el.textContent = `${((Date.now() - jeu.t0) / 1000 + jeu.penalite).toFixed(1)} s`;
  }, 100);
}

function pairesManche() {
  const j = jeu;
  const mode = j.manche % 2 ? 'mot' : 'sens';
  const fiches = tirage(moment.liste, PAIRES_N, mem.stats);
  j.paires = fiches.map((f, i) => {
    const m = mode === 'mot' && f.mots.length ? pick(f.mots) : null;
    return m ? { id: i, k: f.k, g: m.kanji, d: m.kana, jp: true } : { id: i, k: f.k, g: f.k, d: f.sens, jp: false };
  });
  // Deux réponses identiques à droite rendraient la manche ambiguë : on garde la première.
  const vus = new Set();
  j.paires = j.paires.filter(p => !vus.has(p.d) && vus.add(p.d));
  j.gauche = shuffle(j.paires.map(p => p.id));
  j.droite = shuffle(j.paires.map(p => p.id));
  j.trouvees = new Set();
  j.sel = null;
  pairesVue();
}

function pairesVue() {
  const j = jeu;
  const par = id => j.paires.find(p => p.id === id);
  const tuile = (cote, id) => {
    const p = par(id);
    const cls = `jx-tuile${j.trouvees.has(id) ? ' trouvee' : ''}${j.sel?.cote === cote && j.sel.id === id ? ' choisie' : ''}${cote === 'g' || p.jp ? ' jp' : ''}${cote === 'g' ? ' jx-g' : ''}`;
    return `<button class="${cls}" data-j="tuile" data-c="${cote}" data-i="${id}" ${j.trouvees.has(id) ? 'disabled' : ''}>${esc(cote === 'g' ? p.g : p.d)}</button>`;
  };
  show(`${tete('🔗 Paires', `Manche ${j.manche + 1} / ${PAIRES_MANCHES}`)}
  <p class="jx-consigne">${j.paires[0]?.jp ? 'Relie chaque mot à sa lecture.' : 'Relie chaque kanji à son sens.'} <span class="jx-chrono">${((Date.now() - j.t0) / 1000 + j.penalite).toFixed(1)} s</span></p>
  <div class="jx-colonnes"><div>${j.gauche.map(id => tuile('g', id)).join('')}</div><div>${j.droite.map(id => tuile('d', id)).join('')}</div></div>
  <p class="small muted">Erreur = +3 secondes.</p>`);
}

function pairesTuile(cote, id) {
  const j = jeu;
  if (j.trouvees.has(id)) return;
  if (!j.sel || j.sel.cote === cote) { j.sel = { cote, id }; return pairesVue(); }
  const autre = j.sel;
  j.sel = null;
  if (autre.id === id) {
    j.trouvees.add(id);
    const p = j.paires.find(x => x.id === id);
    if (!j.rates.has(p.k)) noter(p.k, true);
    if (j.trouvees.size === j.paires.length) {
      j.manche++;
      if (j.manche >= PAIRES_MANCHES) return pairesFin();
      return setTimeout(pairesManche, 250);
    }
    return pairesVue();
  }
  // Erreur : le kanji de gauche choisi est noté raté.
  const g = cote === 'g' ? id : autre.id;
  const p = j.paires.find(x => x.id === g);
  j.penalite += 3;
  j.erreurs++;
  j.rates.add(p.k);
  noter(p.k, false);
  pairesVue();
  for (const [c, i] of [[cote, id], [autre.cote, autre.id]]) box.querySelector(`[data-c="${c}"][data-i="${i}"]`)?.classList.add('rate');
}

function pairesFin() {
  const j = jeu;
  clearInterval(chrono);
  const temps = (Date.now() - j.t0) / 1000 + j.penalite;
  const nouveau = record('paires', temps, (a, b) => a < b);
  const rates = [...j.rates].map(k => moment.liste.find(x => x.f.k === k)?.f).filter(Boolean);
  show(`${tete('🔗 Paires')}
  <div class="jx-fin"><div class="jx-gros">${temps.toFixed(1)} s</div><p>${PAIRES_MANCHES} manches, ${j.erreurs} erreur${j.erreurs > 1 ? 's' : ''}${nouveau ? ' · <strong>nouveau record !</strong>' : ''}</p>
  ${rates.length ? `<p class="small muted">À retravailler :</p><ul class="jx-liste">${rates.map(f => `<li><span class="jp jx-k">${f.k}</span> ${esc(f.sens)}</li>`).join('')}</ul>` : ''}
  <div class="jx-boutons"><button class="btn primary" data-j="paires">Rejouer</button><button class="btn" data-j="menu">Autre jeu</button></div></div>`);
}

// ---------- 3. Pluie : répondre avant que ça touche le sol ----------

function pluieDebut() {
  jeu = { type: 'pluie', vies: PLUIE_VIES, score: 0, combo: 0, duree: 7000, rates: new Set(), dernier: null };
  pluieQuestion();
}

function pluieQuestion() {
  const j = jeu;
  let f;
  for (let n = 0; n < 5; n++) { [f] = tirage(moment.liste, 1, mem.stats); if (f.k !== j.dernier) break; }
  j.dernier = f.k;
  const m = f.mots.length && Math.random() < 0.5 ? pick(f.mots) : null;
  const q = m
    ? { k: f.k, texte: m.kanji, consigne: 'Lecture ?', bonne: m.kana, choix: [m.kana, ...leurres(m.kana, tousLesMots().map(x => x.kana))], jp: true }
    : { k: f.k, texte: f.k, consigne: 'Sens ?', bonne: f.sens, choix: [f.sens, ...leurres(f.sens, tousLesSens())], jp: false };
  q.choix = shuffle(q.choix);
  j.q = q;
  j.debut = performance.now();
  j.repondu = null;
  pluieVue();
  boucle = requestAnimationFrame(pluieTomber);
}

function pluieVue() {
  const j = jeu;
  const q = j.q;
  show(`${tete('🌧️ Pluie', `${'❤️'.repeat(j.vies)}${'🤍'.repeat(PLUIE_VIES - j.vies)}`)}
  <div class="jx-score"><strong>${j.score}</strong> points${j.combo > 1 ? ` · combo ×${j.combo}` : ''}</div>
  <div class="jx-ciel"><div class="jx-goutte${q.jp ? ' mot' : ''}"><span class="jp">${esc(q.texte)}</span><small>${q.consigne}</small></div><div class="jx-sol"></div></div>
  <div class="jx-reponses">${q.choix.map((c, i) => {
    let cls = 'jx-rep';
    if (j.repondu) cls += c === q.bonne ? ' bonne' : c === j.repondu ? ' fausse' : ' eteinte';
    return `<button class="${cls}${q.jp ? ' jp' : ''}" data-j="rep" data-i="${i}" ${j.repondu ? 'disabled' : ''}>${esc(c)}</button>`;
  }).join('')}</div>`);
}

function pluieTomber(now) {
  const j = jeu;
  if (!j || j.type !== 'pluie' || j.repondu) return;
  const g = box.querySelector('.jx-goutte');
  const ciel = box.querySelector('.jx-ciel');
  if (!g || !ciel) return;
  const p = Math.min(1, (now - j.debut) / j.duree);
  g.style.transform = `translate(-50%, ${p * (ciel.clientHeight - g.offsetHeight - 6)}px)`;
  if (p >= 1) return pluieReponse(null);
  boucle = requestAnimationFrame(pluieTomber);
}

function pluieReponse(c) {
  const j = jeu;
  if (j.repondu) return;
  cancelAnimationFrame(boucle);
  const ok = c === j.q.bonne;
  j.repondu = c ?? '(trop tard)';
  noter(j.q.k, ok);
  const g = box.querySelector('.jx-goutte');
  const pos = g?.style.transform || '';
  if (ok) {
    j.combo++;
    j.score += 10 + 2 * (j.combo - 1);
    j.duree = Math.max(2500, j.duree * 0.93);
  } else {
    j.combo = 0;
    j.vies--;
    j.rates.add(j.q.k);
  }
  pluieVue();
  const g2 = box.querySelector('.jx-goutte');
  if (g2) { g2.style.transform = pos; g2.classList.add(ok ? 'eclate' : 'tombee'); }
  setTimeout(() => {
    if (!jeu || jeu !== j) return;
    if (j.vies <= 0) pluieFin(); else pluieQuestion();
  }, ok ? 450 : 1400);
}

function pluieFin() {
  const j = jeu;
  const nouveau = record('pluie', j.score, (a, b) => a > b);
  const rates = [...j.rates].map(k => moment.liste.find(x => x.f.k === k)?.f).filter(Boolean);
  show(`${tete('🌧️ Pluie')}
  <div class="jx-fin"><div class="jx-gros">${j.score}</div><p>points${nouveau ? ' · <strong>nouveau record !</strong>' : ''}</p>
  ${rates.length ? `<p class="small muted">Ils t'ont eu :</p><ul class="jx-liste">${rates.map(f => `<li><span class="jp jx-k">${f.k}</span> ${esc(f.sens)}${f.mots[0] ? ` · ${motHTML(f.mots[0])}` : ''}</li>`).join('')}</ul>` : ''}
  <div class="jx-boutons"><button class="btn primary" data-j="pluie">Rejouer</button><button class="btn" data-j="menu">Autre jeu</button></div></div>`);
}

// ---------- Actions ----------

function onAct(act, el) {
  if (act === 'fermer') fermer();
  else if (act === 'menu') menu();
  else if (act === 'swipe') { arreter(); swipeDebut(); }
  else if (act === 'paires') { arreter(); pairesDebut(); }
  else if (act === 'pluie') { arreter(); pluieDebut(); }
  else if (act === 'retourner' && jeu?.type === 'swipe' && !jeu.retournee) { jeu.retournee = true; swipeVue(); }
  else if (act === 'ok') swipeChoix(true);
  else if (act === 'ko') swipeChoix(false);
  else if (act === 'tuile' && jeu?.type === 'paires') pairesTuile(el.dataset.c, +el.dataset.i);
  else if (act === 'rep' && jeu?.type === 'pluie') pluieReponse(jeu.q.choix[+el.dataset.i]);
}

async function ouvrir() {
  show('<div class="jx-head"><h2>🎮 Jeux kanji</h2><button class="jx-x" data-j="fermer" aria-label="Fermer">✕</button></div><p class="muted">Chargement…</p>');
  try { await charger(); } catch {
    return show('<div class="jx-head"><h2>🎮 Jeux kanji</h2><button class="jx-x" data-j="fermer" aria-label="Fermer">✕</button></div><p>Impossible de charger les kanji (hors ligne ?).</p>');
  }
  if (!box.hidden) menu();
}

function init() {
  if (!KEY) return;
  mem = load();
  box = document.createElement('div');
  box.className = 'jeux-overlay';
  box.hidden = true;
  box.innerHTML = '<div class="jx" role="dialog" aria-modal="true"></div>';
  box.addEventListener('click', e => {
    const el = e.target.closest('[data-j]');
    if (el && !el.disabled) onAct(el.dataset.j, el);
  });
  // Fenêtre ouverte : les touches vont au jeu (← → espace pour Swipe, 1-4 pour la Pluie, Échap pour fermer).
  window.addEventListener('keydown', e => {
    if (box.hidden) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') return fermer();
    if (jeu?.type === 'swipe') {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onAct(jeu.retournee ? 'ok' : 'retourner'); }
      else if (e.key === 'ArrowRight') onAct('ok');
      else if (e.key === 'ArrowLeft') onAct('ko');
    } else if (jeu?.type === 'pluie' && /^[1-4]$/.test(e.key)) box.querySelector(`[data-j="rep"][data-i="${+e.key - 1}"]`)?.click();
  }, true);
  // Pluie : pause quand l'appli passe en arrière-plan, reprise au retour.
  document.addEventListener('visibilitychange', () => {
    const j = jeu;
    if (j?.type !== 'pluie' || j.repondu) return;
    if (document.hidden) { j.pause = performance.now(); cancelAnimationFrame(boucle); }
    else if (j.pause) { j.debut += performance.now() - j.pause; j.pause = 0; boucle = requestAnimationFrame(pluieTomber); }
  });
  document.body.append(box);
  const btn = Object.assign(document.createElement('button'), { className: 'jeux-btn', textContent: '🎮', title: 'Jeux kanji' });
  btn.setAttribute('aria-label', 'Jeux kanji');
  btn.addEventListener('click', () => { if (box.hidden) ouvrir(); });
  const placer = () => { const g = document.querySelector('.top .gear'); if (g && !btn.isConnected) g.before(btn); };
  placer();
  setTimeout(placer, 1500);
}

init();
