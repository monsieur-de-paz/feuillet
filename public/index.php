<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
if(!installed()){header('Location: setup.php');exit;}
require_once __DIR__.'/../app/feedback.php';
headers_secure(feedback_destination());require_once __DIR__.'/../app/reader.php';require_once __DIR__.'/../app/page-favicon.php';
if(PHP_SAPI==='cli-server'){
    $path=substr($_SERVER['PATH_INFO']??'',1);
    if(share_path_valid($path)&&parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_PATH)===cookie_path().$path){
        $_GET=$path==='rouedudestin'?array_intersect_key($_GET,array_flip(['database','source','wheel']))+['wheels'=>'1']:['share'=>$path];
    }
}
if(PHP_SAPI==='cli-server'&&parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_PATH)===cookie_path().'rouedudestin/'){
    header('Location: '.cookie_path().'rouedudestin');exit;
}
$wheelsRequest=!empty($_GET['wheels']);
if($wheelsRequest){
    start_session();
    session_write_close();
    header('Cache-Control: private, no-store');
    unset($_GET['share'],$_GET['read'],$_GET['print'],$_GET['form'],$_GET['project'],$_GET['page']);
}
$tool=$_GET['tool']??'';
// Keep old calendar bookmarks pointing to the administrator workspace.
if($tool==='calendar'){
    header('Cache-Control: private, no-store');
    header('Location: index.php?edit=1&calendar=1',true,303);exit;
}
if(isset($_GET['calendar'])&&!admin()&&empty($_GET['edit'])){
    header('Cache-Control: private, no-store');
    header('Location: index.php?edit=1&calendar=1',true,303);exit;
}
$toolTitles=['screens'=>'Écrans de projection','clock'=>'Horloge géante','maps'=>'Cartes mentales','pedagogy'=>'Progression pédagogique','files'=>'Dépôt de fichiers',
    'visitors'=>'Outils','draw'=>'Roue du destin','public-maps'=>'Cartes mentales','notes'=>'Prise de notes'];
$toolRequest=!$wheelsRequest&&is_string($tool)&&isset($toolTitles[$tool]);
$visitorDirectory=$toolRequest&&$tool==='visitors';
$toolUnavailable=false;
if($toolRequest){
    header('X-Robots-Tag: noindex');
    $toolAdmin=admin();
    if((in_array($tool,['visitors','public-maps','draw'],true)||($tool==='notes'&&!$toolAdmin))&&!visitor_tool_access($tool)){
        $toolUnavailable=true;
        http_response_code(404);
    }elseif(!$toolAdmin&&!visitor_tool_access($tool)){
        $returnFile=$tool==='files'&&is_string($_GET['file']??null)&&preg_match('/^[0-9a-f-]{36}$/D',$_GET['file'])
            ? '&return_file='.rawurlencode($_GET['file']) : '';
        header('Location: index.php?edit=1&return_tool='.$tool.$returnFile,true,303);exit;
    }
    $toolCsrf=$_SESSION['csrf']??'';
    session_write_close();
    header('Cache-Control: private, no-store');
    if($tool==='files'){
        require_once __DIR__.'/../app/file-drop.php';
        show_file_drop($toolCsrf);
    }
    unset($_GET['share'],$_GET['read'],$_GET['print'],$_GET['form'],$_GET['project'],$_GET['page']);
}
$shared=array_key_exists('share', $_GET);
$editShare=$shared&&!empty($_GET['edit']);
$validShare=$shared&&share_path_valid($_GET['share']);
if($shared){
    unset($_GET['page'],$_GET['root'],$_GET['print'],$_GET['form']);
    if(!$editShare)$_GET['read']='1';
    else unset($_GET['read']);
}
$studentPreview=isset($_GET['student']) && admin() && !$shared && !$toolRequest && !$wheelsRequest;
if($studentPreview){
    $_GET['read']='1';
    unset($_GET['edit'],$_GET['print'],$_GET['form'],$_GET['project']);
    header('Cache-Control: private, no-store');
    header('X-Robots-Tag: noindex');
}
if(isset($_GET['present']) && !$shared && !$toolRequest && !$wheelsRequest && !$studentPreview){
    require_once __DIR__.'/../app/presentation.php';
    show_page_presentation();
}
if(isset($_GET['template_preview']) && !$shared && !$toolRequest && !$wheelsRequest){
    require_once __DIR__.'/../app/template-preview.php';
    show_page_template_preview();
}
if(isset($_GET['present_edit'])||isset($_GET['quick_edit'])){
    header('X-Robots-Tag: noindex');
    if(!admin()){
        http_response_code(403);
        echo '<!doctype html><meta charset="utf-8"><p>Reconnecte-toi à Feuillet pour ouvrir cet éditeur.</p>';
        exit;
    }
}
$formRequest=!empty($_GET['form']);$projectionRequest=!empty($_GET['project']);
if (!empty($_GET['edit']) && !admin() && access_session_account()) {
    header('Location: acces.php',true,303);
    exit;
}
$print=!empty($_GET['print']);$read=$visitorDirectory||$toolUnavailable||!empty($_GET['read'])||$print||(!$toolRequest&&!$wheelsRequest&&!admin()&&empty($_GET['edit'])&&empty($_GET['form'])&&empty($_GET['project']));$forcePublic=$read&&!($print&&admin());$selected=null;$error=null;
if($read){$GLOBALS['feuillet_read_admin']=!$studentPreview&&($toolRequest?$toolAdmin:admin());$GLOBALS['feuillet_student_preview']=$studentPreview;session_write_close();$GLOBALS['feuillet_readonly']=true;}
try{
    if($shared&&(!$editShare||admin()))resolve_share_request();
    if($editShare&&admin())redirect_shared_editor();
    if($forcePublic&&!$toolRequest)reader_scope_request();
    if(!empty($_GET['page']))$selected=get_page(str_limit($_GET['page'],190),$forcePublic);
    elseif($forcePublic&&!$toolRequest)$selected=public_home_page();
}catch(AppError $e){
    if($e->status===404&&$shared&&admin()&&!$editShare&&!empty($_GET['page'])){
        try{redirect_shared_editor();}catch(AppError){}
    }
    if($editShare&&admin()){header('Location: index.php?edit=1');exit;}
    $error=$e->getMessage();if($read)http_response_code($e->status);
}
// Only replace the empty landing screen, never a published home or a failed share.
$loginHome=$read && !$selected && !$error && !$shared && !$toolRequest && !$wheelsRequest
    && !$formRequest && !$projectionRequest && !$print && !$studentPreview
    && empty($_GET['page']) && empty($_GET['root']) && !admin();
if($loginHome){
    header('Cache-Control: private, no-store');
    if(access_session_account()){header('Location: acces.php',true,303);exit;}
    $read=false;
}
?>
<!doctype html><html lang="fr"><head><meta charset="utf-8"><link rel="stylesheet" href="typefaces.css?v=<?=h(FEUILLET_VERSION)?>"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title><?=h($wheelsRequest?'Roue du destin — '.notebook_settings()['title']:($toolRequest?$toolTitles[$tool].' — Feuillet':($projectionRequest&&!$formRequest&&!$read?'Projection des réponses — Feuillet':($selected?$selected['title'].' — '.notebook_settings()['title']:notebook_settings()['title']))))?></title><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#303030"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="stylesheet" href="pwa.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="utilities.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="tool-launcher.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="icon" data-feuillet-favicon href="<?=h(page_favicon($selected))?>"><?php if($read):?><link rel="stylesheet" href="reader.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="page-search.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="database-workbench.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="gallery.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="theme-toggle.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="interface.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="emoji-font.css?v=<?=h(FEUILLET_VERSION)?>"><?php else:?><link rel="stylesheet" href="assets/app.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="emoji-font.css?v=<?=h(FEUILLET_VERSION)?>"><noscript><link rel="stylesheet" href="reader.css?v=<?=h(FEUILLET_VERSION)?>"></noscript><?php endif;?><link rel="stylesheet" href="mind-map.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="file-preview.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="atelier.css?v=<?=h(FEUILLET_VERSION)?>-<?=filemtime(__DIR__.'/atelier.css')?>"><link rel="stylesheet" href="forms.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="rivage.css?v=<?=h(FEUILLET_VERSION)?>-<?=filemtime(__DIR__.'/rivage.css')?>"><link rel="stylesheet" href="table-pins.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="callout.css?v=<?=h(FEUILLET_VERSION)?>"><?php if(!$print&&$tool!=='notes')feedback_assets($read?'lecture':($formRequest?'formulaire':($toolRequest||$wheelsRequest?'outil':'éditeur')));?></head><body<?php if(feedback_receiver()&&!$read):?> data-feedback-inbox-href="feedback.php"<?php endif;?><?php if($formRequest||$projectionRequest):?> data-form-screen="1"<?php endif;?><?php if($wheelsRequest):?> data-wheel-workspace="1"<?php endif;?><?php if($toolRequest):?> data-feuillet-tool="<?=h($tool)?>" data-tool-admin="<?=$toolAdmin?'1':'0'?>"<?php endif;?> data-base-mode="<?=h(($selected?page_appearance($selected):global_appearance())['mode'])?>"<?=($read||$formRequest||$projectionRequest)?' style="'.h(appearance_css($selected?page_appearance($selected):global_appearance(),global_appearance()['width'])).'"':''?>>
<?php if($read):?><header class="reader-header"><?=render_reader_header_contents($selected)?></header><?php endif;?>
<div id="root"<?=$loginHome?' data-login-home':''?><?php if($read&&!$toolRequest&&!$print&&!$studentPreview&&(!$shared||$validShare)):?>
 data-reader-page="<?=h($shared?'':str_limit($_GET['page']??'',190))?>"
 data-reader-root="<?=h(reader_is_home()?'':(reader_root_id()??''))?>"
 data-reader-token="<?=h(reader_token($selected))?>"<?php if($validShare):?>
 data-reader-share="<?=h($_GET['share'])?>"<?php endif;?><?php endif;?>>
<?php if($loginHome):?>
<noscript>Active JavaScript pour te connecter à Feuillet.</noscript>
<?php elseif(($formRequest||$projectionRequest)&&!$read):?>
<header class="reader-header"><?=render_reader_header_contents(null)?></header>
<main class="form-page form-skeleton" aria-busy="true" aria-label="Chargement du formulaire">
<span class="sr-only" role="status">Chargement…</span>
<div class="form-heading" aria-hidden="true"><i class="skeleton-piece skeleton-icon"></i><i class="skeleton-piece skeleton-title"></i><i class="skeleton-piece skeleton-subtitle"></i></div>
<div class="form-sheet" aria-hidden="true"><?php for($i=0;$i<3;$i++):?><div class="skeleton-field"><i class="skeleton-piece skeleton-label"></i><i class="skeleton-piece skeleton-input"></i></div><?php endfor;?><i class="skeleton-piece skeleton-button"></i></div>
</main><noscript><p class="form-noscript">Active JavaScript pour ouvrir ce formulaire et envoyer ta réponse.</p></noscript>
<?php elseif($toolUnavailable):?><?=render_reader_empty(true)?>
<?php elseif($visitorDirectory):?><?=render_visitor_tools()?>
<?php elseif($toolRequest):?><main aria-busy="true" class="tool-opening">Ouverture de l’outil…</main>
<?php elseif($wheelsRequest):?><main aria-busy="true" class="wheel-workspace">Ouverture de l’espace des roues…</main>
<?php elseif($selected):?>
<?=render_reader_page($selected,$forcePublic||!admin())?>
<?php elseif($error):?><?=render_reader_empty(true)?>
<?php else:?><?=render_reader_empty()?><?php endif;?>
</div>
<?php if($read):?><?=render_powered_by()?><?php endif;?>
<?php if(!$read&&($formRequest||$projectionRequest||$wheelsRequest||in_array($tool,['screens','clock','draw','public-maps','notes'],true))):?><?=visitor_launcher_template()?><?php endif;?>
<?php if(($formRequest||$projectionRequest)&&!$read):?><script src="theme-colors.js?v=<?=h(FEUILLET_VERSION)?>"></script><script src="theme.js?v=<?=h(FEUILLET_VERSION)?>"></script><?php endif;?>
<?php if(!$read):?><script type="module" src="assets/app.js?v=<?=h(FEUILLET_VERSION)?>"></script><?php else:?><script src="theme-colors.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="theme.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script type="module" src="assets/mind-map-reader.js?v=<?=h(FEUILLET_VERSION)?>"></script><script src="reading.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="atelier.js?v=<?=h(FEUILLET_VERSION)?>-<?=filemtime(__DIR__.'/atelier.js')?>" defer></script><?php endif;?>
<?php if(!$print):?><script src="table-pins.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><?php endif;?>
<script src="visitor-launcher.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="pwa.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="embed-channel.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="video-lazy.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><script src="file-preview.js?v=<?=h(FEUILLET_VERSION)?>" defer></script></body></html>
