// Rappels surprise du niveau en cours : format des questions, contrôle, mise en forme, tirage.
// Module sans page (aucun document, aucun localStorage) : utilisé par js/rappels.js dans le navigateur
// et par tools/verifier.mjs (node) pour contrôler les fichiers data/rappels-<niveau>.json écrits par les instances.
//
// Format d'un fichier data/rappels-n4.json (un par appli de cours : grammaire, vocabulaire, kanji) :
// { "niveau": "N4", "questions": [ {
//     "id": "g4-r001",                       // unique, stable, préfixe de l'appli : g, v ou k + chiffre du niveau
//     "q": "Choisis la forme qui convient.",  // consigne (facultative si la phrase suffit)
//     "jp": "{雨|あめ}が＿、{試合|しあい}は{中止|ちゅうし}になるそうです。", // phrase ; ＿ = trou (0 à 3)
//     "choices": ["{降|ふ}ったら", "{降|ふ}って", "{降|ふ}るので", "{降|ふ}らないで"], // 2 à 4 choix ; avec plusieurs ＿ : un tableau par choix
//     "a": 0,                                 // index de la bonne réponse
//     "fr": "S'il pleut, il paraît que le match sera annulé.",
//     "explain": "…",                         // obligatoire : pourquoi c'est juste ET pourquoi les autres sont faux
//     "notions": ["〜たら", "〜そうです (ouï-dire)"] // au moins 2 notions du niveau
// } ] }
// Furigana : {漢字|かんじ}, au-dessus du kanji ; cachés (lecture au toucher) si ses kanji sont déjà connus. Kanji à lire : ==漢字== sans furigana.

import { esc } from './text.js';

export const MAX_CHOIX = 4;
export const MAX_TROUS = 3;
export const LETTRES = { g: 'grammaire', v: 'vocabulaire', k: 'kanji' };

const KANJI = /[㐀-鿿]/;

// Texte du contenu → HTML : **gras**, ==surligné==, et {漢字|かんじ} :
// - kanji tous connus (`connus`, ensemble de kanji) : furigana cachés (kanji touché → affichés) ;
// - sinon : furigana au-dessus du kanji, comme dans le reste de l'appli.
const KANJI_G = /[㐀-鿿]/g;
export const tousConnus = (mot, connus) => !!connus && (mot.match(KANJI_G) || []).every(c => connus.has(c));

export function txt(s, connus = null) {
  return esc(s)
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, (_, k, r) => (tousConnus(k, connus)
      ? `<ruby class="r-cache">${k}<rt>${r}</rt></ruby>`
      : `<ruby>${k}<rt>${r}</rt></ruby>`))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/==(.+?)==/g, '<mark>$1</mark>');
}

// Kanji étudiés dans une leçon de l'appli kanji : sections titrées « 町 · ville, quartier ».
export function kanjiDeLecon(l) {
  return (l.sections || []).map(x => String(x.h || '').match(/^([㐀-鿿]) · /)?.[1]).filter(Boolean).join('');
}

// Kanji connus : tout le N5, les premiers `PART_N4` des kanji N4 (ordre de l'appli kanji),
// plus ceux des leçons faites dans l'appli kanji.
// `carte` = { n5: '日本人…', lecons: { 'k4-01': '町村…' } } (leçons N4 dans l'ordre) ; `faites` = ids des leçons validées.
export const PART_N4 = 0.2;
export function kanjiConnus(carte, faites = [], part = PART_N4) {
  if (!carte) return null;
  const n4 = Object.values(carte.lecons).join('');
  const debut = [...n4].slice(0, Math.ceil([...n4].length * part));
  return new Set([...carte.n5, ...debut, ...faites.flatMap(id => [...(carte.lecons[id] || '')])]);
}

// Texte brut (sans balisage ni lecture) : pour comparer deux choix.
export const brut = s => String(s ?? '').replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1').replace(/\*\*|==/g, '');

export const trous = q => String(q.jp || '').split('＿').length - 1;

// Les morceaux d'un choix (un par trou ; un seul s'il n'y a pas de trou ou un seul trou).
export const morceaux = c => (Array.isArray(c) ? c : [c]);

// Un choix affiché sur un bouton : « A … B » s'il remplit plusieurs trous.
export const choixHTML = (c, connus = null) => morceaux(c).map(x => txt(x, connus)).join(' <span class="r-sep">…</span> ');

// Phrase avec ses trous ; `rempli` (un choix) remplit les trous une fois la réponse donnée.
export function phraseHTML(q, rempli = null, connus = null) {
  const parts = String(q.jp || '').split('＿');
  const m = rempli == null ? [] : morceaux(rempli);
  return parts.map(x => txt(x, connus)).reduce((h, p, i) => {
    if (i === 0) return p;
    const f = m[i - 1];
    return `${h}<span class="blank${f == null ? '' : ' filled'}">${f == null ? '' : txt(f, connus)}</span>${p}`;
  }, '');
}

// Contrôle d'un fichier de rappels. `prefixe` : 'g', 'v' ou 'k' (facultatif). Renvoie la liste des problèmes.
export function verifierBanque(data, prefixe = null, fichier = 'rappels') {
  const errs = [];
  const err = (ou, m) => errs.push(`${fichier} ${ou} : ${m}`);
  if (!data || !Array.isArray(data.questions)) return [`${fichier} : il faut { "niveau": "N4", "questions": [ … ] }`];
  const ids = new Set();
  const balisage = (ou, s) => {
    if (typeof s !== 'string') return;
    if (/[{}|]/.test(s.replace(/\{[^|{}]+\|[^{}]+\}/g, ''))) err(ou, `furigana mal formés : ${s}`);
    for (const [, k] of s.matchAll(/==(.+?)==/g)) if (/\{/.test(k)) err(ou, `kanji à lire (==…==) avec ses furigana : la réponse serait donnée (${k})`);
  };
  data.questions.forEach((q, n) => {
    const ou = q?.id || `question n°${n + 1}`;
    if (!q || typeof q !== 'object') return err(ou, 'question illisible');
    if (!q.id || typeof q.id !== 'string') err(ou, 'id manquant');
    else {
      if (ids.has(q.id)) err(ou, 'id en double');
      ids.add(q.id);
      if (prefixe && !q.id.startsWith(prefixe)) err(ou, `l'id doit commencer par « ${prefixe} »`);
    }
    if (!q.jp && !q.q) err(ou, 'ni phrase (jp) ni consigne (q)');
    const t = trous(q);
    if (t > MAX_TROUS) err(ou, `au plus ${MAX_TROUS} trous ＿`);
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > MAX_CHOIX) err(ou, `il faut entre 2 et ${MAX_CHOIX} choix`);
    else {
      if (!Number.isInteger(q.a) || q.a < 0 || q.a >= q.choices.length) err(ou, `bonne réponse a=${q.a} hors limites`);
      q.choices.forEach(c => {
        const m = morceaux(c);
        if (m.some(x => typeof x !== 'string' || !x.trim())) err(ou, `choix vide ou illisible : ${JSON.stringify(c)}`);
        if (t > 1 && m.length !== t) err(ou, `${t} trous : chaque choix doit être un tableau de ${t} morceaux (${JSON.stringify(c)})`);
        if (t <= 1 && Array.isArray(c) && c.length !== 1) err(ou, `un seul trou : chaque choix est un simple texte (${JSON.stringify(c)})`);
        m.forEach(x => balisage(ou, x));
      });
      const vus = q.choices.map(c => morceaux(c).map(brut).join('…'));
      if (new Set(vus).size !== vus.length) err(ou, 'deux choix identiques (même sans furigana)');
    }
    if (!q.explain || typeof q.explain !== 'string') err(ou, 'explication (explain) obligatoire');
    if (!Array.isArray(q.notions) || q.notions.filter(x => typeof x === 'string' && x.trim()).length < 2) err(ou, 'au moins 2 notions (notions)');
    ['q', 'jp', 'fr', 'explain'].forEach(k => balisage(ou, q[k]));
    if (q.jp && !KANJI.test(q.jp) && !/[ぁ-ヿ]/.test(q.jp)) err(ou, 'la phrase jp ne contient pas de japonais');
  });
  return errs;
}

// Garde seulement les questions jouables (un fichier à moitié faux n'empêche pas les autres de servir).
export function questionsValides(data, appli) {
  if (!data || !Array.isArray(data.questions)) return [];
  return data.questions
    .filter(q => verifierBanque({ questions: [q] }).length === 0)
    .map(q => ({ ...q, appli }));
}

// Tirage pondéré : une question ratée revient plus souvent, une jamais vue passe avant une réussie,
// et les dernières posées sont écartées (tant qu'il en reste d'autres).
export function poids(st) {
  if (!st) return 2;
  return 1 + (3 * (st.ko || 0)) / (1 + (st.ok || 0) / 2);
}

export function tirer(questions, stats = {}, recentes = [], hasard = Math.random) {
  if (!questions.length) return null;
  const loin = questions.filter(q => !recentes.includes(q.id));
  const pool = loin.length ? loin : questions;
  const total = pool.reduce((s, q) => s + poids(stats[q.id]), 0);
  let x = hasard() * total;
  return pool.find(q => (x -= poids(stats[q.id])) <= 0) || pool[pool.length - 1];
}
