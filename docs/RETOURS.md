# Retours utilisateurs

Le bouton **Donner un retour** est disponible à la lecture comme dans l’éditeur. Les installations de Feuillet envoient les demandes vers `https://cours.sandrodepaz.fr/feedback-submit.php` lorsque la personne valide le formulaire. Ce serveur présente la boîte **Réglages → Demandes** au propriétaire Feuillet.

Les rapports de bug et les demandes d’évolution joignent les informations affichées sous **Informations techniques jointes**. L’adresse de la page nécessite un choix explicite. Les jetons et les paramètres sensibles de l’adresse sont retirés. Une capture est facultative pour un bug. La personne peut choisir une image ou utiliser le sélecteur d’onglet du navigateur, puis vérifier ou retirer l’aperçu. Le navigateur convertit l’image en JPEG avant envoi.

Dans la boîte de réception, les filtres par type, état et texte peuvent être combinés. La sélection persiste d’un filtre à l’autre tant que la boîte reste ouverte. **Copier la sélection** permet de choisir les champs à inclure et de vérifier l’aperçu Markdown. Les rapports de bug incluent le diagnostic complet par défaut. Les évolutions et corrections d’orthographe utilisent un format plus court. Les captures restent accessibles depuis la fiche de la demande.

Les tickets et les captures sont stockés dans la table `feedback_tickets` du serveur qui reçoit les demandes. Ils sont conservés dans les sauvegardes de base de données de l’hébergement et dans les instantanés SQL de la mise à jour logicielle une fois cette version installée. Les archives Feuillet de contenu n’incluent pas cette boîte privée.
