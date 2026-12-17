<?php
declare(strict_types=1);
require_once __DIR__.'/render.php';

/** Cheap polling token; never load or hash private form answers. */
function reader_token(?array $page): string {
    $state=['home'=>reader_is_home(),'home_id'=>public_home_id(),'version'=>FEUILLET_VERSION,'root'=>reader_root_id(),'notebook'=>notebook_settings(),'appearance'=>global_appearance()];
    if(!$page)return hash('sha256',encoded($state));
    $state['page']=$page;$state['ancestors']=array_map(fn($p)=>[$p['id'],$p['title'],$p['version']],reader_ancestors($page));
    $dbs=[];$forms=[];$files=files_in($page['content']);foreach(['cover_id','icon_id'] as $key)if($page[$key]??null)$files[]=$page[$key];if(notebook_settings()['icon_id']??null)$files[]=notebook_settings()['icon_id'];
    $walk=function(array $node)use(&$walk,&$dbs,&$forms){$attrs=$node['attrs']??[];if(($node['type']??'')==='databaseView'&&!empty($attrs['dbId']))$dbs[$attrs['dbId']]=true;if(($node['type']??'')==='formView'&&!empty($attrs['formId']))$forms[$attrs['formId']]=true;foreach($node['content']??[] as $child)$walk($child);};$walk($page['content']);
    $all=page_rows();$visible=[];foreach($all as $row)if(!$row['deleted_at']&&$row['visibility']==='public'&&$row['published']&&ancestors_active($row,$all)&&reader_page_allowed($row['id'])){$p=row_page($row,true);$visible[$p['id']]=[$p['id'],$p['title'],$p['description'],$p['icon'],$p['icon_id'],$p['cover_id'],$p['cover_position'],$p['kind'],$p['source_name'],$p['parent_id'],$p['sort_order'],$p['cover_attribution']??null,$p['icon_attribution']??null];}
    $state['public_page_cards']=$visible;
    $pending=array_keys($dbs);$seen=[];$count=0;
    while($pending&&$count++<64){$id=array_shift($pending);if(isset($seen[$id]))continue;$seen[$id]=true;
        if(!database_public($id)){$state['databases'][$id]=null;continue;}
        $record=database_record($id);$properties=database_properties($id);$state['databases'][$id]=[$record,$properties,query("SELECT COUNT(*) AS n,SUM(version) AS versions,MAX(updated_at) AS updated FROM collection_rows WHERE db_id=? AND visibility='public' AND source_form_id IS NULL",[$id])->fetch()];
        foreach($properties as $p)if($p['type']==='relation'&&!empty($p['config']['target_db_id']))$pending[]=$p['config']['target_db_id'];
    }
    foreach(array_keys($forms) as $id){$record=query('SELECT id,name,is_public,version,fields FROM collection_forms WHERE id=?',[$id])->fetch();$state['forms'][$id]=$record?:null;}
    foreach(array_chunk(array_values(array_unique($files)),200) as $chunk){$marks=implode(',',array_fill(0,count($chunk),'?'));foreach(query('SELECT id,name,attribution FROM files WHERE id IN ('.$marks.') ORDER BY id',$chunk)->fetchAll() as $file)$state['files'][]=$file;}
    return hash('sha256',encoded($state));
}
function render_reader_page(array $page,bool $public=true): string {
    $cover=$page['cover_id']?'<div class="page-cover"><img loading="lazy" decoding="async" fetchpriority="low" style="'.h(cover_image_style($page['cover_position']??null)).'" src="media.php?id='.rawurlencode($page['cover_id']).'" alt=""></div>':'';
    $a=page_appearance($page);$style=($a['width']==='wide'?'max-width:1200px;':'').($a['focus']?'min-height:100vh;':'');
    return $cover.'<main class="reader-page" data-page-key="'.h($page['id']).'" style="'.h($style).'"><div class="page-emoji">'.render_page_icon($page).'</div>'.'<div class="cover-source">'.render_credit($page['cover_attribution']??null).'</div>'.render_credit($page['icon_attribution']??null).'<h1>'.h($page['title']).'</h1>'.($page['description']?'<p class="page-description">'.h($page['description']).'</p>':'').render_document($page['content'],$page['id'],$public).'</main>';
}
function render_reader_empty(bool $unavailable=false): string {
    if($unavailable)return '<main class="reader-page"><h1>Page indisponible</h1><p>Cette page est privée, retirée ou ne fait pas partie de ce partage.</p></main>';
    return '<main class="reader-page reader-empty"><div class="page-emoji">'.render_reader_brand().'</div><h1>'.h(notebook_settings()['title']).'</h1><p>'.h(notebook_settings()['subtitle']).'</p></main>';
}

function render_reader_header_contents(?array $page): string {
    $home=reader_is_home()||empty($_GET['page']);
    $navigation=$page&&!$home?render_reader_breadcrumbs($page):'<nav class="reader-breadcrumbs" aria-label="Fil d’Ariane"><span class="reader-brand">'.render_reader_brand().'</span></nav>';
    $share=$_GET['share']??null;
    $id=$page['slug']??str_limit($_GET['page']??'',190);
    $url='index.php?edit=1';
    if(!$page&&share_path_valid($share))$url.='&share='.rawurlencode($share);
    elseif($id)$url.='&page='.rawurlencode($id);
    if(!empty($_GET['form'])||!empty($_GET['project']))return $navigation.'<div class="reader-header-actions">'.render_reader_theme_toggle().visitor_tools_header().'<a class="reader-edit-link" href="'.h($url).'">'.(admin()?'Modifier':'Connexion').'</a></div>';
    return $navigation.render_reader_actions($page,$url);
}

function render_reader_actions(?array $page,string $editUrl): string {
    $launcher=visitor_launcher_template();
    $themes='';
    foreach(['system'=>'Système','light'=>'Clair','dark'=>'Sombre','oled'=>'Noir OLED','inherit'=>'Thème du carnet'] as $value=>$label){
        $themes.='<button type="button" data-theme-value="'.$value.'" aria-pressed="false">'.h($label).'</button>';
    }
    $search=$page?'<button type="button" class="reader-action-icon" data-reader-search="'.h(reader_root_id()??'').'" aria-label="Rechercher dans cette page et ses sous-pages" aria-haspopup="dialog" aria-expanded="false" title="Rechercher">'.visitor_launcher_icon('search').'</button>':'';
    $theme='<details class="reader-action-theme" data-reader-theme><summary class="reader-action-icon" aria-label="Choisir le thème" title="Choisir le thème">'
        .visitor_launcher_icon('sun').visitor_launcher_icon('moon').'</summary><div class="reader-theme-choices" aria-label="Thème">'.$themes.'</div></details>';
    $tools=$launcher?'<a class="reader-action-icon" href="index.php?tool=visitors" data-visitor-launcher aria-haspopup="dialog" aria-expanded="false" aria-label="Outils" title="Outils">'.visitor_launcher_icon('boxes').'</a>':'';
    $install='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        .'<path d="M12 5h5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-3m5 1h2M3 10h10m-3-3 3 3-3 3"/></svg>';
    $account=admin()?'Modifier la page':'Connexion';
    return '<div class="reader-header-actions reader-command-bar" data-reader-command-bar>'.$search
        .'<button type="button" class="reader-action-icon reader-mobile-toggle" data-reader-mobile aria-controls="reader-toolbar-actions" aria-label="Actions de lecture" aria-expanded="false" title="Actions de lecture">'.visitor_launcher_icon('menu').'</button>'
        .'<div class="reader-toolbar-actions" id="reader-toolbar-actions">'.$theme.$tools
        .'<button type="button" class="reader-action-icon" data-pwa-open aria-haspopup="dialog" aria-label="Installer Feuillet" title="Installer Feuillet">'.$install.'</button>'
        .'<a class="reader-action-icon" href="'.h($editUrl).'" aria-label="'.h($account).'" title="'.h($account).'">'.visitor_launcher_icon(admin()?'pencil':'log-in').'</a>'
        .'</div>'.$launcher.'</div>';
}
