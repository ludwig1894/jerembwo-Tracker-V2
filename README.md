# jerembwo-Tracker-V2

### 1. Présentation
- jerembwo Tracker V2 : catalogue interactif de **191 morceaux**, **14 ères**, **91 liens d’écoute**.
- Application statique : HTML/CSS/JS vanilla dans `prod/`, aucune étape de build.
- Fonctions principales : recherche, filtres, tri, navigation par ère, fiche morceau, favoris/écoutes, mini-lecteur, liens profonds.

### 2. Démarrage rapide
```bash
./prod/lancer.sh
```
- Ouvre `http://127.0.0.1:8000/index.html`.
- Le serveur s’arrête 5 s après la fermeture de l’onglet.
- Prérequis : Python 3 et un navigateur récent.

Alternative sans script :
```bash
python3 -m http.server 8000 --directory prod
```

Point important : ne pas ouvrir `prod/index.html` en `file://`, YouTube renvoie alors une erreur d’intégration (origine absente / erreur 153).

### 3. Structure du dépôt
- `prod/` : application active, autonome et déployable seule.
  - `index.html`, `styles.css`, `app.js`
  - `player-core.js` : logique partagée YouTube / SoundCloud / BandLab
  - `catalog.json` + `catalog.js` : catalogue généré
  - `lancer.sh` : serveur local de l’application
  - `assets/` : logo et couvertures d’ères

### 4. Données et synchronisation
- Source : onglet `Released` de `jerembwo Tracker.xlsx`.
- Commande :
```bash
python3 prod/sync_sheet.py
# ou avec un autre classeur :
python3 prod/sync_sheet.py chemin/vers/fichier.xlsx
```
- Le script extrait les couvertures dans `prod/assets/`, écrit `prod/catalog.json` et `prod/catalog.js`, puis met à jour les compteurs, la meta description et l’année dans `prod/index.html`.
- Ne pas modifier les fichiers générés à la main ; relancer la synchronisation.

### 5. Lecture audio
- **YouTube** : aperçu visible via l’IFrame API, synchronisé avec le mini-lecteur.
- **SoundCloud** : widget caché via la Widget API ; résolution des liens secrets et des liens supprimés via oEmbed.
- **BandLab** : lecture arrière-plan via `<audio>` et l’API publique `revision.mixdown.file`.
- **Autres liens** : ouverture externe.
- Comportement de secours : source externe si un titre est indisponible ou sans mixdown.

### 6. Bibliothèque locale et liens profonds
- Stockage dans `localStorage` sous la clé `jerembwo-tracker-v2`.
- Favoris, suivi, morceaux écoutés et historique.
- Export/import JSON depuis l’interface.
- Liens profonds : `#era-<slug>` et `#track-<id>`.

### 7. Lecteur autonome
```bash
./player/lancer.sh
```
- Sert la racine et ouvre `player.html`.
- Permet de tester rapidement un lien YouTube, SoundCloud ou BandLab.
- `lancer.sh` utilise le port 8000.

### 8. Dépannage
- SoundCloud indisponible : lien supprimé/privé ou réseau ; le bouton source externe reste disponible.
- BandLab indisponible : pas de mixdown, API indisponible, ou autoplay bloqué ; recliquer sur Lecture.
- Vérifications de syntaxe utiles si Node est installé : `node --check prod/app.js` et `node --check prod/player-core.js`.

### 9. Limites
- Pas de suite de tests automatisés.
- Dépendance aux API publiques et aux règles d’autoplay des navigateurs.
- Les compteurs du catalogue évoluent avec le sheet ; le README ne doit pas les dupliquer partout.
  
