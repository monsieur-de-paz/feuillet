<?php
declare(strict_types=1);
require_once __DIR__.'/page-templates.php';

// The applied template creates new, empty collections. Never include the source rows in its preview.
function template_preview_document(array $node,array $model): array {
    $type=$node['type']??'';
    $a=$node['attrs']??[];
    $label=match($type){
        'databaseView'=>'Base de données vide',
        'formView'=>'Formulaire à configurer',
        'gallery'=>'Galerie de pages',
        'pageLink'=>$model['pages'][$a['pageId']??'']['title']??$a['label']??'Sous-page',
        'webVideo'=>'Vidéo'.(!empty($a['title'])?' · '.$a['title']:''),
        'mapBlock'=>'Carte'.(!empty($a['address'])?' · '.$a['address']:''),
        'mindMap'=>$a['map']['title']??'Carte mentale',
        'htmlEmbed'=>'Intégration web',
        'buttonLink','bookmark'=>$a['label']??$a['title']??'Lien',
        'quiz'=>'Quiz',
        default=>null,
    };
    if($label!==null)return [
        'type'=>'callout','attrs'=>['icon'=>'','tone'=>'gray'],
        'content'=>[['type'=>'paragraph','content'=>[['type'=>'text','text'=>$label]]]],
    ];
    if($type==='fileBlock'){
        $file=query('SELECT name FROM files WHERE id=?',[str_limit($a['fileId']??'',36)])->fetchColumn();
        return ['type'=>'paragraph','content'=>[['type'=>'text','text'=>$file?:'Pièce jointe']]];
    }
    if(is_array($node['marks']??null))$node['marks']=array_values(array_filter($node['marks'],fn($mark)=>($mark['type']??'')!=='link'));
    foreach($node['content']??[] as $index=>$child)$node['content'][$index]=template_preview_document($child,$model);
    return $node;
}

function show_page_template_preview(): never {
    header('Cache-Control: private, no-store');
    header('X-Robots-Tag: noindex');
    try{
        need_admin();
        session_write_close();
        [$model,$builtin]=page_template_load(str_limit($_GET['template_preview']??'',36));
        $page=$model['page'];
        $page['title']=$builtin?$page['title']:$model['name'];
        $body=render_document(template_preview_document($page['content'],$model),'',false);
    }catch(AppError $error){
        http_response_code($error->status);
        echo '<!doctype html><meta charset="utf-8"><p>Aperçu du modèle indisponible.</p>';
        exit;
    }
    $appearance=page_appearance($page);
    $mode=$_GET['mode']??null;
    if(in_array($mode,['light','dark','oled'],true)&&$mode!==$appearance['mode']){
        $appearance['mode']=$mode;
        $appearance['background']=$mode==='oled'?'#000000':($mode==='dark'?'#111318':'#FFFFFF');
        $appearance['text']=$mode==='light'?'#37352F':'#F3F4F6';
    }
    $version=h(FEUILLET_VERSION);
    ?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=h($page['title'])?> · Aperçu</title>
<link rel="stylesheet" href="reader.css?v=<?=$version?>">
<link rel="stylesheet" href="callout.css?v=<?=$version?>">
<link rel="stylesheet" href="typefaces.css?v=<?=$version?>">
<link rel="stylesheet" href="presentation.css?v=<?=$version?>">
<link rel="stylesheet" href="emoji-font.css?v=<?=$version?>">
</head><body class="template-preview-page" style="<?=h(appearance_css($appearance))?>" data-theme="<?=h($appearance['mode'])?>">
<?php if(!empty($page['cover_id'])):?><div class="page-cover"><img alt="" src="media.php?id=<?=rawurlencode($page['cover_id'])?>&amp;thumb=640" style="<?=h(cover_image_style($page['cover_position']??null))?>"></div><?php endif;?>
<main class="reader-page">
    <div class="page-emoji"><?=render_page_icon($page)?></div><h1><?=h($page['title'])?></h1>
    <div><?=$body?></div>
</main>
</body></html>
<?php
    exit;
}
