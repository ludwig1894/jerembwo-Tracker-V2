# jerembwo Tracker V2

Catalogue interactif et lecteur web pour l’univers musical de **jerembwo** : 14 ères, 192 morceaux, notes, couvertures et liens d’écoute, synchronisés depuis un Google Sheet public.

Le site est 100 % statique : HTML, CSS et JavaScript sans framework ni étape de build.

## Fonctionnalités

- Catalogue complet classé par ères, avec pochettes, notes, années, types et liens.
- Recherche instantanée et filtres combinables : type, source, année, disponibilité, producteur, favoris.
- Filtres rapides par producteur et par collaboration depuis les panneaux « Nouveautés & découvertes ».
- Fiche morceau latérale avec notes complètes, badges, lien source et actions.
- Mini-lecteur persistant :
  - BandLab : résolution du flux audio via l’API publique ;
  - SoundCloud : lecteur intégré ;
  - YouTube : aperçu intégré ;
  - lecture à la suite, précédent/suivant, barre de progression, volume.
- Anneau de progression et animation autour des boutons play pendant la lecture.
- Suivi local (favoris, morceaux écoutés, suivi activé) stocké dans le navigateur via `localStorage`.
- Notifications navigateur lors du suivi de l’artiste : permission demandée au clic sur « Suivre », puis alerte au chargement de la page si le catalogue contient de nouveaux morceaux (notification groupée, clic vers le premier morceau).
- Interface bilingue français / anglais avec bouton `EN` / `FR` dans la barre supérieure et langue mémorisée localement.
- Export et import de la bibliothèque locale (JSON validé, confirmation avant remplacement) et partage de liens directs vers un morceau ou une ère (`#track-...`, `#era-...`).
- Interface responsive, thème sombre, accessibilité clavier et respect de `prefers-reduced-motion`.

## Stack technique

- HTML5 / CSS3 / JavaScript vanilla, sans dépendance front ni bundler.
- API Web Notifications du navigateur pour les alertes de nouveaux morceaux.
- Python 3 (bibliothèque standard uniquement) pour la synchronisation du catalogue.
- Sources externes au runtime : Google Fonts (Poppins), API BandLab, oEmbed SoundCloud, YouTube IFrame API.

## Structure du dépôt

```text
.
├── index.html          # Page unique et gabarits SVG
├── styles.css          # Thème et mise en page responsive
├── js/                 # Modules applicatifs
│   ├── i18n.js         # Interface bilingue français / anglais
│   ├── catalog.js      # Préparation du catalogue (ères, morceaux, stats)
│   ├── library.js      # Bibliothèque locale (favoris, écoutes, import/export, suivi et alertes)
│   ├── interface.js    # Rendu HTML, fiche morceau, toasts
│   ├── filters.js      # Filtres, tri, focus par ère
│   ├── navigation.js   # Ancres URL, recherche, menu mobile, topbar
│   ├── player.js       # Lecteur et file de lecture
│   └── app.js          # Point d’entrée et initialisation
├── player-core.js      # Détection et résolution BandLab / SoundCloud / YouTube
├── catalog.js          # Catalogue généré (chargé par la page)
├── catalog.json        # Catalogue généré en JSON lisible
├── sync_sheet.py       # Synchronisation Google Sheet → catalogue + couvertures
├── lancer.sh           # Serveur local + synchronisation automatique
├── assets/             # Couvertures d’ères et logo
├── .gitignore
└── README.md
```

## Lancer en local

Prérequis : Python 3 (pour la synchronisation et le serveur local). Aucun `npm install` n’est nécessaire.

```bash
./lancer.sh
```

Le script :

1. synchronise le catalogue depuis le Google Sheet publié ;
2. démarre un serveur local sur `http://127.0.0.1:8000/index.html` ;
3. ouvre la page dans le navigateur ;
4. vérifie au rechargement si le sheet a changé (au maximum toutes les 5 secondes).

Le serveur s’arrête automatiquement quelques secondes après la fermeture de l’onglet. Les réponses sont envoyées avec `Cache-Control: no-store` pour éviter d’anciens assets en cache.

Pour servir le site sans synchronisation automatique :

```bash
python3 -m http.server 8000
```

Puis ouvrir `http://127.0.0.1:8000/index.html`. Un serveur HTTP est nécessaire pour les aperçus YouTube (le protocole `file://` ne fonctionne pas pour les iframes).

## Mettre à jour le catalogue

La source est le Google Sheet publié :

- Page : https://tinyurl.com/jerembwo-tracker
- CSV : `https://docs.google.com/spreadsheets/d/e/2PACX-1vQAw7m2CvBsN9tnbtutALkov_SDPzDxjLtEhx2IEBe6DbfpruZoFLFIm4CYIvza2wGf5GrKCeYiOOoc/pub?output=csv&gid=199232181&single=true`

Après modification du sheet :

```bash
python3 sync_sheet.py
```

Le script :

- télécharge le CSV et les couvertures publiées ;
- génère `catalog.js` et `catalog.json` ;
- remplace les couvertures dans `assets/` (et conserve les assets locaux si le téléchargement échoue) ;
- met à jour les paramètres de version `?v=<hash>` de `styles.css`, `player-core.js`, `catalog.js` et des modules `js/` dans `index.html` ;
- ne réécrit les fichiers que si leur contenu a changé.

Ensuite, committer et pousser les fichiers modifiés pour mettre GitHub Pages à jour.

## Déploiement sur GitHub Pages

1. Pousser les fichiers ci-dessus sur la branche `main`, `index.html` à la racine.
2. Dans le dépôt GitHub : **Settings → Pages → Build and deployment**.
3. Source : **Deploy from a branch**, branche `main`, dossier `/ (root)`.
4. Attendre la publication : le site est disponible sur `https://<utilisateur>.github.io/<dépôt>/`.

Le site n’a besoin d’aucun serveur applicatif : seule la synchronisation Python reste locale (ou peut être automatisée plus tard par une GitHub Action).

## Données et crédits

- Données et couvertures : Google Sheet public de **jerembwo**.
- Lectures : BandLab, SoundCloud et YouTube via leurs API / iframes publiques.
- Police : Poppins via Google Fonts.
- Code du site : libre de réutilisation (ajouter ici la licence choisie, par exemple MIT).

## Limites connues

- La lecture dépend de services tiers et d’une connexion réseau ; certains morceaux sans lien ou en lost media ne sont pas lisibles.
- La synchronisation du catalogue nécessite Python en local ; le site déployé sur GitHub Pages sert uniquement les fichiers générés.
- Favoris, morceaux écoutés et préférences sont stockés uniquement dans le navigateur de chaque visiteur (`localStorage`).
- Les notifications navigateur ne fonctionnent que lorsque la page est ouverte ou rechargée (pas de service worker ni de serveur push) ; elles nécessitent l’autorisation du navigateur et un contexte sécurisé (`localhost` ou HTTPS).
- Le rendu des lecteurs intégrés peut varier selon les navigateurs et bloqueurs de contenu.
