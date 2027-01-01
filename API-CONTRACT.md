# Feuillet — contrat de l'interface et du serveur

Application PHP autonome. Le logiciel s’appelle Feuillet. Frontend React/Tiptap compilé dans `public/assets`, API `public/api.php?action=...`. Aucun serveur Node en production. URL publique `index.php?page=<slug-ou-id>`. L'administrateur voit le brouillon, les visiteurs la dernière version publiée. Interface française.

Toutes les réponses API sont JSON : succès `{...}` ; erreur `{error: "message", code: "..."}` et statut HTTP approprié. `fetch` same-origin avec credentials. `GET action=session` renvoie `{authenticated, csrf, name, installed:true}`. Toute mutation (sauf login qui utilise aussi le csrf initial) requiert `X-CSRF-Token`. `POST login {login?,password}`, `POST logout {}`. Aucun mot de passe de démonstration embarqué.

Le propriétaire peut omettre son identifiant ou saisir celui de `GET identity_settings` (réservé au propriétaire, renvoie `{login,keys}`). Les opérations suivantes sont des POST JSON avec CSRF. `identity_rename {login,password}` et `identity_remove {id,password}` renvoient les réglages mis à jour. Pour enregistrer une clé, `identity_register_options {password}` puis `identity_register {label,id,clientDataJSON,attestationObject}`. Pour se connecter, `identity_sign_options {}` puis `identity_sign {id,clientDataJSON,authenticatorData,signature,userHandle}` renvoie la session propriétaire. Données binaires en base64url. Le défi est lié à la session, à l’opération et à l’origine et expire après deux minutes. La vérification utilisateur est obligatoire.

`GET action=pages` : `{pages:[{id,slug,parent_id,title,icon,cover_id,visibility,kind,description,tags,source_url,source_name,sort_order,version,has_unpublished_changes,published_at}],trash:[...]}`. Pour visiteurs seules les métadonnées PUBLIÉES sont renvoyées et trash absent. `GET action=page&id=<id-ou-slug>` : `{page:{...métadonnées,content:<Tiptap JSON>}}`. `GET action=files` admin : `{files:[{id,name,mime,size,url}]}`. `GET action=health` admin : `{php,driver,upload_limit,storage_writable}`.

`POST action=save` body `{id? (absent pour créer),title,parent_id,icon,cover_id,kind,description,tags,source_url,source_name,content,version}`. Renvoie `{page:...}`. `version` requis pour existant : conflit HTTP 409, aucun écrasement. Toutes nouvelles pages sont privées. Autosave ne publie jamais. `kind`: `page`, `article`, `class`. `tags`: tableau de chaînes. `icon`: emoji. `cover_id`: ID fichier ou null. `content`: document Tiptap.

`POST action=publish {id,version}` sauvegarde un snapshot de la page et rend publique ; renvoie `{page:...}`. `POST action=visibility {id,visibility:"private",version}` dépublie. `POST action=duplicate {id}` renvoie `{page:...}` (copie privée). `POST action=trash {id}` ; `POST action=restore {id}`. Trash enlève aussi les descendants de l'accès public, restore conserve privé. `POST action=move {id,parent_id,sort_order,version}`. `GET action=history&id=...` -> `{history:[{id,created_at,title,version}]}` ; `POST action=restore_revision {id,revision_id,version}` restaure un brouillon, renvoie page.

Upload : `POST action=upload`, FormData champ `file`, CSRF header. Renvoie `{file:{id,name,mime,size,url:"media.php?id=..."}}`. Types usuels autorisés, exécutables/HTML/SVG actifs refusés. Téléchargement `media.php?id=...&download=1`. Le fichier est accessible à un visiteur seulement s'il est référencé dans un snapshot public actif (cover ou fileId). Pas de chemin de stockage direct. Ne supprimer aucun fichier au changement de page.

Custom nodes :
- `callout`, attrs `{tone:"blue"|"green"|"amber"|"red"|"gray",icon}`, block+.
- `columns`, enfants `column` block+ ; une colonne mobile.
- `details`, attrs `{summary:"Voir le corrigé"}`, block+.
- `pageLink`, atom attrs `{pageId,label,icon}`.
- `buttonLink`, atom attrs `{href,label}`.
- `bookmark`, atom attrs `{href,title,description,source}`.
- `fileBlock`, atom attrs `{fileId,name,mime,size,mode:"pdf"|"audio"|"video"|"download"}`.
- `image` standard attrs `{src,alt,title,fileId}`.
- `gallery`, atom attrs `{parentId,kind,title}` ; cible soit parentId soit kind ou les deux. Montre seulement les pages accessibles.
- `quiz`, atom attrs `{quizId,title,questions:[{id,type:"single"|"multiple"|"boolean"|"short",prompt,options:[...],correct:[indices],answers:[strings],explanation}]}`. Administration modifie ce formulaire ; visiteur reçoit les questions SANS correct/answers/explanation. `POST action=quiz {page_id,quiz_id,answers:{questionId:[indices]|string}}` sans login, CSRF initial requis ; réponse `{score,total,results:[{id,correct,explanation,expected}]}`. Réponses non conservées.

Blocs standard à prendre en charge : paragraph, text marks bold italic underline strike code highlight link, heading, bulletList orderedList listItem taskList taskItem, blockquote, horizontalRule, codeBlock, table tableRow tableCell tableHeader. Les éventuelles extensions additionnelles doivent être signalées au root pour le rendu PHP.

Lecture : le frontend utilise le JSON nettoyé en lecture seule ou `GET action=render&id=...` -> `{html}` rendu PHP sécurisé. L'URL publique permet une lecture HTML serveur sans JavaScript via `index.php?page=...&read=1`. L'éditeur n'est jamais une condition pour lire un document. Bouton admin 'Aperçu public' ouvre une URL sans session? utiliser read=1 (admin devra être informé brouillon/public). Téléchargement sauvegarde admin `api.php?action=export` (GET) archive ZIP portable avec pages JSON + HTML + pièces jointes ; `POST action=import` champ file ZIP pour restauration après contrôle.

## Version 0.2.0

Migrations idempotentes SQLite/MySQL au premier accès, sans supprimer les pages/fichiers existants. Tables `spaces`, `app_settings` ; colonnes `pages.space_id`, `pages.icon_id`, `pages.appearance`, `files.attribution`. La configuration et le stockage existants sont conservés.

### Carnets, icônes et styles

`GET action=pages` inclut maintenant `{spaces:[{id,name,icon,sort_order}]}`. Les visiteurs ne reçoivent que les carnets contenant une page publiée de leur branche, désignée par `root` ; sans racine, la liste publique est vide. `GET action=spaces` renvoie la même liste selon l'authentification.

`POST action=save_space {id?,name,icon,sort_order?}` crée/modifie ; réponse `{spaces,id}`. `POST action=delete_space {id,target_id?}` supprime le carnet en réaffectant pages, catégories et snapshots dans une destination réelle. En l’absence de `target_id`, le premier autre carnet est choisi ; si c’est le dernier, une destination Mes pages est créée. Les pages restent conservées. Alias `POST action=spaces` avec les mêmes champs et éventuellement `delete:true`.

Une page ajoute `space_id:string|null`, `icon_id:string|null`, `appearance:<Partial Appearance>`, `cover_attribution`, `icon_attribution`. `save` accepte ces champs. `icon_id` et `cover_id` doivent référencer un fichier image. Omettre ces champs lors d'une sauvegarde les conserve ; envoyer explicitement `null` les retire. La sous-page hérite toujours du carnet de son parent ; une page racine sans `space_id` est placée dans un carnet réel. `move` accepte `space_id` et déplace également les descendants ; réponse `{page,pages}` pour rafraîchir les versions.

`Appearance={font:'sans'|'serif'|'mono',background:'#RRGGBB',text:'#RRGGBB',accent:'#RRGGBB',width:'normal'|'wide',focus:boolean}`. Couleurs hexadécimales strictes, valeurs de police/largeur fermées. `GET action=settings` public renvoie `{appearance:<Appearance>}` ; `POST action=settings {appearance}` administrateur modifie les styles globaux. Les champs d'apparence de la page remplacent les styles globaux ; sa version publiée utilise son propre snapshot.

`index.php?page=<id>&read=1&print=1` affiche une page adaptée à l'impression : brouillon pour l'administrateur authentifié, snapshot publié pour un visiteur. Cette route fournit le rendu HTML pour l'impression PDF du navigateur. La création d'un véritable PDF téléchargeable peut aussi être effectuée par le module frontend ; aucun moteur PDF système n'est requis sur OVH.

### Fichiers et attributions

`POST action=rename_file {id,name?,description?}` met à jour la fiche d’un fichier. L’extension d’origine est ajoutée si elle est omise et doit être conservée. La description est du texte de 2 000 caractères maximum. Le renommage met à jour les libellés de fichier et les textes d’image qui reprenaient son nom dans les brouillons, les versions publiées et les révisions. Une modification de description seule laisse les versions des pages intactes. Réponse `{file,pages}`.

`GET action=file_info&id=<id>` renvoie `{file:{id,name,mime,size,url,attribution}}`. Les visiteurs ne peuvent obtenir cette information que si le fichier est référencé dans une page publiée active, sinon 404. Aucune URL de stockage physique n'est transmise.

`attribution={source_url,author,license,license_url}|null`. Les pages incluent `cover_attribution` et `icon_attribution` afin d'afficher les crédits avec les couvertures et icônes. Les images de blocs, couvertures et cartes du lecteur PHP affichent les crédits. L'interface et les exports PDF doivent aussi reprendre ces crédits.

### Images Wikimedia Commons (contrat initial ; étendu en 0.14)

`GET action=image_search&q=<texte>` administrateur renvoie `{images:[{title:'File:…',url,thumb,source_url,source,author,license,license_url}],results:<même tableau>}`. Recherche gratuite sur Wikimedia Commons, sans clé API. PHP cURL est requis pour cette fonction ; l'envoi de fichiers locaux reste disponible sans cURL.

`POST action=image_import {title:'File:…'}` administrateur revalide le fichier auprès de l'API Commons et renvoie `{file}` avec son attribution. Ne pas transmettre une URL arbitraire : le titre du résultat est l'identifiant accepté. Pour Commons, le serveur contacte `commons.wikimedia.org`, `upload.wikimedia.org` et `thumb.wikimedia.org` en HTTPS, sans redirection, avec limites de temps et taille ; le fichier reçu passe par les contrôles de MIME et d'image de l'envoi standard. Maximum 10 Mo, également limité par le plafond d'envoi configuré. Une indisponibilité distante renvoie 502 et permet de revenir à l'envoi local.

### Blocs supplémentaires

`image` accepte `width` entier 10–100 (pourcentage), `align:'left'|'center'|'right'`. Marque `textStyle` avec `attrs.color:'#RRGGBB'` ; marque `highlight` avec `attrs.color` pour le fond. Une valeur CSS libre n'est jamais utilisée.

`gallery` accepte `{manual:true,pageIds:[IDs sélectionnés],layout:'grid'|'list',columns:1..6,rows:0..12,aspect:'16/9'|'4/3'|'1/1'|'3/4'|'auto',title}`. `rows:0` ne limite pas le nombre affiché. Une galerie manuelle vide reste vide. Les sélections suivent l'ordre `pageIds`. Le JSON public retire les IDs de pages privées, supprimées ou inaccessibles. Les anciennes galeries sans `manual:true` conservent leurs filtres `parentId`/`kind`.

### Markdown et sauvegardes

`GET action=export_markdown&id=<id>` administrateur télécharge un `.md` UTF-8. `POST action=import_markdown` FormData `{file:<.md>,space_id?,parent_id?}` crée une page privée, réponse `{page}`. Maximum 2 Mo. Import de titres, paragraphes, liens, gras/italique/code, listes simples/imbriquées/numérotées/cases, citations, tableaux simples, code clôturé et images HTTP(S), sans télécharger les URL externes.

L'export traduit les encadrés/détails/colonnes en Markdown lisible, les galeries en liens et les quiz en questions. Un commentaire `feuillet-document` encode le document structuré complet afin de préserver les blocs, styles et quiz lors d'un aller-retour dans Feuillet. Ce commentaire contient le contenu du brouillon, y compris les solutions de quiz : garder les exports privés. Les pièces jointes ne sont pas incluses dans un `.md` isolé ; un import sur un autre serveur peut nécessiter l'envoi des médias. Le ZIP constitue la sauvegarde portable complète des contenus et fichiers.

Les ZIP exportés utilisent maintenant `manifest.version:2`, avec `spaces`, `settings.appearance`, les nouveaux champs de pages et les attributions. L'import accepte les versions 1 et 2, crée des copies privées et remappe espaces, icônes, médias, liens internes et `gallery.pageIds`. L'apparence d'origine est conservée par des overrides sur les pages importées. Les réglages globaux du carnet actuel ne sont remplacés que si le champ FormData `apply_settings` est activé. Les fichiers sont lus avec une borne de décompression par entrée et un budget global ; aucune extraction libre de chemins ZIP.


## Version 0.3.0

Migrations idempotentes vers le schéma 3 : catégories par espace, position x/y de couverture et tables des bases/formulaires. Les données existantes sont conservées.

- `GET categories` ; `POST save_category`, `delete_category`, `restore_category` : catégories ordonnées, propres à un espace ; retrait réversible.
- `GET settings` renvoie aussi `notebook` (`title`, `subtitle`, `max_upload`) et `server_upload_limit`. `POST settings` accepte séparément `appearance` et `notebook`.
- `Appearance` accepte les polices `quicksand`, `fraunces` et le champ `mode: light | dark | oled`.
- Les pages incluent `category_id` et `cover_position: {x,y}` ; ces valeurs sont conservées dans les snapshots publiés.
- `POST publish` publie les descendants structurels actifs et renvoie `published_count`. `POST visibility` en mode privé retire toute cette arborescence de la consultation publique.
- `db_list`, `db_get`, `db_save`, `db_delete`, `property_save`, `property_delete`, `row_save`, `row_delete`, `formula_preview`, `db_export` : administration authentifiée avec versions et CSRF pour les écritures.
- `public_db_get` : visibilité publique explicite et référence active dans une page publiée ; exclut les réponses aux formulaires et les lignes privées.
- `form_get`, `form_submit`, `form_upload` : questions partagées, validation des types, CSRF et contrôle d’appartenance des fichiers envoyés. Les réponses restent privées.
- Nœuds documentaires `databaseView {dbId}` et `formView {formId}`.
- Sauvegarde ZIP format 3 : pages, fichiers, espaces, catégories, réglages et `database_data`. Import des formats 1/2/3, remappage des IDs, copies privées et formulaires fermés avec de nouveaux tokens.
- Le lecteur PHP expose un fil d’Ariane composé exclusivement des snapshots publiés des ancêtres actifs. L’index `?read=1` ne reprend jamais les brouillons de la session administrateur.

Pour les champs, limites et exemples de formules : [BASES-ET-FORMULAIRES.md](docs/BASES-ET-FORMULAIRES.md).

## Complément 0.4 : accueil et vues liées

- Depuis 0.5.1, `GET settings` ne renvoie plus `homepage`. `POST homepage` reste un alias historique renvoyant HTTP 410 après les vérifications d’authentification et CSRF.
- `index.php?read=1` sans page ne choisit aucun accueil et n’affiche aucun annuaire. Le lecteur utilise `index.php?page=…&read=1&root=…`, avec une racine facultative à l’entrée ; à défaut, la page demandée est sa propre racine.
- `databaseView.attrs.viewConfig` conserve `{layout,filters,sort,hiddenPropertyIds}` par bloc. `layout`: `table`, `gallery`, `chart`. Filtres ET, dix maximum ; opérateurs `contains`, `equals`, `notEquals`, `isEmpty`, `isNotEmpty`, `gt`, `gte`, `lt`, `lte`. Le tri utilise `{propertyId,direction:'asc'|'desc'}` ou `null`. Les identifiants de propriétés appartiennent à la base du bloc.
- `POST row_patch {id,version,property_id,value}` modifie un seul champ de la fiche, sans effacer les autres ni sa provenance. Réponse `{row}` ; HTTP 409 en cas de conflit. Champs calculés non modifiables. Authentification et CSRF obligatoires.
- Les vues sont de la présentation, pas une politique d’accès. L’API publique renvoie les fiches publiques autorisées ; un filtre ne les rend pas privées.

### Publication automatique et lecture (0.4)

- `notebook.auto_publish`: booléen, actif par défaut. Seules les pages déjà publiques sont synchronisées après `save`, dans la transaction de l’écriture. Une nouvelle page reste privée.
- `notebook.icon`: émoji, `f.` ou `lucide:slug[:#RRGGBB]` validé dans le manifeste ; `notebook.icon_id`: image existante ou `null`. Une image choisie pour la marque du carnet est publique.
- `GET page&id=...&published=1` force le snapshot publié, même pour un administrateur.
- `GET reader-state.php?page=...&token=...` force également la visibilité publique. Le champ `page` vide laisse le lecteur sans contenu de page. Le paramètre `root` conserve la branche du partage ; à défaut la page demandée est sa propre racine. Une réponse inchangée contient uniquement `{token}` ; une modification ajoute `html`, `breadcrumbs`, `title`, `appearance`, `mode` et `unavailable`. Ce jeton est une empreinte de contenu, pas un secret d’authentification.
- Un lien transformé utilise les types existants `buttonLink`, `bookmark` ou un paragraphe avec marque `link`. `fileBlock.mode` choisit téléchargement ou lecteur compatible, sans changer `fileId`.

## Ajouts 0.4.1

`GET file_usage&id=UUID` exige l’administrateur et renvoie `{file_id,public,usages,truncated}`. Chaque usage contient `kind`, titre, visibilité, emplacements et éventuellement ID, drapeaux `draft`, `published`, `deleted`, `from_form`. Les kinds sont `page`, `database`, `revision`, `notebook`, `pending`. Les références indirectes sont explicites ; 200 usages maximum. Une requête anonyme reçoit 401 avant de pouvoir connaître l’existence du fichier.

Les réglages `notebook.sidebar_shortcut` (`Mod+Shift+L` par défaut, `Mod+Shift+[A-Z0-9]` ou chaîne vide) et `notebook.auto_publish_children` (booléen, false par défaut) sont validés côté serveur. L’activation de l’héritage publie les descendants privés des parents publics actifs dans la transaction des réglages. Créations, sauvegardes et déplacements sous ces parents suivent l’héritage. Une privatisation individuelle sous parent public reçoit 400 lorsque l’héritage est actif ; la privatisation du parent reste possible.

Pour `select` et `multiselect`, `config.option_colors` associe les libellés connus à une couleur `#RRGGBB`. Les clés hors catalogue sont retirées ; une couleur malformée est refusée. Le champ est exporté, validé à l’import et transmis à la vue publique comme métadonnée de présentation. Les marques `textStyle` vides ou égales à l’ancien défaut `#37352F` ne sont plus conservées ; les autres mises en forme demeurent intactes.

La propriété `appearance.accent` reste la couleur source, y compris lorsque `mode` est `dark` ou `oled`. Les variantes sont calculées au rendu, sans réécrire les réglages ni modifier le format des exports. Le premier rendu PHP et le thème personnel du lecteur produisent les mêmes variables CSS.

## Partage par branche et carnets — 0.5.1

Pour un lecteur anonyme, `pages`, `spaces`, `categories` et `search` utilisent `root=<UUID ou slug publié>`. Sans `root` ou `page`, leurs listes sont vides. `page` et `render` prennent la page demandée comme racine si aucune autre n’est fournie. Une racine privée/inexistante reçoit 404 ; une page extérieure à la branche reçoit également 404 dans ce contexte. L’API d’administration garde l’ensemble des pages et brouillons.

`reader-state.php?page=…&root=…&token=…` et l’index en lecture forcent la visibilité publique même avec une session admin. Les liens de sous-pages et galeries ajoutent la racine aux URLs. Les références `/page` et galeries manuelles sont nettoyées de leurs IDs hors branche dans le JSON public. Le fil d’Ariane commence sur la racine, sans lien vers un accueil ni parent extérieur. Un lien public direct vers une autre page peut toutefois établir une autre racine : ce paramètre n’est pas une autorisation secrète ou un accès par groupe. Les bases explicitement publiques et les médias continuent à suivre leur propre politique de visibilité.

`GET action=reader_search&page=…&root=…&q=…` recherche dans la page affichée et ses descendantes publiées, à l’intérieur de la branche autorisée même avec une session administrateur. Les résultats incluent les fichiers référencés par ces pages et les fichiers affichés dans les tableaux publics intégrés. Les réponses aux formulaires restent privées. Sans texte de recherche, l’API propose les pages du partage. La réponse `{results}` contient au plus 30 entrées.

La table `spaces` et `space_id` conservent leur nom pour la compatibilité, l’interface affiche Carnets. La migration `notebooks_migrated` conserve les pages, catégories et versions en remplaçant les scopes NULL par un carnet réel. Les exports ne contiennent plus `settings.homepage_id` ; le champ d’une ancienne sauvegarde est ignoré et ses pages sont importées comme pages ordinaires privées.

## Installation et mises à jour — 0.8

`setup.php` accepte un formulaire POST classique ou JSON, avec `csrf`, `installation_key`, `name`, `password`, `password_confirm`, `driver`, puis les identifiants MySQL si nécessaire. Le succès JSON retourne `{ok,authenticated,csrf}`. Une configuration existante ferme le setup. Les erreurs de clé et de CSRF précèdent toute création SQL ; une base déjà utilisée par Feuillet est refusée, hors reprise privée de la même tentative.

Tous les endpoints `update_*` exigent l’admin. Les mutations exigent POST et CSRF ; les téléchargements publics ne demandent aucun secret GitHub.

- `GET update_status` : version installée, release mise en cache, disponibilité, notification, vérifications du serveur, dernier résultat et `check_error` pour une vérification indisponible (sans transformer la réponse en erreur d’API) ; pas de requête GitHub.
- `POST update_check {force?}` : dernière release stable du dépôt de référence, contrôle quotidien automatique ou manuel avec délai minimal de 60 secondes.
- `POST update_preferences {choice}` : `later` (7 jours), `next` (attendre plus récent), `ignore` (numéro actuel), `mute`, `enable` (réinitialise les exclusions). Aucune configuration GitHub supplémentaire.
- `POST update_start {version}` : vérifie à nouveau la release attendue, prépare un identifiant privé et un job en phase `download`.
- `POST update_step {id}` : une étape bornée, `download` → `extract` → `apply` → `validating`, avec `{job:{id,version,phase,message}}`. Une opération simultanée reçoit 409 `update_busy` ; l’interface réessaie brièvement.
- `POST update-health.php {id}` : session admin et en-tête CSRF ; charge le nouveau bootstrap dans une nouvelle requête, migre/vérifie SQL et active la version. Un échec restaure et retourne 503 avec `restored:true` si la restauration est achevée.
- `POST recover.php {id}` : session admin et en-tête CSRF ; point d’entrée autonome pour restauration/annulation de préparation. Aucun code applicatif nouveau n’est nécessaire pour restaurer une activation interrompue.
- `GET update_backup&id=...` : archive privée du code, de la configuration et de la base avant une opération terminée. Les médias restent dans le stockage d’origine.

Le protocole de distribution 1 est décrit dans [MISES-A-JOUR.md](docs/MISES-A-JOUR.md). Les requêtes ordinaires sous maintenance reçoivent HTTP 503 et Retry-After, sans contenu privé. Une interruption déclenche une reprise de restauration au prochain accès ; aucune tâche serveur permanente n’est nécessaire.

## Valeurs proposées — 0.8.1

Les nouveaux carnets reçoivent les catégories Notes (`legacy_kind=class`) et Articles (`legacy_kind=article`). Ces valeurs historiques restent acceptées sans migration destructive. Les noms de catégories existantes sont préservés. `settings.notebook.subtitle` utilise « Mes notes, simplement » par défaut et normalise uniquement l’ancien sous-titre standard ; un texte personnalisé est renvoyé tel quel.

## Accueil de carnet — 0.9.0

index.php?dashboard=1&space=ID désigne une vue administrative de carnet. L’interface valide ID dans les carnets chargés et retombe sur l’accueil général si le carnet manque. Le paramètre space sert à la navigation, sans modifier les autorisations de l’API. L’administrateur charge les métadonnées de pages existantes puis les filtre pour cet affichage ; un visiteur reste soumis aux branches publiques root/page et ne reçoit pas un annuaire de carnet depuis cette adresse.

## Version 0.10.0 — apparence des carnets

`POST save_space` accepte maintenant les modifications partielles d’un carnet existant : `{id,name?,icon?,sort_order?,icon_id?,cover_id?,cover_position?:{x?,y?}}`. Un nouveau carnet requiert toujours un nom non vide. L’omission conserve la valeur ; null ou chaîne vide retire une référence d’image. icon_id/cover_id doivent désigner une image existante ; les coordonnées numériques finies sont bornées à 0–100. Les champs invalides annulent toute la transaction, y compris un changement de nom simultané. Le remplacement d’une image par un emoji envoie aussi icon_id:null.

Les listes de carnets **administratives** ajoutent icon_id, cover_id, cover_position, icon_attribution et cover_attribution. Les listes publiques conservent leur forme antérieure, limitée à la branche consultée, et ne fournissent pas ces références privées. L’icône et la couverture d’un carnet ne rendent jamais un fichier public ; les droits indépendants liés à une page publiée restent applicables.

`file_usage` peut renvoyer une utilisation `{kind:'space',id,title,visibility:'private',places:['Icône','Couverture']}`. La suppression du carnet retire ses métadonnées visuelles, sans supprimer les médias. Le ZIP format 3 inclut les décorations dans spaces ; l’import accepte aussi les anciennes sauvegardes et remappe les références d’images vers les fichiers importés. Aucun changement de schéma SQL.

## Version 0.11 — mises à jour publiques

update_status ne renvoie plus token_configured. update_preferences accepte uniquement les choix de notification existants ; le champ token retiré est refusé (400), les anciennes valeurs enregistrées sont nettoyées. Les releases mises en cache utilisent version/tag/name/notes/url/size/sha256, sans identifiants d’assets API. Les opérations préparées peuvent continuer à télécharger leur version par son adresse publique.

Feuillet-release.json : `{format:'feuillet-release',protocol:1,repository:'monsieur-de-paz/feuillet',version:'X.Y.Z',tag:'vX.Y.Z',name,notes,size:<entier>,sha256:<64 caractères hexadécimaux>}`. La première URL est releases/latest/download/Feuillet-release.json ; revalidation sur releases/download/vX.Y.Z/Feuillet-release.json. ZIP et checksum sont déduits du numéro de version. Le reste du protocole update_start/update_step/update-health/recover et les droits admin/CSRF restent identiques.

## Mises à jour — compléments 0.13.1

update_status.job ajoute failed_phase (nullable) pour la dernière étape interrompue. Les erreurs de fichiers vérifiés renvoient update_integrity avec chemin relatif ; aucune donnée de configuration n’est exposée. recover.php conserve already_installed et ajoute restored/unchanged pour différencier une restauration effective d’un échec avant remplacement. Authentification, CSRF et verrous restent exigés ; aucun endpoint de diagnostic anonyme ou de contournement du manifeste.

## Images, transferts et aperçus — 0.14

- `GET image_search&q=…` : `{images,results,warnings}`. Les deux listes sont identiques pour conserver le contrat antérieur. Les éléments exposent `provider` (`commons`, `openverse`, `nasa`), `id` pour Openverse/NASA, `title`, `url`, `thumb`, `source_url`, `source_name`, `author`, `license`, `license_url`. Les résultats sont entrelacés et dédupliqués par leur source. Recherche réservée à l’administrateur ; cache serveur dix minutes.
- `POST image_import` : `{provider,title}` pour Commons, `{provider,id}` pour Openverse/NASA. L’URL fournie par un client n’est jamais utilisée : les métadonnées sont relues auprès du fournisseur. Retour `{file}` ; `file.attribution.source_name` complète les champs existants.
- `POST blocks_transfer` : `{source_id,source_version,target_id,target_version,paths}`. `paths` est une liste de chemins d’indices JSON depuis `doc.content`. Les descendants d’un conteneur sélectionné sont dédupliqués. Retour `{source,target,count,undo}` ; les versions des deux pages augmentent.
- `POST blocks_restore` : le reçu `undo` renvoyé ci-dessus contient les deux contenus d’origine et les versions attendues. Un changement ultérieur d’une page provoque HTTP 409. Les métadonnées des pages ne sont pas écrasées. Les deux actions exigent connexion, POST et CSRF.
- `GET public/file-preview.php?id=…&theme=light|dark|oled` : vue HTML protégée par les mêmes droits que `media.php`. Un PDF redirige vers PDF.js. Les formats non lisibles affichent une solution de téléchargement. `file-preview.js` ouvre cette vue dans un dialogue natif, à partir des boutons `data-file-preview` des rendus React et PHP.
- `feuillet.theme` vaut `system` par défaut, ou `light`, `dark`, `oled`, `inherit` en stockage local. `inherit` signifie le thème d’auteur ; absence de valeur signifie le système. Les changements OS sont suivis seulement en mode `system`.

## Édition et lecteur — 0.15

- `cover_position` conserve `x,y` et accepte `zoom?:number` borné à 1–3. L’absence de `zoom` conserve le contrat historique et signifie 1. Le même validateur s’applique aux pages et carnets. Rendu public et export PDF reprennent le zoom.
- `GET public/pdf-engine.php?v=<version>` fournit uniquement `pdf.min.mjs`, `worker=1` uniquement `pdf.worker.min.mjs`, avec `Content-Type: text/javascript`. Aucun paramètre de chemin arbitraire. Ces ressources logicielles sont publiques ; les documents restent servis par `media.php` après vérification d’accès.
- Le presse-papiers utilise `application/x-feuillet-blocks+json` et un attribut HTML de secours `data-feuillet-blocks`. Format : `format=feuillet-blocks`, `version=1`, `scope=URL base de l’installation`, `blocks=nœuds JSON`. Limites : 2 millions de caractères, 500 blocs racines, 12000 nœuds et profondeur 32. Schéma ProseMirror, URL et origine de l’installation sont contrôlés avant insertion. Un format étranger utilise le texte de secours. Le serveur valide ensuite le document lors de la sauvegarde.

## Copie indépendante 0.15.2

POST blocks_copy (administrateur + CSRF) reçoit id, version entière, content (document résultant), paths (chemins des ressources insérées), source_id. Retourne page, files et copied (comptes). Refuse GET, visiteurs, chemins invalides et conflits de version. Toutes les copies SQL et l’écriture destination sont atomiques ; les fichiers physiques créés sont supprimés après échec.

## Onglets et vidéos 0.16

fileBlock accepte posterId (vide ou identifiant d’image existante), validé lors de save. Les miniatures utilisent les routes upload/media habituelles, les mêmes droits de lecture et les mêmes remappages à l’import ou au collage. Aucun endpoint de traitement vidéo ni identifiant de page supplémentaire n’est exposé.

## Liens 0.17

Attributs de buttonLink/bookmark : icon (texte ou identifiant du catalogue), iconId (image locale), posterId (image locale de la carte), previewUrl (image HTTPS externe). Les images locales doivent exister et être de type image. Les droits média suivent les références du document publié ; copie et sauvegarde remappent les identifiants.

## Aperçus de liens (0.18)

`POST action=link_preview {url,refresh?:boolean}` : administrateur + CSRF. Renvoie `{metadata:{title,description,iconId?,posterId?},files:[FileRecord],warnings:[string]}`. HTTPS seulement, 60 requêtes par dix minutes ; cache privé d’une heure pour l’adresse exacte, ignoré avec `refresh:true`. Des images manquantes produisent un avertissement ; l’échec de lecture HTML produit une erreur. Les images téléchargées sont locales et restent privées jusqu’à leur utilisation dans une publication. Le client stocke `metadataHref` dans les attributs du bookmark pour mémoriser l’adresse déjà tentée et éviter les récupérations à chaque ouverture. Aucune migration SQL.

## Miniatures et présentations 0.19

`GET/HEAD media.php?id=<id>&thumb=96|320|640|1280` sert une image réduite lorsque GD et les ressources le permettent. Les droits de l’original sont toujours vérifiés en premier. `download=1` impose l’original. Réponses `ETag` et `Cache-Control: private, no-cache` pour les demandes de miniature ; `If-None-Match` peut donner 304 après autorisation. Les tailles non reconnues ne génèrent aucun dérivé. Repli sur l’original si nécessaire.

Attributs `pageLink` : `presentation=row|card|compact`, `iconSize=small|medium|large`, `showIcon=true`, `showDescription=false`, `showCover=false`. Attributs `columns` : `gap=compact|comfortable|airy`, `ratio=equal|wide-left|wide-right` ; le schéma éditeur accepte deux à quatre `column`. Les valeurs de présentation et booléens sont validés côté serveur. Aucun changement de droits ni migration SQL.

## Accents par thème — 0.20

Les apparences acceptent `accentMode: auto|monochrome|custom` (défaut `auto`), `accentDark` et `accentOled` (hexadécimal #RRGGBB ou chaîne vide). `accent` reste la couleur de référence en clair. En mode custom, OLED utilise accentOled, sinon accentDark, sinon l’ancienne couleur de référence ; les variantes sombres restent ajustées pour le contraste. Ces champs sont valides dans l’apparence générale et dans les surcharges de page. Les valeurs inconnues et couleurs invalides sont refusées. Les anciennes apparences sans ces champs restent adaptatives.

## Lecture rapide et PWA — 0.21

Les réponses complètes de `reader-state.php` ajoutent `offlineEligible` et `root`. offlineEligible vaut vrai seulement pour une publication accessible consultée sans authentification administrateur. La réponse inchangée reste `{token}`. Une publication indisponible produit un fragment d’indisponibilité et offlineEligible=false. Les contrôles de portée et publication s’exécutent à chaque demande en ligne.

`manifest.webmanifest`, `sw.js`, `pwa.js`, `offline.html` et `offline.js` fournissent l’installation et la lecture locale. Le worker ne stocke ni API, ni mutations, ni médias, ni documents HTML administrateur ; seulement des fragments explicitement éligibles après activation et une liste de ressources publiques fixes. Les clés incluent page et racine, avec un espace de cache distinct par chemin d’installation. Un en-tête local X-Feuillet-Offline=1 signale le repli sur une copie. Aucun changement SQL.

## Adresses de partage — 0.22

L’action `save_share_path` reçoit en POST un identifiant de page `id` et un champ `path`. Elle exige une session administrateur et le jeton CSRF. Le serveur normalise les majuscules et accepte un slash initial. Le chemin enregistré contient au maximum 64 caractères avec des lettres ASCII minuscules, chiffres et tirets entre les segments. Un chemin réservé ou utilisé par une autre page produit une réponse 409. Une chaîne vide rétablit le lien par défaut. La réponse contient le chemin préféré dans `path` ou `null`. La liste administrateur expose ce chemin dans `share_path`.

Les chemins sont propres à une installation et les anciens restent rattachés à leur page. Ils sont conservés dans la base SQL et ses sauvegardes complètes. Les imports de contenus ne reprennent pas les adresses des pages copiées. La lecture par adresse courte part de sa propre racine et suit les contrôles de visibilité existants. Une page privée reste accessible uniquement dans l’éditeur authentifié.

## Vidéos et intégrations externes — 0.23

`video_resolve` reçoit en POST un champ `url`. L’action exige une session administrateur et le jeton CSRF. Elle renvoie `video` avec les attributs `url`, `src`, `label`, `kind` et `portrait` du bloc `webVideo`. Le lecteur reconstruit les adresses à partir du lien d’origine et charge la ressource au clic. Seules les redirections courtes TikTok déclenchent une requête serveur, limitée aux hôtes TikTok et soumise aux contrôles réseau existants.

Le bloc `htmlEmbed` conserve `code` (32 Ko UTF-8 maximum) et `height` (200 à 1200 px). Depuis 0.23.1, le code est transmis au cadre `embed-frame.php` après activation, par un canal attaché au document qui a prouvé connaître le défi aléatoire. Il est ensuite exécuté dans un sous-cadre sandboxé à origine opaque, sans accès à la page parente, à son stockage ni à sa navigation. Le serveur ne télécharge pas le code du fournisseur.

## Vidéos en ligne déjà utilisées — 0.30

`GET action=library_videos`, administrateur uniquement : `{videos:[{id,url,src,label,kind,portrait,title,pages:[{id,title}]}],truncated:boolean}`. `id` est une clé de regroupement dérivée du lecteur normalisé, pas une entité persistée. L’API parcourt les blocs `webVideo` des brouillons et snapshots encore publiés des pages non supprimées, sans requête réseau distante. Les différentes utilisations dans une même page sont regroupées ; maximum 1 000 lecteurs distincts. Les titres et pages peuvent être privés : accès visiteur 401, méthodes autres que GET 405, réponse `Cache-Control: no-store`.

Pour réinsérer, créer un nouveau bloc `webVideo` avec uniquement `{url,src,label,kind,portrait,title}` ; ne pas copier les champs d’inventaire `id` et `pages`. La sauvegarde revalide la source avec `video_embed_source()`. Les blocs restent indépendants, sans référence partagée vers cet inventaire.

## Formulaires : reçus et diagnostic (0.33.1)

`POST form_submit` accepte `request_id` (32 caractères hexadécimaux aléatoires, stable uniquement pour réessayer le même contenu) et retourne `{ok:true,receipt:{id,formId,requestId,receivedAt,fileCount}}` après commit. Les anciens clients sans référence restent acceptés ; le serveur en génère une. Un rejeu avec une autre session ou un autre contenu renvoie 409. Une tentative journalisée sans ligne SQL nécessite un contrôle administrateur et n’est jamais confirmée à tort.

`GET form_delivery_audit&id=<db-id>` est administrateur uniquement (POST refusé). Résultat : `counts`, `uploads` (limite 5 000), `truncated`, `journals` (reçu/existence de ligne) et `unindexedFiles`. Aucune mutation, aucun propriétaire de session ou chemin physique exposé. Réponses et reçus ne sont pas mis en cache. Voir `docs/FORMULAIRES-FIABILITE.md`.

## Calendrier administrateur

- `GET calendar_list` (admin) renvoie `{events,types,schoolEnabled,classes}`. Les événements contiennent `kind`, `start`, `end`, `allDay`, `title`, `location`, `description`, `pageIds`, `classIds`, `fileIds`, `links` (`{label,url}`), `public` (inclusion dans le flux iCal limité), `id` et `revision`. Les classes sont proposées seulement lorsque le module pédagogique est actif. Les anciennes données sans associations restent compatibles.
- `POST calendar_save` reçoit les mêmes champs, sans `id` lors de la création. `POST calendar_delete {id,revision}` efface un événement. `calendar_type_save {id?,revision?,label,color}` crée ou modifie un type avec couleur hexadécimale. Les modifications concurrentes répondent 409.
- `GET calendar_subscription_status` (admin) et `POST calendar_subscription {enabled,scope}` gèrent un lien secret révocable. `scope` vaut `all` ou `public` (événements sélectionnés). Le flux `calendar-ical.php?token=…` est accessible aux détenteurs du lien. L’export `calendar-ical.php?download=1` nécessite l’administration. Les fichiers et les identifiants des pages privées ne sont pas inclus dans le flux.
- Aucun accès au calendrier depuis les outils visiteurs. Les sauvegardes remappent les pages, fichiers et classes et conservent les types colorés. Les liens d’abonnement ne sont pas exportés.

Les séries ajoutent `recurrence` (`frequency`: daily/weekly/monthly/yearly, `interval`, `weekdays`: 1–7 du lundi au dimanche, `until` ou `count` facultatif, `timeZone` IANA) et `excluded` (dates d’origine des exceptions). Le déplacement ou la modification d’une occurrence via `POST calendar_occurrence_save` reçoit le brouillon complet, l’identifiant et la révision de la série ainsi que `occurrenceDay`. La réponse contient la série mise à jour et l’événement individuel. `calendar_occurrence_delete` reçoit ces trois identifiants de série et de date. L’exception et son éventuel événement sont créés atomiquement. Les règles et exceptions sont exportées dans iCal et les sauvegardes.
