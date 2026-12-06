# Corps réalistes de la cabine

Huit silhouettes (4 femmes, 4 hommes) dont la teinte de peau se règle sur l'appareil, hors connexion.

## Origine et licences

- **Photos** : images de synthèse générées localement avec FLUX.1-schnell (licence Apache-2.0). Ces personnes n'existent pas.
- **Cartes de peau** : MediaPipe selfie multiclass (Apache-2.0), modèle de couleur et quelques retouches manuelles.
- Aucun service payant, aucun envoi de données : tout est calculé sur le téléphone.

## Fichiers (`public/corps/`, environ 1 Mo, pré-chargés pour le mode avion)

| Fichier | Contenu |
|---|---|
| `<id>.webp` | photo d'origine détourée, 768 × 1344, jamais modifiée par l'app |
| `<id>-peau.png` | R = peau, V = lisière dans les cheveux, B = peau juste sous les cheveux (sans perte) |
| `<id>-decoupe.png` | R = tête, V = corps (la tête est un calque à part, remplaçable par une photo) |
| `<id>-mini.webp` | vignette du choix de silhouette |

## Code (`src/features/fitting/`)

- `photoBodies.ts` : repères mesurés de chaque corps (épaules, taille, poignets, pieds…).
- `skinTone.ts` : les 7 teintes, le curseur (interpolation entre teintes voisines) et la recoloration en lumière linéaire.
- `usePhotoBody.ts` : chargement et création des deux calques (corps, tête).

Le personnage enregistre `photoBody` et `tone` (0 à 6 ; absent = couleur d'origine), comme les tenues de la cabine.
La teinte ne dépend pas de la silhouette.

## Refaire les ressources

Les originaux, masques, scripts et rapports sont hors du dépôt, dans `C:\IA\skin-test` (voir `TRACABILITE.md`).
`tools/cutout.py` détoure, `tools/assets.py <public/corps>` écrit les fichiers ci-dessus et
`tools/compare-app.mjs <dossier de l'app>` compare `skinTone.ts` aux 56 rendus validés (écart maximal constaté : 1 sur 255).
