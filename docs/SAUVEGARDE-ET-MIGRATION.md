# Sauvegarde, restauration et changement de téléphone

Tout le dressing est stocké **uniquement sur le téléphone**. La sauvegarde ZIP est le
mécanisme officiel pour le protéger et le transférer. Elle est gratuite, fonctionne hors
connexion et passe de l'iPhone à Android (et inversement).

## Ce que contient la sauvegarde

Un fichier `fashion-studio-<prénom>-AAAA-MM-JJ.zip` :

| Fichier | Contenu |
|---|---|
| `manifest.json` | versions (format, application, données), date, identifiant du dressing, nombre d'éléments, **empreinte SHA-256 de chaque fichier** |
| `data.json` | vêtements, catégories, tenues, collections, calendrier, historique, wishlist, valises, réglages (profil, thème, Style DNA, météo, défis…) |
| `images/…` | toutes les photos : originales, détourées, miniatures, photos de la wishlist |

## Sauvegarder

Profil → **Sauvegarde & restauration** → « Sauvegarder mon dressing », puis « Enregistrer le fichier ».

- **iPhone** : « Enregistrer dans Fichiers » (iCloud Drive ou « Sur mon iPhone »), AirDrop, Mail…
- **Android** : « Enregistrer » (Téléchargements), Google Drive, Partage à proximité, Gmail…

Un rappel s'affiche sur l'accueil si la dernière sauvegarde date de plus de 14 jours.

## Changer de téléphone

1. **Ancien téléphone** : sauvegardez.
2. **Transférez le fichier** vers le nouveau téléphone (AirDrop, Partage à proximité, Drive,
   iCloud, e-mail, câble USB, carte SD…).
3. **Nouveau téléphone** : installez l'application (Profil → Installer), puis
   Profil → Sauvegarde & restauration → « Restaurer mon dressing » → choisissez le fichier.

Sur un téléphone neuf (dressing vide), la restauration reprend tout tel quel, y compris
l'identité du dressing, le thème et le Style DNA.

> **iPhone** : installez l'app sur l'écran d'accueil *avant* de restaurer. Safari et l'app
> installée ne partagent pas leurs données.

## Restaurer : « Fusionner » ou « Tout remplacer »

Quand le téléphone contient déjà des vêtements, deux choix :

- **Fusionner** *(recommandé)* : ajoute ce qui manque, garde **la version la plus récente**
  de chaque élément et **évite les doublons**. Une pièce d'un autre dressing identique à une
  pièce existante (même nom, catégorie, couleur et marque) n'est pas dupliquée : les tenues,
  dates et historiques importés pointent vers la pièce existante. Les réglages de ce
  téléphone (profil, thème, Style DNA) sont conservés. Les compteurs « porté » sont recalculés.
- **Tout remplacer** : le téléphone reprend exactement le contenu de la sauvegarde.

## Sécurité

- Le fichier est **entièrement vérifié avant toute modification** : archive valide, format
  reconnu, empreinte SHA-256 de chaque fichier, données complètes, liens entre vêtements,
  catégories et photos.
- Une **copie de sécurité** des données actuelles est faite automatiquement juste avant la
  restauration. Le bouton « Revenir à l'état d'avant la dernière restauration » la rétablit.
- La restauration s'applique en **une seule transaction** : en cas de problème (batterie,
  fermeture de l'app), rien n'est modifié.
- **Versions** : une sauvegarde faite par une version plus récente de l'app est refusée
  (avec un message clair). Une sauvegarde plus ancienne est convertie au format actuel
  (`src/lib/backup/migrations.ts`) et ses champs manquants sont complétés.
- Une sauvegarde d'un **autre dressing** est signalée avant la fusion.

Tests automatiques correspondants : `tests/wardrobe.spec.ts` (sauvegarde, fichiers corrompus,
retour arrière), `tests/migration.spec.ts` (migration vers un téléphone vierge, fusion sans
doublons, versions, 40 pièces avec photos : export ≈ 2 s, restauration ≈ 1 s sur PC).

---

## Étude : transfert direct sans manipuler de fichier (amélioration future)

Contrainte : **0 €**, aucun serveur à maintenir, aucun compte imposé.

| Solution | Gratuit | Sans serveur | Verdict |
|---|---|---|---|
| **Feuille de partage du téléphone** (AirDrop, Partage à proximité / Quick Share) | ✅ | ✅ | **Déjà disponible** : « Enregistrer le fichier » ouvre la feuille de partage. Entre deux iPhone (AirDrop) ou deux Android (Quick Share), c'est un transfert direct en deux touchers. iPhone ↔ Android : passer par un e-mail ou un cloud. |
| **Cloud personnel déjà possédé** (iCloud Drive, Google Drive) via « Enregistrer dans Fichiers » | ✅ | ✅ | **Déjà disponible** de la même façon, sans connexion de l'app à un compte. Une intégration directe (API Google Drive) demanderait une configuration OAuth : non retenue pour l'instant. |
| **WebRTC pair-à-pair** (téléphone à téléphone sur le même Wi-Fi) | ✅ | ⚠️ | Il faut un serveur de mise en relation. Variante sans serveur : échange de QR codes entre les deux téléphones (plusieurs codes), lourde à utiliser. Possible en option future, sans urgence. |
| **QR code contenant les données** | ✅ | ✅ | Inadapté : un QR code contient ~3 Ko, une sauvegarde avec photos plusieurs Mo. |
| **Synchronisation cloud automatique** (Firebase, Supabase…) | ❌ / risque de frais | ❌ | **Écartée** : contraire au budget 0 € et à la confidentialité locale. |

**Conclusion** : la feuille de partage native couvre déjà le « transfert direct » gratuit
entre deux téléphones de même marque. Le fichier ZIP reste le mécanisme universel et
prioritaire. Un transfert WebRTC par QR codes pourra être étudié plus tard si le besoin
se confirme.
