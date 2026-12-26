# Le moteur (code commun des applis)

Les trois applis (grammaire, vocabulaire, kanji) utilisent le même moteur.
**Depuis le 2026-11-10, tout le code est géré par l'agent central** (dépôt
[Sapeuri2/nihongo-central](https://github.com/Sapeuri2/nihongo-central)) : la grammaire n'est plus
le dépôt de référence du moteur. Chaque appli garde sa propre copie, qui fonctionne seule.

## Qui modifie quoi

| Fichiers | Qui |
| --- | --- |
| `js/` (dont `js/config.js`), `css/`, `sw.js`, `index.html`, `manifest.webmanifest`, `icons/`, `tools/verifier.mjs`, `tools/test-parcours.mjs`, `tools/test-parcours-init.js`, `MOTEUR.md`, `moteur-version.json` | **l'agent central uniquement** |
| `data/`, `PROGRAMME.md`, partie « contenu » du `README.md`, outils de contenu (générateurs, `tools/verifier-appli.mjs`…) | l'instance Claude de l'appli |

Une instance qui a besoin d'une évolution du code (nouveau type d'exercice, réglage, correctif) ne la fait pas :
elle la décrit précisément à l'utilisateur, qui la transmet à l'agent central. Après chaque changement,
l'agent central envoie à chaque instance concernée un message : ce qui a changé, ce qu'il faut faire
(`git pull`, nouveaux champs du contenu, réglages), comment s'en servir, ce qu'il ne faut pas toucher.

**Ne jamais changer** les clés de stockage (`storageKey`, `syncKey`), le nom du fichier Gist, ni les identifiants
des leçons et des exercices déjà publiés : la progression y est rattachée.

## Fichiers du moteur (identiques dans les trois applis)

| Fichier | Rôle |
| --- | --- |
| `js/app.js` | Point d'entrée : routage, clics, clavier, démarrage |
| `js/contexte.js` | État partagé : cours chargé, série en cours, page précédente |
| `js/cours.js` | Chargement du cours (manifeste, blocs, points clés) |
| `js/progression.js` | Étapes ouvertes ou faites, maîtrise des leçons, exercices à revoir |
| `js/tirage.js` | Tirage pondéré des exercices, composition des tests et examens |
| `js/points-cles.js` | Points clés : questions surprises, questions des tests |
| `js/seance.js` | Séries d'exercices : déroulé, réponses, suite automatique, reprise |
| `js/vues.js` | Vues : accueil, leçon, question, résultat, réglages |
| `js/ma-liste.js` | Ma liste côté interface : étoile, page `#/liste`, révision |
| `js/bulle.js` | Bulle et antisèche des points clés |
| `js/jeux.js`, `js/jeux-donnees.js`, `css/jeux.css` | Mini-jeux kanji (bouton 🎮 : Swipe, Paires, Pluie) ; actifs seulement si `js/config.js` donne `jeux` (appli kanji) |
| `js/rappels.js`, `js/rappels-banque.js`, `css/rappels.css` | Rappels surprise du niveau en cours (bouton ⚡) ; actifs seulement si `js/config.js` donne `rappels` |
| `js/ui.js` | Petits éléments communs (barre de maîtrise, message bref) |
| `js/state.js` | Progression, répétition espacée, fusion entre appareils |
| `js/sync.js` | Synchronisation via un Gist GitHub privé |
| `js/text.js` | Furigana `{漢字|かんじ}`, gras, trous |
| `js/liste.js` | « Ma liste » : stockage, fusion, export |
| `css/style.css` | Apparence commune |
| `sw.js` | Hors ligne (cache nommé d'après l'adresse de l'appli) |
| `tools/verifier.mjs` | Vérification du contenu |
| `tools/test-parcours.mjs` | Test de bout en bout dans Chromium (tout le parcours, format téléphone) |
| `MOTEUR.md` | Ce fichier |
| `moteur-version.json` | Écrit par l'outil de déploiement : version du moteur et empreinte de chaque fichier de code. Si l'un d'eux est modifié dans ce dépôt, le déploiement suivant s'arrête. |

## Fichiers propres à chaque appli

| Fichier | Contenu |
| --- | --- |
| `js/config.js` | Clés de stockage, nom du fichier Gist, réglages pédagogiques |
| `css/theme.css` | Couleur principale (rouge pour la grammaire, bleu pour le vocabulaire, vert pour les kanji) |
| `index.html`, `manifest.webmanifest`, `icons/` | Nom, icône, couleur de la barre du téléphone |
| `tools/test-parcours-init.js` | Facultatif : script lancé dans la page avant l'appli pendant le test (grammaire, vocabulaire : couper les rappels surprise) |
| `data/` | Le contenu (leçons, exercices) |
| `tools/verifier-appli.mjs` | Facultatif : contrôles propres à l'appli, lancés par `tools/verifier.mjs` (code de sortie ≠ 0 = échec) |
| `README.md`, `PROGRAMME.md` | Documentation de l'appli |

## Vérifier avant chaque push

Depuis la racine du dépôt de l'appli :

```sh
node tools/verifier.mjs                  # le contenu (lance aussi tools/verifier-appli.mjs)
node tools/test-parcours.mjs             # tout le parcours dans Chromium, format téléphone
ETAPES=10 node tools/test-parcours.mjs   # version courte : les 10 premières étapes
```

Le test part d'un navigateur neuf : il ne touche jamais à la vraie progression. Il signale les erreurs JS et
les débordements horizontaux (accueil, Ma liste, réglages, chaque leçon, 1re question de chaque série).
Durée du parcours complet : environ 2 min 30 pour la grammaire et le vocabulaire, environ 13 minutes pour les kanji.

## Format : mots d'une leçon (facultatif)

Une leçon peut avoir un champ `words`, affiché en tableau Mot / Lecture / Sens avant les sections.
La colonne Lecture suit le réglage des furigana (masquée → on touche la case pour la voir).

```json
"words": [
  { "jp": "{傘|かさ}", "kana": "かさ", "fr": "parapluie", "ex": "{傘|かさ}を{買|か}いました。", "exFr": "J'ai acheté un parapluie." }
]
```

`jp`, `kana` et `fr` sont obligatoires ; `ex` (phrase d'exemple) et `exFr` (sa traduction) sont facultatifs.

## Format : points clés (facultatif)

Un point clé est une notion à marteler. Dans `data/manifest.json` : `"focus": ["data/focus/xxx.json"]`.
Une fois la leçon `unlockAfter` validée :
- une **bulle** (avec `label`) est affichée partout sauf pendant les tests et examens ; elle ouvre l'**antisèche** ;
- une carte sur l'accueil propose l'antisèche, un **défi éclair** et la maîtrise du point ;
- une question du point clé est glissée toutes les `focusEvery` questions (leçons, révisions, entraînements)
  et `focusInTests` questions sont ajoutées à chaque test et examen (elles comptent).

```json
{
  "id": "adj-i-na", "label": "い・な", "title": "Adjectifs : い ou な ?", "unlockAfter": "n5-09",
  "sheet": { "sections": [ { "h": "…", "p": ["…"], "grid": { "head": ["", "…"], "rows": [["…", "…"]] } } ], "pieges": ["…"] },
  "exercises": [ { "id": "…", "type": "choice", "uses": ["n5-08"], "…": "…" } ]
}
```

Les sections de l'antisèche ont le même format que celles d'une leçon, plus `grid` (tableau).
Une question n'apparaît que si les leçons de son `uses` sont faites. Dans tous les textes, `==texte==` surligne.
Les exercices d'un point clé peuvent être écrits à la main ou générés par un script propre à l'appli
(ex. `tools/generer-adjectifs.mjs` dans la grammaire).

## Format : mot à épingler (facultatif, `star`)

Un exercice peut dire lui-même quel mot l'épingle 📌 met dans Ma liste après la question :
`"star": { "jp": "{日本|にほん}", "kana": "にほん", "fr": "Japon" }` (`kana` et `fr` facultatifs).
`"star": null` = pas d'épingle sur cette question. Sans champ `star`, le moteur devine : phrase japonaise, sinon
bonne réponse ; si ce mot est dans un tableau `words` ou `vocab` d'une leçon, sa lecture et son sens viennent du tableau.

## Format : Ma liste (commune aux applis)

Les mots épinglés (📌) forment **une seule liste pour toutes les applis** du domaine `sapeuri2.github.io`.
- Stockage : clé fixe `nihongo-ma-liste-v1` (indépendante de `storageKey`), gérée par `js/liste.js`.
- Synchro : un Gist commun, fichier `nihongo-ma-liste.json` (trouvé par son nom, créé s'il manque), avec la clé GitHub de l'appli ouverte. Le Gist trouvé est retenu dans `nihongo-ma-liste-gist`.
- Un mot : `{ id, jp, kana, fr, app: [..], src, at, stats: { vu, juste, faux, serie, boite, prochain, dernier }, log }`.
  `id` = `jp` sans furigana. `log` = `[[horodatage, 1|0], …]` : les stats en sont déduites, ce qui permet de fusionner sans compter deux fois une réponse.
  `boite` 0 à 5 ; `prochain` = boîte → 0, 1, 3, 7, 14, 30 jours.
- Fusion : réunion des mots, ajout le plus ancien, applis d'origine et réponses réunies ; `supprimes: { id: date }` empêche un mot retiré de revenir (sauf s'il est rajouté après).
- Aucun retrait automatique : seul « Retirer de ma liste » (page `#/liste`, avec confirmation) enlève un mot.
- Réglages `js/config.js` : `listeEnabled` (`true`) et `appId` (`grammaire`, `vocabulaire`, `kanji` : sert d'étiquette et de tag Anki ; à défaut, déduit de l'adresse).
- 📌 (grisé = pas dans la liste, en couleur = dans la liste) : lignes des tableaux `words` et `vocab`, et bloc de réponse après chaque question (phrase japonaise sans trou, sinon bonne réponse, sinon le japonais de la consigne).
- Page `#/liste` + bouton 📌 + carte d'accueil : tri, « Réviser ma liste » (20 questions générées : mot → sens, sens → mot, kanji → lecture ; mauvaises réponses prises dans la liste, complétées par le vocabulaire de l'appli si elle est courte), export Anki (CSV `recto;verso;tags`), JSON, copie.
- Ces révisions comptent dans le 🔥 mais pas dans la progression de l'appli.

## Format : rappels surprise du niveau en cours (`data/rappels-n4.json`)

Dans la grammaire et le vocabulaire, un QCM surgit de temps en temps (bouton ⚡ de la barre du haut : fréquence,
quiz éclair de 10 questions, statistiques). Il ne se ferme qu'après une bonne réponse. Les questions viennent des
**trois** applis : chacune écrit son fichier `data/rappels-n4.json` (le kanji aussi, même s'il n'a pas de fenêtre :
ses questions s'affichent dans la grammaire et le vocabulaire). Le niveau est réglé à la main par l'agent central
(`rappels: 'n4'` dans `js/config.js`) ; au N3, ce sera `data/rappels-n3.json`.

**L'esprit** : réviser **tout le niveau**, même ce qui n'a pas encore été vu. Pas de question simple : chaque question
mélange **au moins 2 notions du niveau** (grammaire + vocabulaire + kanji). Toujours un QCM à cliquer.

```json
{ "niveau": "N4", "questions": [
  { "id": "g4-r001",
    "q": "Choisis la forme qui convient.",
    "jp": "{雨|あめ}が＿、{明日|あした}の{試合|しあい}は{中止|ちゅうし}になるそうです。",
    "choices": ["{降|ふ}ったら", "{降|ふ}っても", "{降|ふ}るのに", "{降|ふ}りながら"],
    "a": 0,
    "fr": "S'il pleut, il paraît que le match de demain sera annulé.",
    "explain": "**〜たら** : condition. **〜ても** dirait « même s'il pleut »… **そうです** après la forme neutre = ouï-dire.",
    "notions": ["〜たら (condition)", "〜ても", "〜のに", "そうだ (ouï-dire)"] }
] }
```

- `id` : unique et stable, **`g4-`** (grammaire), **`v4-`** (vocabulaire) ou **`k4-`** (kanji) + `rNNN`. Ne jamais
  renommer une question publiée (les statistiques y sont rattachées).
- `q` : consigne courte (facultative si la phrase suffit). `jp` : la phrase, avec 0 à 3 trous `＿`.
- `choices` : **2 à 4 choix** ; `a` = index de la bonne réponse (l'appli mélange l'ordre).
  Avec **plusieurs trous**, chaque choix est un tableau d'un morceau par trou : `[["させられて", "おきました"], …]`.
- `fr` : traduction (montrée après la réponse). `explain` : **obligatoire**, dit pourquoi la bonne réponse est juste
  **et** pourquoi les autres sont fausses (certaines notions n'ont pas encore été vues).
- `notions` : au moins 2 étiquettes courtes (montrées après la réponse ; la 1re sert dans « Tes pièges »).
- Furigana : `{漢字|かんじ}`, toujours écrits. Affichage : furigana cachés (affichés au toucher) si tous ses kanji sont connus
  (N5, premiers 20 % des kanji N4 de l'appli kanji, leçons faites dans l'appli kanji), sinon furigana au-dessus (jamais de parenthèses).
- Kanji à lire : `==試験==` **sans** furigana (sinon la réponse est donnée), choix en kana. Kanji à écrire :
  `==じてんしゃ==` et choix en kanji sans furigana (`自転車`, `自運車`…).
- Pièges : des mauvais choix crédibles (vraies erreurs d'apprenant), mais **une seule réponse possible**. Pas deux choix
  qui s'affichent pareil.
- `node tools/verifier.mjs` contrôle le fichier (ids, préfixe, choix, trous, explication, notions, furigana).

Exemples de types : bonne forme dans une phrase à plusieurs notions (たら/ば/と/なら + そうだ) ; compléter 2 trous
(causatif-passif + ておく) ; relier une forme et ce qui la suit (ながら sur la base en ます) ; paires 開く/開ける avec
ている et てくれませんか ; adverbes, compteurs, mots proches ; lecture ou écriture d'un kanji dans une phrase N4.

## Format : niveaux (N5, N4…)

Chaque bloc porte son niveau : `"level": "N5"` ou `"level": "N4"`. Les blocs d'un niveau sont rangés ensemble, dans
l'ordre, dans `data/manifest.json` (le N5 puis le N4), fichiers `data/n5/blocNN.json` puis `data/n4/blocNN.json`.
Dès qu'un bloc d'un nouveau niveau est dans le manifeste, l'accueil propose « 🚀 Commencer le N4 maintenant » :
l'utilisateur peut ouvrir ce niveau sans finir le précédent (qui reste ouvert là où il en était).

## Historique des changements du moteur

### 2026-12-26 — Mini-jeux kanji (bouton 🎮, appli kanji)
- Trois jeux sur les kanji « du moment » : leçon en cours, 3 dernières leçons faites, kanji ratés dans les jeux
  (ceux-ci reviennent plus souvent). **Swipe** : flashcards, on retourne la carte puis on glisse à droite (je savais)
  ou à gauche (à revoir, la carte revient 3 cartes plus loin). **Paires** : relier kanji ↔ sens et mot ↔ lecture,
  4 manches contre la montre (+3 s par erreur). **Pluie** : répondre (sens ou lecture) avant que le kanji touche le sol,
  ça accélère, 3 vies. Records et statistiques sur l'appareil (`nk-jeux-v1`), progression de l'appli jamais écrite.
- Contenu : rien à faire. Les jeux lisent les sections « 乗 · sens » (`**On** : … **Kun** : …`, 2e paragraphe = aide,
  `vocab`) : garder ce format.

### 2026-12-11 — Rappels N4 : furigana au-dessus, cachés sur les kanji connus
- Les kanji du N5, des premiers 20 % du N4 (ordre de l'appli kanji) et des leçons faites dans l'appli kanji s'affichent sans
  furigana ; on les touche pour les voir. Les autres ont leurs furigana au-dessus (plus de lecture entre parenthèses). Contenu : rien à faire
  (toujours écrire `{漢字|かんじ}`).

### 2026-12-04 — Rappels surprise N4 (grammaire, vocabulaire)
- La bulle い/な/て du vocabulaire disparaît (`js/memo.js`, `css/memo.css`, et `data/rappels.json` n'est plus lu).
- À la place, dans la grammaire **et** le vocabulaire : rappels surprise sur **tout le N4**, QCM mêlant plusieurs notions,
  bloqués jusqu'à une bonne réponse ; bouton ⚡ (fréquence, quiz éclair, statistiques). La fréquence choisie dans
  l'ancienne bulle est reprise. Statistiques sur l'appareil : `ng-rappels-v1`, `nv-rappels-v1` (non synchronisées).
- Grammaire : les points clés (い/な, forme て) ne glissent plus de questions surprises dans les séries ni dans les tests
  (`focusEvery: 0`, `focusInTests: 0`) ; leur antisèche et leur défi éclair restent.
- Contenu : **chaque appli écrit `data/rappels-n4.json`** (format ci-dessus). Tant qu'aucun fichier n'existe, pas de rappel.

### 2026-12-02 — Cacher un côté des tableaux de mots (s'interroger)
- Dans une leçon, au-dessus de chaque tableau `words` / `vocab` : « Tout · Cacher le sens · Cacher le japonais » ; glisser le
  doigt sur le tableau (gauche = sens caché, droite = japonais caché, l'autre sens = tout). Toucher une case cachée
  dévoile la ligne (et son exemple). Choix valable pour la leçon ouverte, rien d'enregistré (`js/masque.js`).
- Contenu : rien à faire ; le japonais à gauche (`jp`, `kana`) et le sens à droite (`fr`) des tableaux, comme aujourd'hui.

### 2026-11-15 — N4 commencé en avance : plus de rappels de leçons jamais faites
- Quand un niveau a été ouvert en avance, les rappels des leçons, les tests et les examens ne prennent que des
  exercices dont **toutes les leçons de `uses` sont faites** (ou déjà vus). Parcours normal : rien ne change.
- Contenu : rien à faire (les exercices N4 ne citent pas de leçon N5 dans `uses` : continuer ainsi).

### 2026-11-13 — Commencer le N4 sans finir le N5
- Accueil : carte « 🚀 Commencer le N4 maintenant » quand l'appli contient un niveau suivant pas encore commencé.
  Une fois ouvert, le N4 avance normalement (leçons, tests, examens) ; le N5 reste ouvert là où il en était ;
  « Continuer » mène au N4 ; « refermer » possible tant qu'aucune étape du N4 n'est faite.
- Progression : nouveau champ `niveaux` (`{ N4: { on, t } }`), fusionné entre appareils comme les étoiles. Rien d'autre ne change.
- Contenu : chaque bloc doit porter `"level"` (déjà le cas) ; les blocs N4 viennent **après** le N5 dans le manifeste.
  Avec `examEvery` = 4, garder un nombre de blocs N5 multiple de 4 (sinon un examen mélangerait N5 et N4).

### 2026-11-11 — Le Challenger (4ᵉ appli) et le lien « étoiler »
- Nouvelle appli **Challenger** (`nihongo-exo`, violette) : des séances de 30 questions écrites par une IA (Gemini, avec
  la clé de l'utilisateur) à partir des leçons ⭐, des mots 📌, du niveau en cours et de nouveautés du JLPT. Elle **lit**
  le contenu et la progression des 3 applis, sans jamais y écrire.
- Lien `#/lecon/<id>/etoiler` : ouvre la leçon et l'étoile (utilisé par le bilan du Challenger).
- `state.js` : une appli peut donner sa propre règle de fusion pour un champ (`fusionChamp`) ; rien ne change ici.
- Contenu : rien à faire. Les titres des leçons, les titres de sections (`h`), les tableaux `words` / `vocab` et
  (kanji) les sections « 町 · sens » avec « **On** : … **Kun** : … » sont lus par le Challenger : garder ces formats.

### 2026-11-10 — 📌, ⭐ sur les leçons, bouton FR, « Leçon suivante », défilement
- **📌 Ma liste** : l'épingle remplace ☆ (grisée si le mot n'est pas dans la liste). Le champ `star` des exercices
  est utilisé (voir « Format : mot à épingler »). Sans `star`, le sens et la lecture viennent des tableaux de mots
  quand le mot y est. Sur la page Ma liste, la lecture n'est plus affichée deux fois.
- **⭐ sur une leçon** (« je n'ai pas compris ») : bouton en haut de la leçon ; après une question ratée, les leçons
  de « Notions » sont étoilables d'un toucher ; ⭐ sur l'accueil et carte « Leçons à revoir » avec une révision ciblée.
  Seul l'utilisateur enlève une étoile. Stockage : `etoiles` dans la progression (synchronisé, un retrait est daté).
- **Bouton FR** (à côté de 漢, et case dans les réglages) : masque la traduction des phrases d'exemple des leçons
  (`ex[].fr`, `exFr`) ; toucher une phrase la montre. Réglage `traduction` (synchronisé). Les exercices ne changent pas.
- **« Leçon suivante »** sur une leçon déjà faite (et sur le résultat d'une leçon refaite), si elle est ouverte.
- **Défilement** : une page s'ouvre en haut ; en revenant à l'accueil (logo, « ← Accueil », bouton retour), on retrouve
  l'étape touchée et les blocs dépliés. « Abandonner » une série sur l'accueil retire bien sa carte.
- Contenu : rien à faire. Le champ `star` (déjà mis par le kanji) peut servir aux autres applis.

### 2026-11-10 — `js/app.js` découpé en modules
- `js/app.js` (1 140 lignes) est découpé en 11 fichiers (voir le tableau plus haut). **Aucun changement visible** :
  même HTML écran par écran et même stockage, vérifiés dans les trois applis par un scénario rejoué avant et après.
- `sw.js` met aussi les nouveaux fichiers en cache pour le hors ligne.
- Aucun changement pour le contenu ni pour les réglages.

### 2026-11-10 — Déploiement depuis nihongo-central, données mieux protégées
- Le code est déployé par l'outil de l'agent central (`tools/deployer.mjs` dans nihongo-central), toujours dans les
  trois applis à la fois, après les tests. Nouveau fichier `moteur-version.json` (voir plus haut) : ne pas le modifier.
- Progression et Ma liste : le moteur **garde les champs qu'il ne connaît pas** (ajoutés par une version plus récente,
  ouverte sur un autre appareil ou dans un autre onglet), à la lecture comme à la fusion entre appareils.
  Rien ne change pour les données actuelles (vérifié écran par écran et clé par clé).
- Progression ou Ma liste illisible sur l'appareil : elle est mise de côté dans `<clé>:secours`
  (ex. `ng-state-v1:secours`) au lieu d'être écrasée à la prochaine sauvegarde.
- Aucun changement pour le contenu ni pour les réglages.

### 2026-11-10 — Le moteur n'est plus pris dans la grammaire
- Le code des trois applis est géré par l'agent central (dépôt `nihongo-central`). **`tools/maj-moteur.sh` est supprimé** :
  ne plus aller chercher le moteur dans le dépôt de la grammaire.
- **Aucun changement** dans `js/`, `css/`, `sw.js`, `index.html` ni `data/` : les applis fonctionnent exactement comme avant.
- `tools/test-parcours.mjs` est maintenant dans les trois applis. Il marche avec la suite automatique (`autoNext`),
  vérifie aussi l'accueil, Ma liste, les réglages et la 1re question de chaque série, accepte `ETAPES=n`
  et un fichier facultatif `tools/test-parcours-init.js`.

### 2026-11-04 — Suite automatique et « Ma liste »
- **Nouveau fichier `js/liste.js`** (ajouté à `tools/maj-moteur.sh` et au cache de `sw.js`).
- Nouveaux réglages dans `js/config.js` : `autoNext` (ms, `0` = désactivé), `listeEnabled`, `appId`.
- `autoNext` : après une **bonne** réponse, la bonne réponse passe en vert puis la série continue seule
  (pas d'explication ni de « Continuer ») ; toucher l'écran, ou Entrée, passe tout de suite à la suite ;
  une mauvaise réponse garde l'explication et « Continuer » ; ☆ pendant le délai garde la question à l'écran.
- « Ma liste » : voir plus haut. `sync.js` synchronise aussi la liste (Gist commun).
- `css/style.css` : étoile, page de la liste, message bref ; le tableau `vocab` a une colonne de plus (☆).

### 2026-10-28 — Plusieurs points clés
- La bulle affiche les étiquettes de tous les points clés débloqués (ex. い・な｜て) ; l'antisèche
  a un onglet par point clé.
- Les questions surprises et celles des tests alternent entre les points clés (un point souvent raté
  ne prend plus toute la place).

### 2026-10-22 — Reprise des séries, bouton furigana, série de bonnes réponses
- Bouton 漢 dans la barre du haut (ajouté par le moteur à côté de ⚙) : affiche / masque les furigana
  sans quitter l'exercice.
- Réglages : « ← Retour » ramène à la page précédente (y compris la question en cours), plus à l'accueil.
- La série en cours est gardée sur l'appareil (clé `<storageKey>:seance`) : on peut aller ailleurs,
  recharger ou fermer l'appli et la reprendre ; l'accueil affiche « Série en cours · Reprendre / Abandonner ».
  Relancer la même leçon, le même test ou le même examen reprend la série au lieu de la recommencer.
- Compteur 🔥 de bonnes réponses d'affilée (toutes séries confondues) et record, synchronisés
  (nouveau champ `stats` dans la progression).
- Avec `hideBlankTranslation: true`, chaque phrase à trous doit avoir **une seule réponse possible
  sans la traduction** ; une consigne indispensable va dans `q` (toujours visible), pas dans `fr`.

### 2026-10-22 — Points clés
- Nouveau champ `focus` dans `data/manifest.json` (voir « Format : points clés »).
- Nouveaux réglages dans `js/config.js` : `focusEvery`, `focusInTests`, `focusChallengeSize`.
- Nouveau balisage `==surligné==` ; les sections acceptent `grid` (tableau).
- Réglage utilisateur « Afficher la bulle des points clés » (page Réglages).
- Sur téléphone, les tableaux `grid` s'affichent en fiches (une par ligne, chaque case garde le titre de sa colonne).

### 2026-10-21 — Propositions de l'appli vocabulaire
- `sw.js` : les anciens caches `ng-v1` **et** `nv-v1` sont supprimés ; hors ligne, on ne cherche plus
  que dans le cache de l'appli (avant, un ancien cache pouvait ressortir de vieux fichiers).
- Leçons : champ facultatif `words` (voir plus haut).
- Nouveau réglage `hideBlankTranslation` dans `js/config.js` : dans les phrases à trous, la traduction
  reste cachée derrière « Voir la traduction » jusqu'à la réponse (`true` pour le vocabulaire,
  `false` pour la grammaire).
- `tools/verifier.mjs` lance aussi `tools/verifier-appli.mjs` s'il existe.

### 2026-10-21 — Examens intermédiaires, rappels, moteur partagé
- Séparation moteur / appli : nouveaux fichiers `js/config.js` et `css/theme.css`
  (à créer dans chaque appli ; `index.html` doit charger `css/theme.css` après `css/style.css`).
- Le service worker nomme son cache d'après l'adresse de l'appli et ne supprime que ses propres caches.
- `data/manifest.json` : nouveau champ `"miniExamEvery": 2` → un examen intermédiaire tous les 2 blocs,
  entre les grands examens (`examEvery`).
- Blocs : nouveau champ facultatif `"examTest": [...]` = questions de réflexion réservées à l'examen
  qui suit ce bloc (intermédiaire ou grand). Elles sortent toutes à cet examen, puis reviennent en révision.
- Tests et examens plus longs (30 / 40 / 60 questions par défaut) avec environ 25 % de rappels
  des leçons précédentes.
- Les exercices déjà ratés gardent longtemps plus de chances de revenir ; les exercices réussis
  peuvent revenir aussi (révision libre quand rien n'est à revoir).
- En leçon : 5 rappels mélangés aux exercices, une erreur revient jusqu'à 2 fois dans la série.
