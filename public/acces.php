<?php
declare(strict_types=1);

require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/feedback.php';
headers_secure(feedback_destination());
header('X-Robots-Tag: noindex');
if (!installed()) { header('Location: setup.php'); exit; }
start_session();
$account=access_session_account();
if (admin() && ($account['kind'] ?? '')==='browser') { header('Location: index.php?dashboard=1',true,303); exit; }
if (!$account || $account['kind']!=='human') { header('Location: index.php?edit=1',true,303); exit; }
require_once __DIR__.'/../app/render.php';
$id=str_limit($_GET['page'] ?? '',36);
$error='';
$page=null;
try {
    if (($_SERVER['REQUEST_METHOD'] ?? '')==='POST') {
        csrf();
        if (($_POST['action'] ?? '')==='logout') {
            $_SESSION=[];
            session_regenerate_id(true);
            header('Location: index.php',true,303);
            exit;
        }
        if (($_POST['action'] ?? '')!=='save') fail('Action inconnue.');
        $input=array_intersect_key($_POST,array_flip(['version','title','description','append']));
        if (isset($_POST['block'],$_POST['text'])) $input['replace']=['index'=>filter_var($_POST['block'],FILTER_VALIDATE_INT),'text'=>$_POST['text']];
        access_update_page($account,$id,$input);
        header('Location: acces.php?page='.rawurlencode($id).'&saved=1',true,303);
        exit;
    }
} catch (AppError $failure) { $error=$failure->getMessage(); http_response_code($failure->status); }
try { if ($id!=='') $page=access_view_page($account,access_page_row($account,$id)); }
catch (AppError $failure) { $error=$failure->getMessage(); http_response_code($failure->status); }
$pages=access_pages($account);
$csrf=$_SESSION['csrf'];
function access_form_fields(array $page,string $csrf): string {
    return '<input type="hidden" name="csrf" value="'.h($csrf).'"><input type="hidden" name="action" value="save"><input type="hidden" name="version" value="'.h($page['version']).'">';
}
?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mes accès — Feuillet</title><link rel="stylesheet" href="reader.css"><link rel="stylesheet" href="accounts.css"><?php feedback_assets('accès délégué');?></head>
<body class="access-body">
<header class="access-header"><a href="index.php"><?=h(notebook_settings()['title'])?></a>
<form method="post"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="logout"><button>Se déconnecter</button></form></header>
<main class="access-main">
<h1>Mes accès</h1>
<p><?=h($account['name'])?></p>
<?php if($error):?><p class="access-error" role="alert"><?=h($error)?></p><?php elseif(isset($_GET['saved'])):?><p class="access-notice" role="status">Brouillon enregistré.</p><?php endif;?>
<div class="access-columns">
<nav class="access-card" aria-label="Pages autorisées"><h2>Pages</h2>
<?php if(!$pages):?><p>Aucune page ne t’a encore été attribuée.</p><?php endif;?>
<ul class="access-list">
<?php foreach($pages as $item):?><li><a href="?page=<?=h($item['id'])?>" <?=$id===$item['id']?'aria-current="page"':''?>><strong><?=h($item['title'])?></strong><small><?=$item['permission']==='edit'?'Modification du brouillon':'Lecture'?></small></a></li><?php endforeach;?>
</ul></nav>
<section class="access-card">
<?php if($page):?>
    <h2><?=h($page['title'])?></h2>
    <?php if($page['description']!==''):?><p><?=h($page['description'])?></p><?php endif;?>
    <?php foreach($page['blocks'] as $block):?>
        <p class="access-text"><?=h($block['text'])?></p>
        <?php if($block['editable']):?><details><summary>Modifier ce bloc</summary>
            <form method="post" class="access-form"><?=access_form_fields($page,$csrf)?><input type="hidden" name="block" value="<?=h($block['index'])?>"><label>Texte du bloc<textarea name="text" rows="4" maxlength="18000"><?=h($block['text'])?></textarea></label><button>Enregistrer le bloc</button></form>
        </details><?php endif;?>
    <?php endforeach;?>
    <?php if($page['permission']==='edit'):?><details class="access-credentials"><summary>Modifier le titre ou ajouter du texte</summary>
        <form method="post" class="access-form">
            <?=access_form_fields($page,$csrf)?>
            <label>Titre<input name="title" value="<?=h($page['title'])?>" required maxlength="255"></label>
            <label>Description<textarea name="description" rows="2" maxlength="2000"><?=h($page['description'])?></textarea></label>
            <label>Texte à ajouter<textarea name="append" rows="4" maxlength="18000"></textarea></label>
            <button class="primary">Enregistrer le brouillon</button>
        </form></details><?php endif;?>
<?php else:?><h2>Choisir une page</h2><p>Ouvre une page de la liste pour lire son texte ou modifier son brouillon si ton compte le permet.</p><?php endif;?>
</section></div></main></body></html>
