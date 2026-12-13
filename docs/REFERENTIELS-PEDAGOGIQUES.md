# Référentiels du module pédagogique

Le catalogue français est livré dans [`app/pedagogy-catalogue.json`](../app/pedagogy-catalogue.json). Feuillet choisit la version par niveau et année scolaire à partir des dates conservées dans le catalogue. Une version saisie dans la progression conserve son identifiant lorsque le catalogue évolue. La date `verified_on` indique quand les textes et calendriers du catalogue ont été consultés.

## Utiliser le module

Dans **Outils → Progression pédagogique**, crée une progression pour un niveau, une matière et une année scolaire. Associe les pages de cours et les compétences aux séances communes, puis ajoute les classes concernées. L’onglet **Suivi des classes** permet de modifier l’état de chaque séance pour chaque classe. Depuis une classe existante, **Créer une progression depuis cette classe** réutilise ses séances et conserve son historique.

La vue **Frise** rassemble les séances datées de septembre à août. Une duplication conserve la préparation, les pages et les compétences compatibles. Elle remet les séances à « Prévue » et efface les dates lorsque l’année change. La vue **Bilan** s’imprime et s’exporte en PDF depuis le navigateur.

Dans l’éditeur d’une page associée à une séance, ajoute **Compétences travaillées** depuis le menu des blocs. La liste est enregistrée dans la page, avec une commande **Actualiser** si les liens sont ensuite modifiés. Le lecteur voit les libellés de la version publiée. Les progressions, notes et états par classe restent dans le module.

## Collège

Toutes les disciplines figurant dans les tableaux Éduscol des cycles 3 (6e) et 4 (5e, 4e et 3e) sont proposées pour 2026–2027, avec des objectifs de suivi reformulés. Les programmes de cycle peuvent être communs à plusieurs classes. Les langues renvoient à leurs annexes pour les axes culturels et niveaux propres à chaque langue. [Cycle 3](https://eduscol.education.gouv.fr/4356/enseigner-au-cycle-3) · [Cycle 4](https://eduscol.education.gouv.fr/4362/enseigner-au-cycle-4)

- En 6e, l’intitulé **Sciences et technologie** correspond au programme de sciences du cycle 3. La technologie dispose d’un horaire disciplinaire propre en 5e, 4e et 3e. [Organisation des enseignements](https://eduscol.education.gouv.fr/5208/l-organisation-des-enseignements-au-college)
- En 6e, le programme de sciences de 2023 s’applique jusqu’à la fin de 2026–2027. Le nouveau programme de sciences et les nouveaux programmes d’EPS et d’histoire-géographie s’appliquent en 6e à la rentrée 2027. [Sciences et technologie](https://www.education.gouv.fr/bo/2026/Hebdo24/MENE2611650A) · [EPS et histoire-géographie](https://www.education.gouv.fr/bo/2026/Hebdo22/MENE2608631A)
- En technologie de cycle 4, le programme de 2024 entre en vigueur en 5e à la rentrée 2024, en 4e à la rentrée 2025 et en 3e à la rentrée 2026. Ses neuf compétences de fin de cycle regroupent dans Feuillet les repères correspondant à la colonne de chaque classe. [Arrêté et annexe du programme](https://www.education.gouv.fr/bo/2024/Hebdo9/MENE2402802A)
- En français et mathématiques du cycle 4, le programme de 2026 s’applique à la 5e dès 2026, puis à la 4e en 2027 et à la 3e en 2028. Pour les langues, consulter les calendriers distincts du BO. [Français et mathématiques](https://www.education.gouv.fr/bo/2026/Hebdo10/MENE2602912A) · [Langues étrangères](https://www.education.gouv.fr/bo/2025/Hebdo22/MENE2504621A) · [Langues régionales](https://www.education.gouv.fr/bo/2026/Hebdo21/MENE2602909A)

## Lycée et supérieur

Le catalogue propose les références par matière pour le lycée général, les séries STI2D et STMG, et les programmes nationaux des 24 spécialités de BUT. SNT, NSI, plusieurs spécialités techniques et le BUT MMI proposent des compétences préremplies. Pour le BUT MMI, les codes facilitent le rapprochement des objectifs reformulés avec les apprentissages critiques du texte national. [Lycée général](https://eduscol.education.gouv.fr/4368/enseigner-au-lycee-generaltechnologique) · [STI2D](https://eduscol.education.gouv.fr/5856/programmes-et-ressources-en-serie-sti2d) · [STMG](https://eduscol.education.gouv.fr/5862/programmes-et-ressources-en-serie-stmg) · [BUT](https://www.enseignementsup-recherche.gouv.fr/fr/lp-86602)

Les spécialités, options et versions du BTS sont issues de la liste ministérielle. Les années proposées à partir des sessions d’examen correspondent au cursus standard de deux ans. En cas de redoublement, d’aménagement ou de transition, consulter l’arrêté de spécialité. [BTS et textes de référence](https://eduscol.education.gouv.fr/5583/le-brevet-de-technicien-superieur)

Un référentiel indiqué comme source officielle à compléter permet d’ajouter les compétences utiles à la classe depuis le document ministériel. Les objectifs préremplis servent au suivi pédagogique. Le texte complet et ses conditions d’application restent accessibles depuis la progression.

## Mettre à jour le catalogue

Vérifier le BO et son article d’application par niveau avant d’inscrire un changement. Les bornes `effective_from` et `effective_to` sont inclusives et correspondent à l’année de rentrée, par exemple `2026` pour 2026–2027. Ajouter un nouvel identifiant à chaque édition et conserver les précédents pour ouvrir les suivis archivés. Conserver les identifiants de compétences tant que l’objectif pédagogique reste équivalent. Éviter les années qui se chevauchent pour un même cursus, niveau et intitulé. Utiliser uniquement des URL de référence institutionnelles en HTTPS et actualiser la date `verified_on`.
