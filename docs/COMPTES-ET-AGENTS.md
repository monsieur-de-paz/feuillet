# Comptes et agents IA

Dans Feuillet, ouvre **Réglages & sauvegardes → Comptes et accès → Gérer les comptes → Nouveau compte**. Indique un nom affiché et un identifiant. Le mot de passe ou le jeton ne s’affiche qu’à la création et lors de son remplacement.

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
