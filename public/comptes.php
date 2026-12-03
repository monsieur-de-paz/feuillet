<?php
declare(strict_types=1);

require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
headers_secure();
header('X-Robots-Tag: noindex');
if (!installed()) { header('Location: setup.php'); exit; }
if (!admin()) { header('Location: index.php?edit=1',true,303); exit; }
require_once __DIR__.'/../app/render.php';

$error = '';
$notice = '';
$secret = null;
$id = str_limit($_GET['compte'] ?? '',36);
if (($_SERVER['REQUEST_METHOD'] ?? '')==='POST') {
    try {
        $action = str_limit($_POST['action'] ?? '',20);
        $input = $_POST;
        if ($action==='grant') {
            csrf();
            $account = query('SELECT * FROM access_accounts WHERE id=?',[str_limit($input['account'] ?? '',36)])->fetch();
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
$accounts = query('SELECT id,login,name,kind,enabled,permissions,version FROM access_accounts ORDER BY name,id')->fetchAll();
$selected = array_column($accounts,null,'id')[$id] ?? null;
$index = $selected ? access_page_index() : [];
$spaces = $selected ? array_column(query('SELECT id,name FROM spaces')->fetchAll(), 'name','id') : [];
$grants = $selected ? access_permissions($selected) : [];
$csrf = $_SESSION['csrf'];
function account_fields(string $action, array $account, string $csrf): string {
    return '<input type="hidden" name="csrf" value="'.h($csrf).'"><input type="hidden" name="action" value="'.h($action).'"><input type="hidden" name="account" value="'.h($account['id']).'"><input type="hidden" name="version" value="'.h($account['version']).'">';
}
?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Comptes et accès — Feuillet</title><link rel="stylesheet" href="reader.css"><link rel="stylesheet" href="accounts.css"></head>
<body class="access-body">
<header class="access-header"><a href="index.php?dashboard=1"><?=h(notebook_settings()['title'])?></a><a href="index.php?dashboard=1">Retour au carnet</a></header>
<main class="access-main">
<h1>Comptes et accès</h1>
<p>Attribue à chaque utilisateur ou agent les pages qu’il peut lire ou modifier.</p>
<?php if($notice):?><p class="access-notice" role="status"><?=h($notice)?></p><?php endif;?>
<?php if($error):?><p class="access-error" role="alert"><?=h($error)?></p><?php endif;?>
<div class="access-columns">
<aside class="access-card">
    <h2>Comptes</h2>
    <?php if(!$accounts):?><p>Aucun compte pour le moment.</p><?php endif;?>
    <ul class="access-list"><?php foreach($accounts as $account):?>
        <li><a href="?compte=<?=h($account['id'])?>" <?=$id===$account['id']?'aria-current="page"':''?>><strong><?=h($account['name'])?></strong><small><?=$account['kind']==='agent'?'Agent IA':'Utilisateur'?><?=!$account['enabled']?' · Révoqué':''?></small></a></li>
    <?php endforeach;?></ul>
    <details <?=!$accounts?'open':''?>><summary>Créer un compte</summary>
    <form method="post" class="access-form">
        <input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="create">
        <label>Nom affiché<input name="name" required maxlength="120"></label>
        <label>Identifiant<input name="login" required minlength="3" maxlength="48" autocomplete="off" pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,47}"></label>
        <label>Type de compte<select name="kind"><option value="human">Utilisateur</option><option value="agent">Agent IA</option></select></label>
        <button class="primary">Créer le compte</button>
    </form></details>
</aside>
<?php if($selected):?>
<section class="access-card" aria-label="Droits du compte">
    <h2><?=h($selected['name'])?></h2>
    <p>Identifiant <strong><?=h($selected['login'])?></strong> · <?=$selected['enabled']?'Actif':'Révoqué'?></p>
    <?php if($secret!==null):?>
    <label class="access-notice"><?= $selected['kind']==='agent'?'Jeton agent':'Mot de passe' ?> à copier maintenant
        <input readonly value="<?=h($secret)?>" autocomplete="off" spellcheck="false">
        <small>Ce secret s’affiche une seule fois.</small>
    </label>
    <?php endif;?>
    <?php if($selected['kind']==='agent'):?>
        <p>Point d’accès MCP <a href="agent.php"><code>agent.php</code></a>. Configure le client avec l’en-tête <code>Authorization: Bearer …</code>.</p>
    <?php endif;?>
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
    <details class="access-credentials"><summary>Identifiants et révocation</summary>
        <form method="post"><?=account_fields('rotate',$selected,$csrf)?><button><?=$selected['enabled']?'Remplacer le secret':'Réactiver avec un nouveau secret'?></button></form>
        <?php if($selected['enabled']):?><form method="post"><?=account_fields('revoke',$selected,$csrf)?><button>Révoquer l’accès</button></form><?php endif;?>
    </details>
</section>
<?php else:?><section class="access-card"><h2>Droits par page</h2><p>Choisis un compte pour lui donner accès à des pages.</p></section><?php endif;?>
</div></main></body></html>
