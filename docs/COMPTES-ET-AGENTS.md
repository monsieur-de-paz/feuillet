# Comptes et agents IA

Dans Feuillet, ouvre **Réglages & sauvegardes → Comptes et accès → Gérer les comptes**. Crée un compte **Utilisateur** ou **Agent IA**, puis copie son secret affiché une seule fois.

Un compte neuf démarre sans page attribuée. Pour chaque page, choisis **Lecture** ou **Modification du brouillon**. Les droits concernent le texte du brouillon, son titre et sa description. Une sous-page doit être autorisée séparément. Les modifications peuvent remplacer un titre ou un paragraphe simple et ajouter du texte. Les galeries, médias, blocs mis en forme, bases de données, publication et corbeille restent accessibles par les outils habituels de l’administrateur.

Les utilisateurs passent par **Connexion** en haut de Feuillet et renseignent leur identifiant. Le mot de passe seul reste le mode de connexion de l’administrateur.

## Configurer un client MCP

Pour un compte **Agent IA**, indique à un client MCP compatible **Streamable HTTP** avec en-tête d’authentification les deux valeurs suivantes.

- URL du serveur, par exemple `https://feuillet.example/agent.php`.
- En-tête `Authorization: Bearer <jeton-du-compte>`.

Sous HTTPS, le client peut lister et rechercher les pages autorisées par titre, lire leurs blocs textuels et modifier les brouillons pour lesquels il dispose du droit d’écriture. Chaque modification exige la version lue du brouillon. En cas de conflit, relis la page avant de réessayer. Les écritures figurent dans les révisions de la page et passent par l’administrateur pour être publiées.

La gestion des comptes permet de retirer un droit immédiatement, de remplacer un secret ou de révoquer un compte. Le remplacement d’un mot de passe déconnecte aussi les sessions existantes. Configure le jeton dans le gestionnaire de secrets du client.
