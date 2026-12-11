// Rappels surprise du niveau en cours (N4, N3…) : un QCM qui surgit de temps en temps pendant
// que tu utilises l'appli et ne se ferme qu'après une bonne réponse. Chaque question mélange
// plusieurs notions du niveau (grammaire, vocabulaire, kanji), même celles pas encore vues.
//
// Questions : data/rappels-<niveau>.json des 3 applis de cours (écrites par leurs instances), lues à la
// même adresse (sapeuri2.github.io/nihongo-<appli>/). Format et contrôles : js/rappels-banque.js.
// Actif seulement si js/config.js donne `rappels` (niveau) et `rappelsKey` (statistiques, sur l'appareil).
// Bouton ⚡ dans la barre du haut : fréquence, quiz éclair, statistiques.

import { CONFIG } from './config.js';
import { esc } from './text.js';
import { LETTRES, choixHTML, kanjiConnus, kanjiDeLecon, phraseHTML, questionsValides, tirer, txt } from './rappels-banque.js';

const NIVEAU = CONFIG.rappels;
const KEY = CONFIG.rappelsKey;
const FREQ = { souvent: 3, normal: 7, rarement: 15, jamais: 0 }; // minutes d'utilisation entre deux rappels
const ECLAIR = 10;
const RECENTES = 30; // questions récentes écartées du tirage
const APPLIS = ['grammaire', 'vocabulaire', 'kanji'];
const NOMS = { grammaire: 'Grammaire', vocabulaire: 'Vocabulaire', kanji: 'Kanji' };

let questions = [];
let connus = null; // kanji déjà étudiés : furigana cachés (kanji touché → furigana)
let parAppli = {};
let mem = null;
let box = null;
let quiz = null; // { mode, q, ordre, picked, n, okCount }
let usedSec = 0;
let nextAt = Infinity;

function load() {
  const base = { freq: 'souvent', stats: {}, recentes: [], streak: 0, best: 0 };
  try {
    const m = { ...base, ...JSON.parse(localStorage.getItem(KEY) || 'null') };
    if (!localStorage.getItem(KEY)) {
      // Première fois : reprend la fréquence choisie dans l'ancienne bulle い/な/て du vocabulaire.
      const old = JSON.parse(localStorage.getItem('nv-memo-v1') || 'null');
      if (old?.freq in FREQ) m.freq = old.freq;
    }
    if (!(m.freq in FREQ)) m.freq = base.freq;
    return m;
  } catch { return base; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* stockage indisponible */ }
}

const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const juste = () => quiz && quiz.picked != null && quiz.ordre[quiz.picked] === quiz.q.a;

function nouvelle() {
  const q = tirer(questions, mem.stats, mem.recentes);
  mem.recentes = [q.id, ...mem.recentes.filter(id => id !== q.id)].slice(0, Math.min(RECENTES, Math.floor(questions.length / 2)));
  save();
  return { q, ordre: shuffle(q.choices.map((_, i) => i)), picked: null };
}

function noter(q, ok) {
  const st = mem.stats[q.id] || { ok: 0, ko: 0 };
  if (ok) st.ok++; else st.ko++;
  st.t = Date.now();
  mem.stats[q.id] = st;
  mem.streak = ok ? mem.streak + 1 : 0;
  mem.best = Math.max(mem.best, mem.streak);
  save();
}

// ---------- Vues ----------

const niveau = () => String(NIVEAU || '').toUpperCase();

function viewQuiz() {
  const { q, ordre, picked, mode } = quiz;
  const answered = picked != null;
  const ok = juste();
  const titre = mode === 'surprise' ? `⚡ Rappel ${niveau()}` : `Quiz éclair ${niveau()} · ${quiz.n + 1}/${ECLAIR}`;
  let h = `<div class="r-head"><h2>${titre}</h2><span class="r-app">${NOMS[q.appli]}</span>`
    + `${mode === 'eclair' ? '<button class="r-x" data-r="close" aria-label="Fermer">✕</button>' : ''}</div>`;
  if (q.q) h += `<p class="r-consigne">${txt(q.q, connus)}</p>`;
  if (q.jp) h += `<p class="jp r-phrase">${phraseHTML(q, answered ? q.choices[q.a] : null, connus)}</p>`;
  h += `<div class="choices r-choices">${ordre.map((ci, k) => {
    let cls = 'choice';
    if (answered) cls += ci === q.a ? ' good' : k === picked ? ' bad' : ' dim';
    return `<button class="${cls}" data-r="pick" data-k="${k}" ${answered ? 'disabled' : ''}><span class="key">${k + 1}</span><span class="jp">${choixHTML(q.choices[ci], connus)}</span></button>`;
  }).join('')}</div>`;
  if (answered) {
    h += `<div class="fb ${ok ? 'ok' : 'ko'}"><strong>${ok ? '✓ Correct' : '✗ Raté'}</strong>`;
    if (!q.jp || !q.jp.includes('＿')) h += `<p>Réponse : <span class="jp">${choixHTML(q.choices[q.a], connus)}</span></p>`;
    if (q.fr) h += `<p class="r-fr">« ${esc(q.fr)} »</p>`;
    h += `<div class="r-explain">${txt(q.explain, connus)}</div>`;
    h += `<p class="r-notions">${q.notions.map(n => `<span class="r-notion">${txt(n, connus)}</span>`).join('')}</p>`;
    if (mode === 'surprise') {
      h += ok
        ? '<div class="r-actions"><button class="btn primary" data-r="close">Continuer</button><button class="btn" data-r="again">Encore une</button></div>'
        : '<p class="small">Une bonne réponse pour fermer.</p><div class="r-actions"><button class="btn primary" data-r="again">Une autre</button></div>';
    } else if (quiz.n + 1 < ECLAIR) h += '<div class="r-actions"><button class="btn primary" data-r="next">Suivante</button></div>';
    else h += `<p><strong>Score : ${quiz.okCount}/${ECLAIR}</strong></p><div class="r-actions"><button class="btn primary" data-r="eclair">Recommencer</button><button class="btn" data-r="panneau">Retour</button></div>`;
    h += '</div>';
  }
  return h;
}

function viewPanneau() {
  const vues = questions.filter(q => mem.stats[q.id]);
  const pieges = vues.filter(q => mem.stats[q.id].ko)
    .sort((a, b) => mem.stats[b.id].ko - mem.stats[a.id].ko).slice(0, 5);
  const compte = APPLIS.map(a => `${NOMS[a]} : <strong>${parAppli[a] || 0}</strong>`).join(' · ');
  return `<div class="r-head"><h2>⚡ Rappels ${niveau()}</h2><button class="r-x" data-r="close" aria-label="Fermer">✕</button></div>
  <p class="small muted">Un QCM surgit pendant que tu utilises l'appli. Chaque question mélange plusieurs notions
    du ${niveau()} (grammaire, vocabulaire, kanji), même celles que tu n'as pas encore vues.
    Il ne se ferme qu'après une bonne réponse.</p>
  <p class="small muted">Les kanji du N5, du début du N4 et des leçons faites dans l'appli kanji n'ont pas de furigana :
    touche-les pour les voir. Les autres ont leurs furigana au-dessus.</p>
  <section class="r-card"><h3>Fréquence</h3>
    <div class="r-seg">${Object.keys(FREQ).map(f => `<button data-r="freq" data-f="${f}" class="${mem.freq === f ? 'on' : ''}">${f}</button>`).join('')}</div>
  </section>
  <section class="r-card"><h3>Questions</h3>
    <p class="small">${compte}</p>
    ${questions.length
    ? `<p class="small">Déjà posées : <strong>${vues.length}</strong> / ${questions.length} · série : <strong>${mem.streak}</strong> · record : <strong>${mem.best}</strong></p>`
    : '<p class="small muted">Pas encore de questions : elles arrivent avec le contenu des applis.</p>'}
    ${pieges.length ? `<p class="small">Tes pièges : ${pieges.map(q => `<span class="r-notion">${txt(q.notions[0], connus)}</span>`).join('')}</p>` : ''}
  </section>
  ${questions.length ? `<div class="r-actions"><button class="btn primary" data-r="eclair">Quiz éclair (${ECLAIR} questions)</button></div>` : ''}`;
}

function show(html) {
  box.querySelector('.r-box').innerHTML = html;
  box.hidden = false;
  document.documentElement.classList.add('rappel-open');
}

function close() {
  box.hidden = true;
  quiz = null;
  document.documentElement.classList.remove('rappel-open');
  schedule();
}

function startQuiz(mode) {
  quiz = { mode, n: 0, okCount: 0, ...nouvelle() };
  show(viewQuiz());
  box.querySelector('.r-box').scrollTop = 0;
}

function onAct(act, el) {
  if (act === 'close') {
    if (quiz?.mode === 'surprise' && !juste()) return; // bloqué tant que la bonne réponse n'est pas trouvée
    close();
  } else if (act === 'panneau') { quiz = null; show(viewPanneau()); }
  else if (act === 'eclair') { if (questions.length) startQuiz('eclair'); }
  else if (act === 'freq') { mem.freq = el.dataset.f; save(); schedule(); show(viewPanneau()); }
  else if (act === 'pick' && quiz && quiz.picked == null) {
    quiz.picked = +el.dataset.k;
    const ok = juste();
    if (ok) quiz.okCount++;
    noter(quiz.q, ok);
    show(viewQuiz());
  } else if (act === 'again' && quiz) { Object.assign(quiz, nouvelle()); show(viewQuiz()); box.querySelector('.r-box').scrollTop = 0; }
  else if (act === 'next' && quiz) { quiz.n++; Object.assign(quiz, nouvelle()); show(viewQuiz()); box.querySelector('.r-box').scrollTop = 0; }
}

// ---------- Rappels surprise ----------

function schedule() {
  const m = FREQ[mem.freq] || 0;
  nextAt = m && questions.length ? usedSec + Math.round(m * 60 * (0.6 + 0.8 * Math.random())) : Infinity;
}

function tick() {
  if (document.visibilityState !== 'visible' || !box.hidden) return;
  usedSec++;
  if (usedSec < nextAt) return;
  // Pas pendant les réglages (clé de synchro) ni pendant une saisie.
  if (location.hash === '#/reglages' || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { nextAt = usedSec + 30; return; }
  startQuiz('surprise');
}

// ---------- Démarrage ----------

// Adresse du fichier de rappels d'une appli : le sien dans data/, ceux des autres à côté (même origine).
const urlRappels = a => (a === CONFIG.appId ? `data/rappels-${NIVEAU}.json` : `../nihongo-${a}/data/rappels-${NIVEAU}.json`);

async function charger() {
  const res = await Promise.allSettled(APPLIS.map(async a => {
    const r = await fetch(urlRappels(a), { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${a} : ${r.status}`);
    return questionsValides(await r.json(), a);
  }));
  parAppli = {};
  questions = [];
  res.forEach((r, i) => {
    const qs = r.status === 'fulfilled' ? r.value : [];
    parAppli[APPLIS[i]] = qs.length;
    questions.push(...qs);
  });
  // Les lettres d'id (g, v, k) rangent chaque question dans son appli même si elle est servie ailleurs.
  for (const q of questions) if (LETTRES[q.id[0]]) q.appli = LETTRES[q.id[0]];
}

// Kanji connus (N5 + début du N4 + leçons faites) : contenu de l'appli kanji (carte leçon → kanji, gardée un jour dans les statistiques)
// et sa progression sur cet appareil (nk-state-v1, lue seulement).
const JOUR = 24 * 3600 * 1000;
const urlKanji = f => (CONFIG.appId === 'kanji' ? f : `../nihongo-kanji/${f}`);

async function carteKanji() {
  if (mem.carte && Date.now() - (mem.carte.t || 0) < JOUR) return mem.carte;
  try {
    const json = async f => { const r = await fetch(urlKanji(f), { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
    const man = await json('data/manifest.json');
    const blocs = await Promise.all(man.blocks.map(json));
    const carte = { t: Date.now(), n5: '', lecons: {} };
    for (const b of blocs) {
      for (const l of b.lessons) {
        const k = kanjiDeLecon(l);
        if (String(b.level).toUpperCase() === 'N5') carte.n5 += k; else carte.lecons[l.id] = k;
      }
    }
    mem.carte = carte;
    save();
  } catch { /* hors ligne : on garde l'ancienne carte s'il y en a une */ }
  return mem.carte || null;
}

async function chargerConnus() {
  let faites = [];
  try { faites = Object.entries(JSON.parse(localStorage.getItem('nk-state-v1') || '{}').lessons || {}).filter(([, v]) => v?.done).map(([id]) => id); } catch { /* illisible */ }
  connus = kanjiConnus(await carteKanji(), faites);
}

async function init() {
  if (!NIVEAU || !KEY) return;
  mem = load();
  box = document.createElement('div');
  box.className = 'rappel-overlay';
  box.hidden = true;
  box.innerHTML = '<div class="r-box" role="dialog" aria-modal="true"></div>';
  box.addEventListener('click', e => {
    if (e.target === box) return onAct('close');
    // Kanji connu touché (hors bouton de choix) : affiche ou cache ses furigana.
    const cache = e.target.closest('.r-cache');
    if (cache && !cache.closest('button')) return cache.classList.toggle('vu');
    const el = e.target.closest('[data-r]');
    if (el && !el.disabled) onAct(el.dataset.r, el);
  });
  // Fenêtre ouverte : les touches vont au quiz, pas à l'exercice en dessous.
  window.addEventListener('keydown', e => {
    if (box.hidden) return;
    e.stopImmediatePropagation();
    if (/^[1-4]$/.test(e.key)) box.querySelector(`[data-r="pick"][data-k="${+e.key - 1}"]`)?.click();
    else if (e.key === 'Enter') { e.preventDefault(); box.querySelector('.r-actions .btn.primary')?.click(); }
    else if (e.key === 'Escape') onAct('close');
  }, true);
  document.body.append(box);
  // Bouton ⚡ dans la barre du haut (avant la roue des réglages).
  const btn = Object.assign(document.createElement('button'), { className: 'rappel-btn', textContent: '⚡', title: `Rappels ${niveau()}` });
  btn.setAttribute('aria-label', `Rappels ${niveau()} : fréquence, quiz éclair`);
  btn.addEventListener('click', () => { if (box.hidden) show(viewPanneau()); });
  const placer = () => { const g = document.querySelector('.top .gear'); if (g && !btn.isConnected) g.before(btn); };
  placer();
  setTimeout(placer, 1500); // si la barre est complétée après coup par le moteur

  await Promise.all([charger(), chargerConnus()]);
  // Premier rappel assez vite, puis au rythme choisi.
  const m = FREQ[mem.freq] || 0;
  nextAt = m && questions.length ? Math.round(m * 60 * (0.2 + 0.3 * Math.random())) : Infinity;
  setInterval(tick, 1000);
}

init();
