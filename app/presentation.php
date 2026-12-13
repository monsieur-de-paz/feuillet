<?php
declare(strict_types=1);

function presentation_sections(array $doc): array {
    $blocks=$doc['content']??[];
    $headingLevel=static function(array $node): int {
        if(($node['type']??'')==='toggleHeading')$node=$node['content'][0]??[];
        return ($node['type']??'')==='heading' ? (int)($node['attrs']['level']??2) : 7;
    };
    $levels=array_map($headingLevel,$blocks);
    $depth=$levels ? min($levels) : 7;
    $sections=[[]];
    foreach($blocks as $i=>$block){
        if($depth<7&&$levels[$i]===$depth)$sections[]=[];
        if(($block['type']??'')==='toggleHeading'&&$levels[$i]===$depth){
            array_push($sections[array_key_last($sections)],...$block['content']);
        }else $sections[array_key_last($sections)][]=$block;
    }
    return $sections;
}

function show_page_presentation(): never {
    $isEditor=admin();
    $GLOBALS['feuillet_read_admin']=$isEditor;
    $GLOBALS['feuillet_readonly']=true;
    session_write_close();
    header('Cache-Control: private, no-store');
    header('X-Robots-Tag: noindex');
    try{
        if(!$isEditor)reader_scope_request();
        $page=get_page(str_limit($_GET['page']??'',190),!$isEditor);
    }catch(AppError $error){
        http_response_code($error->status);
        echo '<!doctype html><meta charset="utf-8"><title>Présentation indisponible</title><p>Présentation indisponible.</p>';
        exit;
    }
    $appearance=page_appearance($page);
    $style=appearance_css($appearance);
    $sections=presentation_sections($page['content']);
    $version=h(FEUILLET_VERSION);
    ?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=h($page['title'])?> · Présentation</title>
<link rel="icon" data-feuillet-favicon href="<?=h(page_favicon($page))?>">
<link rel="stylesheet" href="reader.css?v=<?=$version?>">
<link rel="stylesheet" href="typefaces.css?v=<?=$version?>">
<link rel="stylesheet" href="file-preview.css?v=<?=$version?>">
<link rel="stylesheet" href="emoji-font.css?v=<?=$version?>">
<link rel="stylesheet" href="mind-map.css?v=<?=$version?>">
<link rel="stylesheet" href="presentation.css?v=<?=$version?>">
<link rel="stylesheet" href="table-pins.css?v=<?=$version?>">
<link rel="stylesheet" href="callout.css?v=<?=$version?>">
<link rel="stylesheet" href="forms.css?v=<?=$version?>">
</head><body style="<?=h($style)?>" data-base-mode="<?=h($appearance['mode'])?>">
<header class="presentation-toolbar">
  <a data-quit href="<?=h($isEditor?'index.php?page='.rawurlencode($page['slug']).'&edit=1':reader_page_url($page))?>">Quitter</a>
  <span data-presentation-title><?=h($page['title'])?></span>
  <div class="presentation-edit-actions">
    <?php if($isEditor):?>
    <button class="presentation-edit-toggle" type="button" aria-expanded="false" aria-controls="presentation-editor" data-edit-url="index.php?page=<?=rawurlencode($page['id'])?>&amp;edit=1">Modifier</button>
    <?php endif;?>
    <button type="button" data-fullscreen>Plein écran</button>
  </div>
</header>
<main class="presentation-stage" aria-label="Présentation">
  <?php foreach($sections as $index=>$blocks):?>
  <section class="presentation-slide" data-slide<?=$index?' hidden':''?>>
    <div class="reader-page" tabindex="-1">
      <?php if(!$index):?><div class="presentation-icon"><?=render_page_icon($page)?></div><h1><?=h($page['title'])?></h1><?php endif;?>
      <?=render_document(['type'=>'doc','content'=>$blocks],$page['id'],!$isEditor)?>
    </div>
  </section>
  <?php endforeach;?>
</main>
<?php if($isEditor):?>
<div id="presentation-editor" class="presentation-edit-frame" data-edit-frame hidden>
  <p data-edit-message role="status" hidden></p>
  <iframe title="Éditeur de la présentation" hidden></iframe>
</div>
<?php endif;?>
<nav class="presentation-controls" aria-label="Navigation dans la présentation">
  <button type="button" data-step="-1" aria-label="Section précédente">←</button>
  <span role="status" data-slide-count>1 / <?=count($sections)?></span>
  <button type="button" data-step="1" aria-label="Section suivante">→</button>
</nav>
<script defer src="theme-colors.js?v=<?=$version?>"></script><script defer src="theme.js?v=<?=$version?>"></script>
<script defer src="table-pins.js?v=<?=$version?>"></script>
<script defer src="presentation.js?v=<?=$version?>"></script><script defer src="video-lazy.js?v=<?=$version?>"></script>
<script defer src="file-preview.js?v=<?=$version?>"></script><script defer src="embed-channel.js?v=<?=$version?>"></script>
<script type="module" src="assets/mind-map-reader.js?v=<?=$version?>"></script>
</body></html>
<?php
    exit;
}
