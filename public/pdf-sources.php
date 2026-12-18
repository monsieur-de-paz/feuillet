<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/pdf-sources.php';require_once __DIR__.'/../app/render.php';
require_once __DIR__.'/../app/source-code.php';
headers_secure();
header('X-Robots-Tag: noindex');
try{
    if(!installed())fail('PDF introuvable.',404);
    $isAdmin=admin();$csrf=$isAdmin?($_SESSION['csrf']??''):'';
    session_write_close();
    $pdf=pdf_source_parent($_GET['id']??null,$isAdmin);
    $sources=pdf_source_records($pdf['id'],$isAdmin);
    $theme=in_array($_GET['theme']??'',['light','dark','oled'],true)?$_GET['theme']:'system';
    $sourceUrl=fn($id,$preview)=>($preview?'file-preview.php':'media.php').'?id='.rawurlencode($id).'&pdf_source='.rawurlencode($pdf['id']).($preview?'&theme='.$theme:'&download=1');
}catch(AppError $e){http_response_code($e->status);header('Content-Type: text/plain; charset=utf-8');echo $e->getMessage();exit;}
catch(Throwable $e){error_log('Feuillet sources : '.$e->getMessage());http_response_code(500);echo 'Sources indisponibles.';exit;}
?><!doctype html><html lang="fr" data-theme="<?=h($theme)?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sources — <?=h($pdf['name'])?></title><link rel="stylesheet" href="file-preview.css?v=<?=h(FEUILLET_VERSION)?>"><link rel="stylesheet" href="pdf-sources.css?v=<?=h(FEUILLET_VERSION)?>"></head><body class="file-preview-document pdf-sources-document">
<main class="pdf-sources" data-pdf="<?=h($pdf['id'])?>" data-theme="<?=h($theme)?>" data-csrf="<?=h($csrf)?>">
<header class="pdf-source-heading"><a class="source-back" href="pdf-viewer.php?id=<?=rawurlencode($pdf['id'])?>&amp;theme=<?=h($theme)?>">← Ouvrir le PDF</a><h1>Fichiers sources</h1><p><?=h($pdf['name'])?></p></header>
<?php if($isAdmin):?>
<div class="pdf-source-tools" aria-label="Ajouter une source">
<details><summary>Importer des fichiers</summary><form id="source-upload"><label class="source-upload-zone">Choisir ou déposer les fichiers<input type="file" id="source-files" multiple required></label><button class="source-primary">Ajouter les fichiers</button></form></details>
<details><summary>Choisir dans la bibliothèque</summary><div class="source-library"><input id="source-search" type="search" placeholder="Nom ou extension…" aria-label="Rechercher dans la bibliothèque"><div id="source-results" role="region" aria-label="Résultats"></div></div></details>
<details><summary>Coller du code</summary><form id="source-paste"><label>Format<select id="source-format"><option value="tex">LaTeX (.tex)</option><option value="md">Markdown (.md)</option></select></label><label>Nom du fichier<input id="source-filename" value="document" required maxlength="200"></label><label>Code source<textarea id="source-text" rows="9" spellcheck="false" required placeholder="Colle le code ici…"></textarea></label><button class="source-primary">Ajouter le code</button></form></details>
</div>
<p class="source-notice">Les nouvelles sources sont privées. Autorise leur accès individuellement pour les visiteurs du PDF publié.</p>
<p id="source-status" role="status" aria-live="polite"></p>
<?php endif;?>
<section aria-label="Sources associées" id="source-list">
<?php foreach($sources as $source):?><article class="source-row" data-source="<?=h($source['id'])?>"><div class="source-row-info"><span class="source-extension"><?=h(strtoupper(pathinfo($source['name'],PATHINFO_EXTENSION)?:'FICHIER'))?></span><strong><?=h($source['name'])?></strong><small><?=($source['size']<1024?$source['size'].' o':($source['size']<1048576?round($source['size']/1024,1).' Ko':round($source['size']/1048576,1).' Mo'))?></small></div><div class="source-row-actions">
<?php if($isAdmin):?><label class="source-visibility"><input type="checkbox" data-source-visibility <?=$source['public']?'checked':''?>> <span><?=$source['public']?'Visible si PDF publié':'Privé'?></span></label><?php endif;?>
<?php if(source_code_language($source['name'])!==''):?><a href="<?=h($sourceUrl($source['id'],true))?>">Lire le code</a><?php endif;?>
<a href="<?=h($sourceUrl($source['id'],false))?>">Télécharger</a>
<?php if($isAdmin):?><button type="button" data-source-remove aria-label="Dissocier <?=h($source['name'])?>">Dissocier</button><?php endif;?>
</div></article><?php endforeach;?>
<?php if(!$sources):?><p class="source-empty">Aucune source disponible.</p><?php endif;?>
</section>
</main><?php if($isAdmin):?><script src="pdf-sources.js?v=<?=h(FEUILLET_VERSION)?>" defer></script><?php endif;?></body></html>
