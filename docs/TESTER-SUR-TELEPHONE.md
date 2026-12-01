# Tester l'application sur votre téléphone

Toutes les commandes se lancent depuis le dossier `fashion-studio`.

## 1. Tester l'interface (rapide, sans le mode hors ligne)

Le téléphone et le PC doivent être connectés au **même Wi-Fi**.

```powershell
npm run dev:lan
```

Sur le téléphone, ouvrez `http://<IP-du-PC>:3000`.
Pour trouver l'IP du PC : `ipconfig` → ligne « Adresse IPv4 » de la carte Wi-Fi (souvent `192.168.1.x`).

> Si la page ne s'ouvre pas : autorisez Node.js dans le pare-feu Windows (réseau privé).

**Limite :** en `http://192.168…` le navigateur ne considère pas la page comme « sécurisée ».
Le service worker (hors ligne) et l'installation ne sont donc **pas** actifs dans ce mode.
Les données, elles, fonctionnent normalement.

## 2. Tester le vrai fonctionnement hors ligne

Il faut la version de production, servie en HTTPS ou en `localhost`.

### Android : câble USB (gratuit, recommandé)

1. Sur le téléphone : activez les *Options pour les développeurs*, puis le *Débogage USB*.
2. Branchez le téléphone au PC.
3. Sur le PC :
   ```powershell
   npm run build
   ```
   ```powershell
   npm run preview
   ```
4. Dans Chrome sur le PC, ouvrez `chrome://inspect/#devices` → **Port forwarding** → ajoutez `4173` → `localhost:4173`, cochez *Enable port forwarding*.
5. Sur le téléphone, dans Chrome : ouvrez `http://localhost:4173`.
   C'est un contexte « sécurisé » : l'installation et le hors ligne fonctionnent.
6. Menu ⋮ → **Installer l'application**. Passez en **mode avion** et rouvrez l'app depuis son icône.

### iPhone

Safari exige un vrai HTTPS. La solution gratuite et simple : publier une version de test
sur GitHub Pages (voir `README.md`, section Hébergement), puis l'ouvrir dans Safari.

## 3. Tests automatiques (sur le PC)

```powershell
npm run build
```
```powershell
npm run test:offline
```

Ces tests ouvrent l'app dans un Chrome mobile simulé, coupent le réseau et vérifient :
ouverture, navigation dans les 6 rubriques, lecture/écriture des données,
persistance après fermeture, absence totale d'erreur.

## Bon à savoir

- **iPhone :** installez l'app sur l'écran d'accueil *avant* d'ajouter des vêtements.
  Safari et l'app installée ont des données séparées.
- **Mises à jour :** quand une nouvelle version est publiée, l'app affiche
  « Une nouvelle version est disponible ». Vos données ne sont jamais effacées.
- **Deux téléphones = deux dressings totalement indépendants**, sans rien configurer.
