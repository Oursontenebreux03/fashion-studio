# The Personal Fashion Studio

Dressing numérique personnel, installable sur téléphone (PWA), **100 % hors connexion**,
données stockées uniquement sur l'appareil. Budget supplémentaire : **0 €**.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Développement sur le PC (http://localhost:3000) |
| `npm run dev:lan` | Développement accessible depuis le téléphone (même Wi-Fi) |
| `npm run build` | Version de production dans `out/` + service worker hors ligne |
| `npm run preview` | Sert `out/` sur http://localhost:4173 |
| `npm run test:offline` | Tests automatiques en mode avion (après `build`) |
| `npm run check:i18n` | Signale les textes sans traduction anglaise |
| `npm run icons` | Régénère les icônes depuis le logo |
| `npm run lint` / `npm run typecheck` | Vérifications du code |

Tester sur téléphone : voir [docs/TESTER-SUR-TELEPHONE.md](docs/TESTER-SUR-TELEPHONE.md).

## Fonctionnalités disponibles

**Phase 1 — Fondations :** PWA installable, hors ligne complet, base locale, navigation, profil,
français et anglais (langue du téléphone au premier lancement, réglage « Langue » dans Profil).

**Phase 2 — Dressing :**
- ajout par appareil photo, galerie ou fichier ; photos compressées (1600 px) et miniatures ;
- détection automatique des couleurs (palette mode de 28 teintes), modifiable ;
- fiche complète : catégorie, type, couleurs, saisons, styles, matière, marque, taille, prix,
  notes, favori, exclusion du générateur, compteur « porté », coût par utilisation ;
- galerie avec recherche, catégories, types, filtres (couleur, saison, style, favoris) et tris ;
- **glisser-déposer depuis Photos** (iPhone) : le vêtement détouré par l’iPhone, déposé sur n’importe quelle page,
  est converti sur place en PNG transparent et enregistré aussitôt (`src/lib/images/incoming.ts`, `GarmentDrop.tsx`) ;
- **détourage local** : retrait automatique d'un fond uni, puis gomme / pinceau, annulation ;
- catégories personnalisables (renommer, créer, ordonner, types, rôle dans une tenue) ;
- **sauvegarde / restauration ZIP** avec contrôle d'intégrité SHA-256, copie de sécurité
  automatique avant restauration et retour arrière ;
- **mode sombre** (Auto / Clair / Sombre), appliqué avant l'affichage, sans flash.

**Phase 3 — Générateur de tenues** (`src/features/generator/`) :
- une tenue complète, trois idées, ou des propositions **autour d'une pièce** choisie
  (aussi accessible depuis la fiche d'un vêtement) ;
- **verrouillage** de n'importe quelle pièce (plusieurs à la fois) : « Nouvelle proposition »
  ne change que les pièces déverrouillées ; « Changer » remplace une seule pièce ;
- **exclusion** d'une pièce (réversible depuis sa fiche), retrait / ajout veste, sac, accessoire ;
- réglages saison (automatique selon la date) et style ;
- enregistrement des tenues (page Tenues), « Je la porte » (historique + compteurs) ;
- **tenue du jour** sur l'accueil, stable toute la journée.

Le moteur (`engine.ts`, `rules.ts`) est un **système de règles**, pas une IA : il tire de
nombreuses combinaisons, les note (harmonie des couleurs — base neutre + une couleur,
couleurs voisines ou complémentaires —, saison, cohérence de formalité, variété, pièces peu
portées) et choisit parmi les meilleures avec une part de hasard. Il explique chaque choix
(« Pourquoi cette tenue »). Testé par `tests/engine.spec.ts`.

**Phase 4 — Style DNA et styliste** (`src/features/style/`) :
- **Style DNA** (`/style-dna/`) : couleurs et styles préférés / à éviter, « le confort d'abord »,
  tendances apprises (couleurs, styles, associations), pièces les plus portées et oubliées,
  réinitialisation de l'apprentissage ;
- **apprentissage local** (`dna.ts`) : « J'aime » / « Pas mon style », tenue enregistrée,
  portée ou mise en favori ajoutent ou retirent des points aux pièces, couleurs, styles et
  associations ; les points s'estompent doucement (×0,97 par geste) ;
- **styliste** (`/styliste/`) : les 8 demandes prévues en un toucher + texte libre compris
  par mots-clés (`intents.ts`) — occasions (travail, rendez-vous, soirée, décontracté, chic &
  confortable), saison, couleur, pièce nommée (« avec mes baskets blanches »), conseils
  « comment porter » (`tips.ts`). L'app affiche ce qu'elle a compris et dit quand elle ne
  comprend pas. **Ce n'est pas une IA conversationnelle**, et l'interface le précise.
- Les occasions (`occasions.ts`) et les préférences (`generator/personal.ts`) sont des règles
  explicites ajoutées au moteur du générateur. Tests : `tests/style.spec.ts`, `tests/stylist.spec.ts`.

**Phase 5 (1re partie) — Organisation :**
- **Tenues** : fiche de tenue (pièces, notes, collections, dates prévues et portées), modification
  du nom / des notes / des collections, « Changer les pièces » via le générateur, planification ;
- **collections** (Travail, Quotidien, Soirée, Vacances, Été, Hiver, Looks préférés, + les vôtres) ;
- **historique** des tenues portées par mois, avec retrait d'une entrée (compteurs recalculés) ;
- **calendrier** mensuel : planifier une tenue enregistrée, une proposition automatique (saison
  de la date + occasion déduite de l'événement) ou une composition du générateur ; « Ma semaine »
  remplit les jours libres avec des tenues toutes différentes ; alerte quand une combinaison a
  été portée (21 jours) ou est prévue (±7 jours) ; « Portée » met à jour l'historique ;
- **statistiques** : chiffres clés, répartition par catégorie, couleurs, saisons, pièces les plus
  portées / jamais portées / oubliées, coût par utilisation, évolution sur 12 mois.

**Phase 5 (2e partie) — Explorer :**
- **météo facultative** (`/meteo/`, `src/lib/weather.ts`) via Open-Meteo : gratuit, sans clé ni compte
  (usage personnel non commercial). Ville ou position arrondie (~1 km) ; prévisions 7 jours ;
  hors connexion, la dernière prévision reste affichée et tout le reste fonctionne. Quand elle
  est connue, la météo remplace la saison : chaleur → pas de pièces d'hiver, froid → veste
  systématique et pas de pièces d'été, pluie → chaussures fermées, vent → moins de jupes ;
- **mode valise** (`/valise/`) : destination, durée, saison, type, activités → une tenue par jour,
  toutes différentes, en réutilisant les mêmes pièces ; liste à cocher, autres affaires,
  estimation des combinaisons, météo de la destination (facultative, 16 jours max) ;
- **wishlist** (`/wishlist/`) : photo, catégorie, couleur, prix, lien, notes ; détection des pièces
  similaires déjà possédées ; « Acheté » pré-remplit la fiche du dressing ;
- **inspirations & défis** (`/inspirations/`) : associations de couleurs (→ styliste), idées de looks
  reconstituées avec le dressing, 5 défis suivis automatiquement via l'historique.

**Phase 6 — Sauvegarde & migration** : fusion sans doublons (ou remplacement complet),
gestion des versions du format, normalisation des anciennes sauvegardes, migration vers un
téléphone vierge testée de bout en bout, rappel de sauvegarde sur l'accueil.
Voir [docs/SAUVEGARDE-ET-MIGRATION.md](docs/SAUVEGARDE-ET-MIGRATION.md).

**Évolutions — détourage précis et recherche en ligne :**
- **studio de détourage** (`src/features/cutout/`) : zoom (pincer, molette, boutons) et déplacement
  sans déformation ; loupe flottante dans le coin opposé au doigt ; contour libre ou point par point
  (déplacer, ajouter, supprimer des points, même après fermeture) ; « garder » ou « retirer »
  l'intérieur ; gomme, pinceau, fond uni automatique ; annuler / rétablir ; bords adoucis ; aperçu
  sur 5 fonds ; export en **vrai PNG transparent** (photo d'origine conservée à part, 2048 px) ;
- **recherche en ligne** (`/recherche/`, `src/features/search/`) : par texte (recherche guidée
  chez Google Shopping, Vinted, Zalando…), par image (pièces semblables du dressing hors ligne,
  puis Google Lens **après accord explicite**), ajout d'un article par son lien (aperçu Microlink :
  titre, photo, description ; prix seulement s'il est écrit sur la page) vers la wishlist ou le
  dressing ; partage Android vers l'app (`share_target`). Aucune API payante, aucun scraping.

**Évolution — cabine** (`/cabine/`, `src/features/fitting/`, onglet « Cabine » ; le Profil est le
bouton rond en haut de l'accueil). Une poupée humoristique à habiller avec son dressing :
- **corps réalistes** (`photoBodies.ts`, `skinTone.ts`) : 8 silhouettes photo, 7 teintes de peau, réglage fin et
  retour à la couleur d'origine, calculés sur l'appareil (voir `docs/CORPS-PHOTO.md`) ;
- **personnages** (`mannequin.ts`) : petit corps **stickman** (couleur au choix) ou **petit mannequin**
  (5 teintes de peau), 2 poses ; illustrations originales en SVG avec repères (épaules, taille,
  hanches, poignets, pieds…). **Plusieurs personnages** enregistrés, chacun avec sa tête ;
- **énorme tête photo** (`FaceEditor.tsx`) : appareil photo ou galerie, recadrage, luminosité, puis
  **détourage automatique** visage + cheveux (`src/lib/images/faceSegment.ts`), ovale adouci,
  détourage à la main (studio) ou photo déjà détourée (PNG). Tailles Normale / Grosse / Énorme +
  curseur, déplacement, inclinaison ; chapeau, lunettes et boucles d'oreilles suivent la tête.
  Tête dessinée si pas de photo. **Photos stockées uniquement sur le téléphone** (images `face`),
  incluses dans la sauvegarde ZIP (l'interface le signale) ;
- **pose automatique par zone du corps** (`placement.ts`) de toutes les pièces du dressing (vraies
  photos, PNG détourés) : hauts, bas, robes, vestes, chaussures, sacs (main / épaule), chapeaux,
  lunettes, colliers, foulards, boucles d'oreilles, montres, bracelets, bagues, ceintures ;
- **ajustements** : glisser, pincer à deux doigts (taille + rotation), boutons −/+, ↺/↻, flèches de
  précision, devant / derrière, replacer, remplacer, retirer ; « Générer » pose une tenue du générateur ;
- **tenues** enregistrées avec le personnage, sa tête et la position de chaque pièce (tenue normale +
  champ `fitting`), rouvertes et modifiées depuis « Tenues » ; export **PNG** recadré (partage ou
  téléchargement) ; **guide photo par type de pièce** (`guide.ts`) pour un bon rendu.
- **Détourage automatique, choix technique** : MediaPipe Image Segmenter (Google, **Apache 2.0**),
  modèle « selfie segmenter » (250 Ko, `public/models/`). Le moteur WebAssembly (~15 Mo) est copié
  depuis `node_modules` au build (`scripts/copy-mediapipe.mjs`), servi par l'app elle-même, téléchargé
  **à la première utilisation seulement** puis gardé hors ligne (cache du service worker). Aucun
  service externe, aucune photo envoyée.

### Détourage : choix technique

Le détourage par « fond uni » ne nécessite aucun modèle d'IA : il est instantané, léger et
fonctionne sur tous les téléphones. Il donne un résultat net si le vêtement est photographié
à plat sur un fond uni (drap, mur, parquet clair). Pour les photos sur fond chargé, la gomme
permet de corriger. Un détourage par IA (modèle de 40 à 80 Mo exécuté sur le téléphone)
pourra être ajouté en option si besoin.

### Format de sauvegarde

Voir `src/lib/backup/format.ts` : `manifest.json` (versions, nombres d'éléments, empreintes),
`data.json` (toutes les tables) et `images/` (toutes les photos). Le fichier est lisible
entre iPhone et Android.

## Architecture

```
src/
  app/            pages (export statique, aucune dépendance serveur)
  components/
    ui/           design system : Button, Card, Chip, BottomSheet, Toast, EmptyState
    layout/       navigation, en-têtes, transitions, initialisation
  features/       logique par domaine (home, wardrobe, profile, … puis generator, backup…)
  hooks/          état en ligne, profil, installation, date côté client
  lib/
    db/           IndexedDB (Dexie) : schéma versionné, types, réglages
    i18n/         français / anglais : `tr()`, dictionnaire, mots anglais compris par les règles
    pwa/          enregistrement du service worker et mises à jour
    storage.ts    stockage persistant
scripts/
  build-sw.mjs        génère le service worker (Workbox) après le build
  generate-icons.mjs  génère les icônes (sharp)
public/           manifest, icônes, sw-head.js
tests/            tests Playwright hors ligne
```

### Principes

- **Hors ligne réel :** au premier chargement, le service worker met en cache *toutes*
  les pages, scripts, styles, polices et icônes (~1,5 Mo). L'app s'ouvre ensuite en mode avion.
- **Données locales :** IndexedDB via Dexie. Chaque enregistrement a un UUID stable et des dates
  de création/modification, ce qui prépare la sauvegarde ZIP. Le schéma évolue par migrations
  versionnées, sans jamais effacer de données.
- **Mises à jour facultatives :** une nouvelle version s'installe en arrière-plan et n'est activée
  qu'après « Mettre à jour ».
- **Deux langues, une seule source :** les textes sont écrits en français dans le code, `tr("Ajouter")`, et traduits par
  `src/lib/i18n/en.ts`. Les données enregistrées (types, styles, couleurs) restent en français ; seul leur affichage est
  traduit. Ce que l'utilisatrice a saisi n'est jamais traduit.
- **Aucun service payant, aucune clé API, aucun compte.**

### Correctifs propres à Next.js 16 (export statique)

`scripts/build-sw.mjs` corrige deux comportements de Next.js 16 :
1. les fichiers de pré-chargement `__next.<page>/__PAGE__.txt` sont aussi copiés sous le nom
   que le navigateur demande (`__next.<page>.__PAGE__.txt`). Sans cela : erreurs 404 en ligne
   et échecs hors ligne ;
2. `public/sw-head.js` répond hors ligne aux requêtes `HEAD` que Next.js envoie aux pages
   (Workbox ne gère que `GET`).

## Hébergement gratuit : GitHub Pages

L'application est publiée automatiquement par `.github/workflows/deploy.yml` à chaque envoi
sur la branche `main` : build statique dans le sous-dossier `/<nom-du-dépôt>/`, puis mise en
ligne sur `https://<pseudo>.github.io/<nom-du-dépôt>/`.

- Gratuit pour un dépôt **public** (GitHub Pages et GitHub Actions), sans carte bancaire,
  sans facturation possible.
- Le dépôt ne contient **que le code** : aucune donnée de dressing n'y est jamais envoyée.
- Une fois l'app installée sur le téléphone, l'hébergement ne sert plus qu'aux mises à jour.

Mise en place (une seule fois) : dépôt → **Settings → Pages → Source : GitHub Actions**.

Vérifier localement l'app comme sur GitHub Pages (sous-dossier + hors connexion) :

```
npm run test:subpath
```

## Licences des dépendances

Next.js (MIT), React (MIT), Tailwind CSS (MIT), Dexie (Apache-2.0), Motion (MIT),
lucide-react (ISC), workbox-build (MIT), MediaPipe tasks-vision et modèle selfie segmenter (Apache-2.0),
sharp (Apache-2.0), Playwright (Apache-2.0), serve (MIT).
Polices Cormorant Garamond et DM Sans : SIL Open Font License, intégrées à l'app.
