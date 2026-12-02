// Cacher un côté des tableaux de mots d'une leçon, pour s'interroger soi-même :
// « fr » = sens caché (lire le japonais, retrouver le sens) ; « jp » = mot et lecture cachés (lire le sens, retrouver
// le mot) ; « tout » = tout affiché (par défaut). Glisser le doigt sur un tableau : vers la gauche cache le sens, vers la
// droite cache le japonais, dans l'autre sens réaffiche tout. Toucher une case cachée dévoile cette ligne.
// Le choix vaut pour la leçon ouverte (pas enregistré) ; seul l'affichage change.

import { ctx } from './contexte.js';

const MODES = ['tout', 'fr', 'jp'];
let etat = { lecon: null, mode: 'tout', vues: new Set() };

export function modeDe(lecon) {
  if (etat.lecon !== lecon) etat = { lecon, mode: 'tout', vues: new Set() };
  return etat.mode;
}
export const ligneVue = cle => etat.vues.has(cle);

// Barre des 3 boutons au-dessus d'un tableau.
export function barre(lecon) {
  const m = modeDe(lecon);
  const b = (mode, txt) => `<button type="button" data-act="masque" data-mode="${mode}" aria-pressed="${m === mode}">${txt}</button>`;
  return `<div class="masque-barre" role="group" aria-label="Cacher un côté du tableau">${b('tout', 'Tout')}${b('fr', 'Cacher le sens')}${b('jp', 'Cacher le japonais')}</div>`;
}

// Applique le mode à la leçon affichée sans tout redessiner.
function appliquer(mode) {
  if (!MODES.includes(mode)) return;
  etat.mode = mode;
  etat.vues.clear();
  const art = document.querySelector('.lesson');
  if (!art) return;
  art.classList.toggle('masque-fr', mode === 'fr');
  art.classList.toggle('masque-jp', mode === 'jp');
  art.querySelectorAll('.masque-ligne.reveal').forEach(x => x.classList.remove('reveal'));
  art.querySelectorAll('[data-act="masque"]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
}

// Clic : un bouton de la barre, ou une case cachée (dévoile / recache sa ligne). Renvoie true si traité.
export function onClickMasque(e) {
  const btn = e.target.closest('[data-act="masque"]');
  if (btn) { appliquer(btn.dataset.mode); return true; }
  if (etat.mode === 'tout') return false;
  const cache = e.target.closest(etat.mode === 'fr' ? '.masque-ligne .c-fr' : '.masque-ligne .c-jp');
  if (!cache || e.target.closest('[data-act="star"]')) return false;
  const ligne = cache.closest('.masque-ligne');
  ligne.classList.toggle('reveal');
  if (ligne.classList.contains('reveal')) etat.vues.add(ligne.dataset.r); else etat.vues.delete(ligne.dataset.r);
  return true;
}

// Glisser horizontalement sur un tableau de mots.
export function initMasque() {
  let debut = null;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    debut = e.touches.length === 1 && e.target.closest('.lesson .masquable') ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!debut) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - debut.x;
    const dy = t.clientY - debut.y;
    debut = null;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx) * 0.6) return; // pas un glissement horizontal
    if (dx < 0) appliquer(etat.mode === 'jp' ? 'tout' : 'fr');
    else appliquer(etat.mode === 'fr' ? 'tout' : 'jp');
  }, { passive: true });
  // Une autre leçon ouverte : tout réaffiché.
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/lecon/')) etat.lecon = null; });
  ctx.masque = etat;
}
