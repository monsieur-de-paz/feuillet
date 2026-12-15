<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/file-transfers.php';
require_once __DIR__.'/../app/render.php';
headers_secure();
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: private, no-store');

$transfer=null;
$error='';
$locked=false;
$method=$_SERVER['REQUEST_METHOD']??'GET';
try {
    if(!installed())fail('Ce lien de partage est indisponible.',404);
    if(!in_array($method,['GET','HEAD','POST'],true))fail('Méthode non autorisée.',405);
    $transfer=transfer_get($_GET['key']??null);
    start_session();
    $unlocked=$_SESSION['file_transfers_unlocked']??[];
    $locked=$transfer['access_hash']!==null&&($unlocked[$transfer['token']]??0)<=time();
    if($method==='POST'){
        csrf();
        $intent=$_POST['intent']??'';
        if($locked){
            if($intent!=='unlock')fail('Saisis le code pour ouvrir ce partage.',403);
            limit_rate('file-transfer-code-'.$transfer['token'],120,900);
            $code=$_POST['code']??'';
            if(!is_string($code)||strlen($code)>64||!password_verify($code,$transfer['access_hash']))fail('Le code de téléchargement est incorrect.',403);
            $unlocked=array_filter($unlocked,fn($until)=>$until>time());
            $unlocked[$transfer['token']]=time()+1800;
            $_SESSION['file_transfers_unlocked']=array_slice($unlocked,-20,null,true);
            session_write_close();
            header('Location: transfer.php?key='.$transfer['token'],true,303);
            exit;
        }
        if($intent!=='download')fail('Le téléchargement doit être lancé depuis la page du partage.');
        session_write_close();
        transfer_download($transfer);
    }
} catch(AppError $e){
    http_response_code($e->status);
    if($e->status===404)$transfer=null;
    $error=$e->getMessage();
} catch(Throwable $e){
    error_log('Feuillet transfert: '.$e->getMessage());
    http_response_code(500);
    $transfer=null;
    $error='Ce partage est temporairement indisponible.';
}
$csrf=$_SESSION['csrf']??'';
if(session_status()===PHP_SESSION_ACTIVE)session_write_close();
if($method==='HEAD')exit;
$version=h(FEUILLET_VERSION);
?><!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Téléchargement partagé — Feuillet</title><link rel="icon" href="favicon.svg">
<link rel="stylesheet" href="utilities.css?v=<?=$version?>">
</head><body class="transfer-public">
<main class="utility-workspace transfer-receipt">
    <span class="utility-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><use href="icons.svg#download"/></svg></span>
    <h1><?=!$transfer?'Lien indisponible':($locked?'Téléchargement protégé':'Fichier partagé')?></h1>
    <?php if($error):?><p role="alert" class="utility-error"><?=h($error)?></p><?php endif;?>
    <?php if($transfer):?>
        <?php if(!$locked):?>
            <div class="utility-file"><strong><?=h($transfer['name'])?></strong><small><?=h(number_format((int)$transfer['size']/1024,1,',',' ').' Ko')?></small></div>
            <?php if($transfer['message']!==''):?><p class="utility-message"><?=h($transfer['message'])?></p><?php endif;?>
        <?php else:?><p>Saisis le code fourni par la personne qui t’a envoyé le lien.</p><?php endif;?>
        <form method="post" class="utility-fields">
            <input type="hidden" name="csrf" value="<?=h($csrf)?>">
            <?php if($locked):?><label>Code d’accès <input type="password" name="code" required maxlength="64" autocomplete="off"></label><?php endif;?>
            <button type="submit" name="intent" value="<?=$locked?'unlock':'download'?>" class="utility-primary"><?=$locked?'Déverrouiller le fichier':'Télécharger le fichier'?></button>
        </form>
    <?php endif;?>
</main>
</body></html>
