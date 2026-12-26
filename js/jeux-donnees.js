// Mini-jeux kanji : données (sans page, testable dans node).
// Lit les leçons de l'appli kanji (sections « 乗 · monter » avec « **On** : … **Kun** : … », vocab)
// et choisit les kanji « du moment » : leçon en cours, dernières leçons faites, kanji fragiles.

const KANJI1 = /^([㐀-鿿]) · (.+)$/;
export const lecture = s => String(s ?? '').replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$2'); // {乗|の}る → のる
export const sansLecture = s => String(s ?? '').replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1'); // {乗|の}る → 乗る
const nettoie = s => String(s ?? '').replace(/\*\*|==/g, '').replace(/\s+/g, ' ').trim();

// Une fiche kanji par section de leçon.
export function fichesDeLecon(l) {
  const out = [];
  for (const s of l.sections || []) {
    const m = String(s.h || '').match(KANJI1);
    if (!m) continue;
    const p0 = nettoie((s.p || [])[0]);
    const on = (p0.match(/On ?: ?([^K]*)/) || [])[1]?.trim().replace(/[—–-]$/, '').trim() || '';
    const kun = (p0.match(/Kun ?: ?(.*)$/) || [])[1]?.trim() || '';
    const mots = (s.vocab || []).filter(v => v.jp && v.fr).map(v => ({ jp: v.jp, kanji: sansLecture(v.jp), kana: lecture(v.jp), fr: nettoie(v.fr) }))
      .filter(v => v.kanji !== v.kana);
    out.push({ k: m[1], sens: nettoie(m[2]), on: on === '—' ? '' : on, kun: kun === '—' ? '' : kun, aide: nettoie((s.p || [])[1] || ''), mots, lecon: l.id });
  }
  return out;
}

// Toutes les fiches, leçon par leçon, dans l'ordre du cours.
export function fichesDuCours(blocs) {
  const lecons = [];
  for (const b of blocs) for (const l of b.lessons || []) lecons.push({ id: l.id, niveau: b.level || '', fiches: fichesDeLecon(l) });
  return lecons.filter(l => l.fiches.length);
}

// Kanji du moment : leçon en cours (la suivante de la dernière faite), 3 dernières leçons faites,
// et, dans les autres leçons faites, les kanji ratés plus souvent que réussis dans les jeux.
// `etat` = progression de l'appli kanji ({ lessons: { id: { done, t } } }) ; `stats` = { 乗: { ok, ko } }.
export function kanjiDuMoment(lecons, etat = {}, stats = {}) {
  const faites = lecons.filter(l => etat.lessons?.[l.id]?.done);
  const recentes = [...faites].sort((a, b) => (etat.lessons[b.id].t || 0) - (etat.lessons[a.id].t || 0)).slice(0, 3);
  const derniere = recentes[0];
  const i = derniere ? lecons.indexOf(derniere) : -1;
  const enCours = lecons.slice(i + 1).find(l => !etat.lessons?.[l.id]?.done) || null;
  const poids = new Map();
  const ajoute = (f, w) => { if (!poids.has(f.k) || poids.get(f.k).w < w) poids.set(f.k, { f, w }); };
  for (const f of enCours?.fiches || []) ajoute(f, 3);
  recentes.forEach((l, n) => l.fiches.forEach(f => ajoute(f, 2.5 - n * 0.5)));
  for (const l of faites) for (const f of l.fiches) if ((stats[f.k]?.ko || 0) > (stats[f.k]?.ok || 0)) ajoute(f, 1.5);
  if (!poids.size && lecons[0]) lecons[0].fiches.forEach(f => ajoute(f, 3)); // rien de fait : la 1re leçon
  return { liste: [...poids.values()], enCours: enCours?.id || null, recentes: recentes.map(l => l.id) };
}

// Poids final d'un kanji : celui du moment × ce qui est raté revient plus.
export function poidsKanji(w, st) {
  return w * (st ? 1 + (3 * (st.ko || 0)) / (1 + (st.ok || 0) / 2) : 1.5);
}

// Tire `n` fiches différentes au hasard pondéré.
export function tirage(liste, n, stats = {}, hasard = Math.random) {
  const pool = liste.map(x => ({ ...x, p: poidsKanji(x.w, stats[x.f.k]) }));
  const out = [];
  while (out.length < n && pool.length) {
    let r = hasard() * pool.reduce((s, x) => s + x.p, 0);
    const i = Math.max(0, pool.findIndex(x => (r -= x.p) <= 0));
    out.push(pool.splice(i === -1 ? pool.length - 1 : i, 1)[0].f);
  }
  return out;
}

// Mauvais choix : `n` valeurs différentes de `bonne`, prises dans `toutes` (de préférence de longueur proche).
export function leurres(bonne, toutes, n = 3, hasard = Math.random) {
  const autres = [...new Set(toutes)].filter(x => x && x !== bonne);
  const proches = autres.filter(x => Math.abs(x.length - bonne.length) <= 2);
  const melange = a => a.map(x => [hasard(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  return [...melange(proches), ...melange(autres.filter(x => !proches.includes(x)))].slice(0, n);
}
