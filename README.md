<p align="center">
  <img src="docs/assets/feuillet-banner.svg" alt="Feuillet. — Écrire, organiser, transmettre. Un carnet web libre, hébergé chez vous." width="100%">
</p>

<h1 align="center">Vos notes. Votre espace.</h1>

<p align="center">
  <strong>Un carnet web gratuit et open source pour donner une place à vos idées.</strong><br>
  Écrivez, organisez vos documents et partagez ce qui compte,<br>
  depuis votre propre hébergement, sur ordinateur comme sur mobile.
</p>

<p align="center">
  <a href="https://github.com/monsieur-de-paz/feuillet/releases/latest"><img src="https://img.shields.io/github/v/release/monsieur-de-paz/feuillet?label=version&amp;color=38795d&amp;style=flat-square" alt="Dernière version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-38795d?style=flat-square" alt="Licence MIT"></a>
  <img src="https://img.shields.io/badge/PHP-8.3%2B-777bb4?style=flat-square" alt="PHP 8.3 ou plus récent">
</p>

<p align="center">
  <a href="https://github.com/monsieur-de-paz/feuillet/releases/latest"><strong>Télécharger Feuillet →</strong></a>
  &nbsp; · &nbsp;
  <a href="#installation">Installer</a>
  &nbsp; · &nbsp;
  <a href="#fonctionnalités">Fonctionnalités</a>
  &nbsp; · &nbsp;
  <a href="CHANGELOG.md">Nouveautés</a>
</p>

<br>

## Installation

Feuillet s’installe sur un hébergement compatible avec **PHP 8.3+** et **HTTPS**, y compris en mutualisé. Utilisez **MySQL/MariaDB** ou **SQLite** avec le pilote PHP correspondant. L’archive inclut l’interface compilée. Composer et Node.js sont inutiles pour l’installation.

1. Téléchargez **`Feuillet-x.y.z.zip`** dans la section **Assets** de la [dernière version](https://github.com/monsieur-de-paz/feuillet/releases/latest).
2. Décompressez l’archive et transférez tout le dossier **`feuillet/`** par FTP/SFTP, fichiers cachés `.htaccess` compris.
3. Faites pointer votre domaine ou sous-domaine vers **`feuillet/public`** et activez HTTPS. La configuration et le stockage restent hors de la racine web.
4. Si vous choisissez MySQL/MariaDB, préparez une base et ses identifiants. Ouvrez ensuite **`/setup.php`**. Lisez par FTP/SFTP la clé créée dans **`storage/installation-key.txt`**, puis complétez l’installateur.

Pour vous connecter, utilisez **admin** et votre mot de passe, ou laissez l’identifiant vide. Personnalisez votre identifiant et ajoutez une **clé d’accès** dans **Réglages → Outils et accès → Ma connexion**. [Guide de connexion](docs/COMPTES-ET-AGENTS.md)

L’installateur vérifie les extensions PHP et l’écriture dans le dossier d’installation et dans `storage/`. [Guide OVH pas à pas](docs/INSTALLATION-OVH.md)

## Fonctionnalités

- **Édition par blocs.** Le **+** des onglets permet de rechercher une page, de la prévisualiser au survol ou au clavier et de l’ouvrir à côté du travail en cours. Titres dépliables, tableaux, colonnes, encadrés, galeries et intégrations web. Carnets, sous-pages, modèles de pages, historique comparé et présentation plein écran modifiable. Raccourcis personnalisés pour ouvrir une page, créer un élément ou lancer un outil.
- **Bibliothèque et recherche.** Fichiers, SVG, audio, vidéos et liens enregistrés. Modifiez le nom et la description des fichiers directement dans leur bibliothèque. La loupe ou **Ctrl/Cmd + K** recherche aussi dans les pages, les bases et leurs lignes, ainsi que dans les cartes mentales. Aperçus des images, des vidéos compatibles et de la première page des PDF. Le **Dépôt de fichiers**, accessible depuis **Outils**, s’installe séparément pour envoyer et renommer des fichiers. Retrouvez un fichier à partager par nom, dossier ou extension. Les liens de téléchargement et leurs QR codes peuvent expirer, demander un code et limiter le nombre de téléchargements.
- **Bases et formulaires.** Modifiez les tableaux et leurs vues directement dans les pages. Triez, filtrez et regroupez les données. Recueillez des réponses privées avec dépôt de fichiers et reçu, puis suivez-les depuis une projection actualisée. Les champs saisis restent disponibles après un rechargement dans le même onglet. [Bases et formulaires](docs/BASES-ET-FORMULAIRES.md)
- **Cartes mentales et outils de session.** Créez, recherchez et réutilisez vos cartes, avec import Markdown/TeX et export PDF. Le lanceur **Outils** ouvre le catalogue, la roue du destin et l’horloge plein écran dans des onglets du navigateur. Les roues acceptent une liste manuelle ou une colonne de base de données. Dans **Réglages → Outils et accès → Outils visiteurs**, choisissez quels outils ouvrir au public. La prise de notes sauvegarde les brouillons et traite les images dans le navigateur. Elle permet d’afficher jusqu’à trois notes côte à côte et télécharge un fichier Markdown avec **Ctrl/Cmd + S**. La roue visiteur propose des cartes ou une liste de texte. L’atelier public de cartes mentales sauvegarde la dernière carte dans le navigateur. Le fichier téléchargeable permet de la reprendre sur un autre appareil. Les exports PDF et Markdown et le plein écran sont également disponibles.
- **Calendrier.** Planifiez et déplacez les événements, y compris récurrents, dans les vues jour, semaine, mois et agenda du calendrier administrateur (menu latéral), personnalisez leurs types et couleurs, associez pages, fichiers, liens et classes du module pédagogique. Recherchez, triez et groupez les événements, puis générez un lien et un QR code iCal dans les réglages.
- **Sources PDF.** Associez aux PDF les documents originaux ou le code LaTeX / Markdown, avec aperçu colorisé, téléchargement et visibilité individuelle.
- **Écrans de projection.** Choisissez un modèle Bento et une ambiance de couleur. Personnalisez le fond avec un dégradé, une image, du grain ou un motif SVG animé. Réglez le verre, l’opacité et le flou du fond pour l’ensemble du tableau ou pour une carte. Modifiez les cartes sur place et sélectionnez-en plusieurs avec **Maj + clic** pour les déplacer, les dupliquer ou les copier vers un autre écran. La grille s’adapte à la projection plein écran. Rangez les écrans administrateur dans des dossiers personnalisables, inclus dans les sauvegardes. L’atelier visiteur conserve son écran sur l’appareil. L’horloge géante affiche du texte mis en forme et des tableaux autour de l’heure.
- **Progression pédagogique.** Suivez les séances par classe, associez vos cours aux compétences des programmes français et imprimez le bilan. Ajoutez un bloc dépliable de compétences aux pages concernées. [Module et référentiels](docs/REFERENTIELS-PEDAGOGIQUES.md)
- **Partage et accès.** Publiez des pages avec leurs liens personnalisés et configurez l’accueil public. Vérifiez le rendu avec l’aperçu élève sur ordinateur ou téléphone. Les visiteurs peuvent consulter les pages publiées, rechercher dans la page affichée et ses sous-pages et répondre aux formulaires publics sans compte. Gérez les comptes délégués et les droits des agents IA, via le navigateur ou MCP. [Comptes et agents](docs/COMPTES-ET-AGENTS.md)
- **Retours utilisateurs.** Signalez un bug, proposez une évolution ou indiquez une faute d’orthographe depuis le bouton **Donner un retour**. Les bugs peuvent inclure une capture facultative. [Fonctionnement des retours](docs/RETOURS.md)
- **Apparence et mobilité.** Thèmes clair, sombre et OLED, teintes par carnet, polices locales avec aperçus, icônes et couvertures personnalisables. Feuillet s’installe comme application web et peut conserver des pages publiques pour la lecture hors connexion.
- **Import et sauvegarde.** Importez TXT, Markdown, RTF et les exports HTML/ZIP de Notion. Exportez en Markdown ou PDF. Créez et vérifiez des sauvegardes ZIP dans les réglages. [Maintenance et sauvegardes](docs/MAINTENANCE.md)

## Mises à jour

Depuis **Réglages → Mises à jour**, Feuillet installe les versions publiées sur GitHub avec une sauvegarde et une procédure de récupération. Pour une mise à jour manuelle, **conservez `config.php` et tout le dossier `storage/`**. [Procédure et restauration](docs/MISES-A-JOUR.md) · [Historique des versions](CHANGELOG.md)

## Contribuer

Une idée ou un problème ? Ouvrez une [issue](https://github.com/monsieur-de-paz/feuillet/issues) ou proposez une pull request. Le projet utilise **PHP, React, TypeScript et le cœur libre de Tiptap**. Voir l’[architecture](docs/ARCHITECTURE.md) et les [tests](docs/TESTS.md). Pour une faille de sécurité, suivez la [procédure de signalement](.github/SECURITY.md).

Créé par **Monsieur de PAZ, enseignant en France**. Distribué sous [licence MIT](LICENSE). Les dépendances conservent leurs [licences respectives](THIRD-PARTY-NOTICES.md).
