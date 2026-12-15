<?php
declare(strict_types=1);

function visitor_tool_catalog(): array {
    return [
        'clock'=>['title'=>'Horloge géante','description'=>'Projeter l’heure et personnaliser son affichage.','icon'=>'clock-3'],
        'draw'=>['title'=>'Roue du destin','description'=>'Saisir une liste et tirer au sort sur cet appareil.','icon'=>'disc-3'],
        'public-maps'=>['title'=>'Cartes mentales','description'=>'Explorer les cartes des pages sélectionnées.','icon'=>'git-fork'],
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
    if(!visitor_tool_access('visitors'))return '';
    return '<a class="reader-edit-link" href="index.php?tool=visitors">Outils</a>';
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
    $maps=$tool==='public-maps';
    $items=$maps?visitor_map_pages():[];
    if(!$maps){
        $settings=visitor_tools();
        foreach(visitor_tool_catalog() as $id=>$item){
            if($settings[$id]==='menu')$items[]=$item+['href'=>'index.php?tool='.$id];
        }
    }
    $html='<main class="utility-workspace"><h1>'.($maps?'Cartes mentales':'Outils').'</h1><div class="utility-list">';
    foreach($items as $item){
        $icon=$item['icon']??'git-fork';
        $html.='<a class="utility-card" href="'.h($item['href']).'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><use href="icons.svg#'.h($icon).'"/></svg><span><strong>'.h($item['title']).'</strong>'.(isset($item['description'])?'<small>'.h($item['description']).'</small>':'').'</span><span aria-hidden="true">↗</span></a>';
    }
    if(!$items)$html.='<p>Aucune page de carte mentale n’est disponible pour le moment.</p>';
    return $html.'</div></main>';
}
