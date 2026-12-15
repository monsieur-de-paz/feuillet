<?php
declare(strict_types=1);

function visitor_tool_catalog(): array {
    return [
        'clock'=>['title'=>'Horloge géante','description'=>'Projeter l’heure','icon'=>'clock3'],
        'draw'=>['title'=>'Roue du destin','description'=>'Tirer au sort sur cet appareil','icon'=>'disc3'],
        'public-maps'=>['title'=>'Cartes mentales','description'=>'Explorer les cartes publiées','icon'=>'git-fork'],
    ];
}

function visitor_tools_validate(mixed $input): array {
    $input=is_array($input)?$input:[];
    $out=[];
    foreach(visitor_tool_catalog() as $id=>$item){
        $mode=$input[$id]??'off';
        $out[$id]=in_array($mode,['off','link','menu'],true)?$mode:'off';
    }
    $pages=is_array($input['map_pages']??null)?$input['map_pages']:[];
    $out['map_pages']=array_values(array_unique(array_filter(array_slice($pages,0,100),fn($id)=>is_string($id)&&preg_match('/^[0-9a-f-]{36}$/D',$id))));
    return $out;
}

function visitor_tools(): array {
    return visitor_tools_validate(notebook_settings()['visitor_tools']??[]);
}

function visitor_tool_access(string $tool): bool {
    $settings=visitor_tools();
    if($tool==='visitors')return in_array('menu',$settings,true);
    return isset(visitor_tool_catalog()[$tool])&&$settings[$tool]!=='off';
}

function visitor_tools_header(): string {
    $template=visitor_launcher_template();
    if($template==='')return '';
    return '<a class="reader-edit-link" href="index.php?tool=visitors" data-visitor-launcher aria-haspopup="dialog" aria-expanded="false">Outils</a>'.$template;
}

function visitor_launcher_icon(string $icon): string {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="icons.svg#'.h($icon).'"/></svg>';
}

function visitor_launcher_tiles(): string {
    $settings=visitor_tools();$tiles='';
    foreach(visitor_tool_catalog() as $id=>$item){
        if($settings[$id]!=='menu')continue;
        $look=match($id){'draw'=>'wheel','public-maps'=>'maps',default=>$id};
        $tiles.='<a class="tool-tile tool-tile-'.h($look).'" href="index.php?tool='.h($id).'" target="_blank" rel="noopener" aria-label="'.h($item['title'].' (nouvel onglet)').'">'
            .'<span class="tool-tile-icon" aria-hidden="true">'.visitor_launcher_icon($item['icon']).visitor_launcher_icon('arrow-up-right').'</span>'
            .'<strong>'.h($item['title']).'</strong><small>'.h($item['description']).'</small></a>';
    }
    return $tiles===''?'':'<div class="tool-launcher" aria-label="Applications Feuillet">'.$tiles.'</div>';
}

function visitor_launcher_template(): string {
    $tiles=visitor_launcher_tiles();
    if($tiles==='')return '';
    return '<template data-visitor-launcher-template><dialog class="tool-launcher-dialog" aria-label="Outils"><div class="tool-launcher-dialog-body">'
        .'<header class="tool-launcher-dialog-head"><h2>Outils</h2><form method="dialog"><button class="tool-launcher-close" aria-label="Fermer" autofocus>'
        .visitor_launcher_icon('x').'</button></form></header>'.$tiles.'</div></dialog></template>';
}

function visitor_map_pages(): array {
    $selected=visitor_tools()['map_pages'];
    if(!$selected)return [];
    $all=page_rows();
    $pages=[];
    foreach($selected as $id){
        $row=$all[$id]??null;
        if(!$row||$row['deleted_at']||!$row['published']||$row['visibility']!=='public'||!ancestors_active($row,$all))continue;
        $page=row_page($row,true);
        $pages[]=['title'=>$page['title'],'href'=>'index.php?read=1&page='.rawurlencode($id)];
    }
    return $pages;
}

function render_visitor_tools(string $tool): string {
    if($tool==='visitors')return '<main class="utility-workspace"><h1>Outils</h1>'.visitor_launcher_tiles().'</main>';
    $html='<main class="utility-workspace"><h1>Cartes mentales</h1><div class="utility-list">';
    $pages=visitor_map_pages();
    foreach($pages as $page){
        $html.='<a class="utility-card" href="'.h($page['href']).'">'.visitor_launcher_icon('git-fork')
            .'<span><strong>'.h($page['title']).'</strong></span><span aria-hidden="true">↗</span></a>';
    }
    if(!$pages)$html.='<p>Aucune page de carte mentale n’est disponible pour le moment.</p>';
    return $html.'</div></main>';
}
