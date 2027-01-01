<?php
declare(strict_types=1);

require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
headers_secure();
header('X-Robots-Tag: noindex');
if (!installed()) { header('Location: setup.php'); exit; }
if (!owner()) { header('Location: index.php?edit=1',true,303); exit; }
require_once __DIR__.'/../app/render.php';

$error = '';
$notice = '';
$action = '';
$secret = null;
$id = str_limit($_GET['compte'] ?? '',36);
if (($_SERVER['REQUEST_METHOD'] ?? '')==='POST') {
    try {
        $action = str_limit($_POST['action'] ?? '',20);
        $input = $_POST;
        if ($action==='grant') {
            csrf();
            $account = query("SELECT * FROM access_accounts WHERE id=? AND kind<>'owner'",[str_limit($input['account'] ?? '',36)])->fetch();
            if (!$account) fail('Compte introuvable.',404);
            $page = str_limit($input['page'] ?? '',36);
            if (!preg_match('/^[a-f0-9-]{36}$/D',$page)) fail('Sélectionne une page.');
            $level = $input['level'] ?? '';
            $old = access_permissions($account);
            if ($level==='none') unset($old[$page]);
            elseif (in_array($level,['read','edit'],true)) $old[$page]=$level;
            else fail('Droit invalide.');
            $input['permissions'] = array_map(fn($idPage,$level)=>['id'=>$idPage,'level'=>$level],array_keys($old),array_values($old));
            $action = 'permissions';
        } elseif (!in_array($action,['create','rotate','revoke'],true)) fail('Action inconnue.');
        $change = access_admin_change($action,$input);
        $id = $change['id'];
        $secret = $change['secret'];
        $notice = match($action) { 'create'=>'Compte créé.', 'rotate'=>'Nouvel accès créé.', 'revoke'=>'Accès révoqué.', default=>'Droits enregistrés.' };
        if ($secret===null) { header('Location: comptes.php?compte='.rawurlencode($id).'&saved='.rawurlencode($action),true,303); exit; }
    } catch (AppError $failure) { http_response_code($failure->status); $error=$failure->getMessage(); }
}
if ($notice==='') $notice=match($_GET['saved'] ?? '') { 'permissions'=>'Droits enregistrés.', 'revoke'=>'Accès révoqué.', default=>'' };
$accounts = query("SELECT id,login,name,kind,enabled,permissions,version FROM access_accounts WHERE kind<>'owner' ORDER BY name,id")->fetchAll();
$selected = array_column($accounts,null,'id')[$id] ?? null;
$scoped = $selected && $selected['kind'] !== 'browser';
$index = $scoped ? access_page_index() : [];
$spaces = $scoped ? array_column(query('SELECT id,name FROM spaces')->fetchAll(), 'name','id') : [];
$grants = $selected ? access_permissions($selected) : [];
$csrf = $_SESSION['csrf'];
function account_fields(string $action, array $account, string $csrf): string {
    return '<input type="hidden" name="csrf" value="'.h($csrf).'"><input type="hidden" name="action" value="'.h($action).'"><input type="hidden" name="account" value="'.h($account['id']).'"><input type="hidden" name="version" value="'.h($account['version']).'">';
}
$profiles = [
    'human'=>['Utilisateur','Accès aux pages attribuées, via Connexion.','user'],
    'agent'=>['Agent IA · MCP','Lecture et édition de brouillons sur les pages attribuées.','bot'],
    'browser'=>['Agent IA · Accès complet','Éditeur Feuillet, pages privées, publication, médias et bases de données.','shield-check'],
];
$creating = ($action==='create' && $error!=='') || !$selected;
$appearance = global_appearance();
function access_icon(string $name): string {
    return '<svg class="feuillet-web-icon" aria-hidden="true" width="21" height="21"><use href="icons.svg#'.h($name).'"></use></svg>';
}
?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Comptes et accès — Feuillet</title><link rel="icon" href="favicon.svg"><link rel="stylesheet" href="reader.css"><link rel="stylesheet" href="accounts.css?v=<?=h(FEUILLET_VERSION)?>"></head>
<body class="access-body accounts-workspace" data-base-mode="<?=h($appearance['mode'])?>" style="<?=h(appearance_css($appearance))?>">
<script src="theme-colors.js"></script><script src="theme.js"></script><script src="accounts.js?v=<?=h(FEUILLET_VERSION)?>" defer></script>
<header class="access-header"><a class="access-brand" href="index.php?dashboard=1"><?=render_reader_brand()?></a><a href="index.php?dashboard=1"><?=access_icon('arrow-left')?> Retour à Feuillet</a></header>
<main class="access-main">
<h1>Comptes et accès</h1>
<p class="access-intro">Gère les connexions des utilisateurs et des agents IA.</p>
<?php if($notice):?><p class="access-notice" role="status"><?=h($notice)?></p><?php endif;?>
<?php if($error):?><p class="access-error" role="alert"><?=h($error)?></p><?php endif;?>
<div class="access-columns">
<nav class="access-card access-directory" aria-label="Comptes">
    <h2>Comptes <span><?=count($accounts)?></span></h2>
    <a class="access-new" href="comptes.php" <?=$creating?'aria-current="page"':''?>><?=access_icon('plus')?> Nouveau compte</a>
    <?php if(!$accounts):?><p>Aucun compte pour le moment.</p><?php endif;?>
    <ul class="access-list"><?php foreach($accounts as $account):?>
        <li><a href="?compte=<?=h($account['id'])?>" <?=!$creating&&$id===$account['id']?'aria-current="page"':''?>>
            <span class="access-icon"><?=access_icon($profiles[$account['kind']][2])?></span>
            <span><strong><?=h($account['name'])?></strong><small><?=h($profiles[$account['kind']][0])?><?=!$account['enabled']?' · Révoqué':''?></small></span>
        </a></li>
    <?php endforeach;?></ul>
</nav>
<?php if($creating):?>
<section class="access-card" aria-labelledby="create-account">
    <h2 id="create-account">Créer un compte</h2>
    <form method="post" action="comptes.php" class="access-form">
        <input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="create">
        <fieldset class="access-profiles"><legend>Type d’accès</legend>
        <?php foreach($profiles as $kind=>[$label,$description,$icon]):?>
            <label class="access-profile">
                <input type="radio" name="kind" value="<?=h($kind)?>" <?=($action==='create'&&$error?($_POST['kind']??'human'):'human')===$kind?'checked':''?> required>
                <span class="access-icon"><?=access_icon($icon)?></span>
                <span><strong><?=h($label)?></strong><small><?=h($description)?></small></span>
            </label>
        <?php endforeach;?>
        <p class="access-full-note"><?=access_icon('shield-check')?> L’agent pourra aussi supprimer du contenu. La gestion des comptes et des mises à jour reste réservée au propriétaire.</p>
        </fieldset>
        <div class="access-identity">
            <label>Nom affiché<input name="name" required maxlength="120" value="<?=h(str_limit($_POST['name']??'',120))?>"></label>
            <label>Identifiant de connexion<input name="login" required minlength="3" maxlength="48" autocomplete="off" autocapitalize="none" spellcheck="false" pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,47}" value="<?=h(str_limit($_POST['login']??'',48))?>" aria-describedby="account-login-help"><small id="account-login-help">Lettres, chiffres, point, tiret ou tiret bas.</small></label>
        </div>
        <button class="primary">Créer le compte <?=access_icon('arrow-right')?></button>
    </form>
</section>
<?php else:?>

<section class="access-card" aria-label="Droits du compte">
    <h2><?=h($selected['name'])?></h2>
    <p>Identifiant <strong><?=h($selected['login'])?></strong> · <?=$selected['enabled']?'Actif':'Révoqué'?></p>
    <p class="access-role"><?=h($profiles[$selected['kind']][0])?></p>
    <?php if($secret!==null):?>
    <div class="access-notice access-secret">
        <label for="account-secret"><?= $selected['kind']==='agent'?'Jeton MCP':'Mot de passe' ?> à copier</label>
        <div><input readonly value="<?=h($secret)?>" id="account-secret" autocomplete="off" spellcheck="false"><button type="button" class="access-copy" data-copy="account-secret" hidden>Copier</button></div>
        <small aria-live="polite" data-copy-status>Ce secret s’affiche une seule fois.</small>
    </div>
    <?php endif;?>
    <?php if($selected['kind']==='agent'):?>
        <p>Point d’accès MCP <a href="agent.php"><code>agent.php</code></a>. Configure le client avec l’en-tête <code>Authorization: Bearer …</code>.</p>
    <?php elseif(!$scoped):?>
        <h3>Connexion dans le navigateur</h3>
        <p>Dans Feuillet, ouvre <strong>Connexion</strong> et utilise l’identifiant et le mot de passe de ce compte.</p>
        <p>Cet agent peut créer, modifier, publier et supprimer du contenu dans tous les carnets, y compris les pages privées.</p>
    <?php endif;?>
    <?php if($scoped):?>
    <h3>Pages autorisées</h3>
    <p class="access-muted">Le droit s’applique à la page choisie. Pour autoriser une sous-page, ajoute-la explicitement.</p>
    <ul class="access-grants">
        <?php foreach($grants as $pageId=>$level):?>
            <li><span><strong><?=h($index[$pageId]['title'] ?? 'Page indisponible')?></strong> <small><?=$level==='edit'?'Modification du brouillon':'Lecture'?></small></span>
            <form method="post"><?=account_fields('grant',$selected,$csrf)?><input type="hidden" name="page" value="<?=h($pageId)?>"><input type="hidden" name="level" value="none"><button aria-label="Retirer l’accès à <?=h($index[$pageId]['title'] ?? 'cette page')?>">Retirer</button></form></li>
        <?php endforeach;?>
    </ul>
    <?php if(!$grants):?><p>Aucune page autorisée.</p><?php endif;?>
    <form method="post" class="access-form">
        <?=account_fields('grant',$selected,$csrf)?>
        <label>Page<select name="page" required><option value="">Choisir une page</option>
            <?php foreach($index as $pageId=>$page): if($page['deleted_at']||!ancestors_active($page,$index))continue;?>
                <option value="<?=h($pageId)?>"><?=h($page['title'].' — '.($spaces[$page['space_id']] ?? 'Carnet').(!empty($page['parent_id'])?' / '.($index[$page['parent_id']]['title'] ?? ''):''))?></option>
            <?php endforeach;?>
        </select></label>
        <label>Droit<select name="level"><option value="read">Lecture</option><option value="edit">Modification du brouillon</option></select></label>
        <button class="primary">Enregistrer le droit</button>
    </form>
    <?php endif;?>
    <details class="access-credentials"><summary>Identifiants et révocation</summary>
        <form method="post"><?=account_fields('rotate',$selected,$csrf)?><button><?=$selected['enabled']?'Remplacer le secret':'Réactiver avec un nouveau secret'?></button></form>
        <?php if($selected['enabled']):?><form method="post" data-revoke><?=account_fields('revoke',$selected,$csrf)?><button>Révoquer l’accès</button></form><?php endif;?>
    </details>
</section>
<?php endif;?>
</div></main></body></html>
