# Comptes et agents IA

## Connexion du propriétaire

Après installation ou mise à jour, utilise `admin` et ton mot de passe. Si un autre compte porte déjà ce nom, son accès reste inchangé. Laisse alors l’identifiant vide et connecte-toi avec ton mot de passe habituel. Tu peux toujours utiliser cette méthode de secours.

Dans **Réglages → Outils et accès → Ma connexion**, retrouve ton identifiant et modifie-le si besoin. Il comporte de 3 à 48 caractères et commence par une lettre ou un chiffre. Utilise des lettres latines sans accent, des chiffres, des points, des tirets ou des tirets bas. Feuillet ignore la casse. Mets à jour la fiche de ton gestionnaire de mots de passe après un changement.

Pour te connecter sans saisir le mot de passe, choisis **Ajouter une clé d’accès**, donne-lui un nom et confirme ton mot de passe. Valide la création sur ton appareil. Sur ton appareil personnel, coche **Se souvenir de cet appareil** avant de choisir **Utiliser une clé d’accès**. Après une connexion réussie, ce navigateur proposera automatiquement cette clé. Décoche la case pour oublier cette préférence. Sur un poste partagé, laisse la case décochée et déconnecte-toi après utilisation. Créer une clé ou saisir un mot de passe ne suffit pas. Après effacement des données du site ou sur un autre navigateur, utilise à nouveau le bouton. Le navigateur propose la méthode disponible sur ton appareil. Tu peux annuler et saisir ton mot de passe ou réessayer avec **Utiliser une clé d’accès**. Cette fonctionnalité est réservée au propriétaire et nécessite HTTPS (ou localhost en développement), OpenSSL sur le serveur et un navigateur compatible WebAuthn.

Tu peux enregistrer plusieurs clés et les révoquer séparément avec la corbeille. Feuillet ne reçoit aucune donnée biométrique. Chaque clé fonctionne sur l’adresse d’origine de cette installation. En cas de changement de domaine, connecte-toi par mot de passe puis crée une nouvelle clé. La réinitialisation via `tools/reset-password.php` invalide les anciennes clés. La révocation dans Feuillet ne supprime pas la clé du gestionnaire de mots de passe.

## Comptes délégués

Dans Feuillet, ouvre **Réglages → Outils et accès → Comptes et accès → Gérer les comptes → Nouveau compte**. Indique un nom affiché et un identifiant. Le mot de passe ou le jeton ne s’affiche qu’à la création et lors de son remplacement.

- **Agent IA · Accès complet** ouvre l’éditeur Feuillet dans le navigateur. L’agent peut créer, modifier, déplacer, publier et supprimer le contenu dans tous les carnets, y compris les pages privées, et travailler avec la bibliothèque et les bases de données. La gestion des comptes et des mises à jour est réservée au propriétaire.
- **Agent IA · MCP** accède aux brouillons des pages attribuées depuis un client MCP.
- **Utilisateur** accède aux brouillons des pages attribuées depuis le navigateur.

Pour un agent qui utilise le navigateur, crée un compte **Agent IA · Accès complet**, puis utilise son identifiant et son mot de passe via **Connexion**, sur l’instance HTTPS de Feuillet. La révocation ou le remplacement du mot de passe ferme aussi les sessions existantes.

Pour les comptes à droits ciblés, choisis **Lecture** ou **Modification du brouillon** sur chaque page à attribuer, sous-pages comprises. L’édition ciblée couvre le titre, la description et les blocs de texte simples.

## Configurer un client MCP

Pour un compte **Agent IA · MCP**, indique à un client MCP compatible **Streamable HTTP** avec en-tête d’authentification les deux valeurs suivantes.

- URL du serveur, par exemple `https://feuillet.example/agent.php`.
- En-tête `Authorization: Bearer <jeton-du-compte>`.

Sous HTTPS, le client peut lister et rechercher les pages autorisées par titre, lire leurs blocs textuels et modifier les brouillons pour lesquels il dispose du droit d’écriture. Chaque modification exige la version lue du brouillon. En cas de conflit, relis la page avant de réessayer. Les écritures figurent dans les révisions de la page et passent par l’administrateur pour être publiées.

La gestion des comptes permet de retirer un droit immédiatement, de remplacer un secret ou de révoquer un compte. Le remplacement d’un mot de passe déconnecte aussi les sessions existantes. Configure le jeton dans le gestionnaire de secrets du client.
