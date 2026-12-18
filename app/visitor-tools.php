<?php
declare(strict_types=1);

function visitor_tool_catalog(): array {
    return [
        'calendar'=>['title'=>'Calendrier','description'=>'Consulter les événements publiés','icon'=>'calendar-days'],
        'screens'=>['title'=>'Écrans de projection','description'=>'Composer un écran sur cet appareil','icon'=>'layout-dashboard'],
        'clock'=>['title'=>'Horloge géante','description'=>'Projeter l’heure','icon'=>'clock3'],
        'draw'=>['title'=>'Roue du destin','description'=>'Tirer au sort sur cet appareil','icon'=>'disc3'],
        'notes'=>['title'=>'Prise de notes','description'=>'Écrire et télécharger en Markdown','icon'=>'notebook-pen'],
        'public-maps'=>['title'=>'Cartes mentales','description'=>'Créer et exporter une carte','icon'=>'git-fork'],
    ];
}

function visitor_tools_validate(mixed $input): array {
    $input=is_array($input)?$input:[];
    $out=[];
    foreach(visitor_tool_catalog() as $id=>$item){
        $mode=$input[$id]??'off';
        $out[$id]=in_array($mode,['off','link','menu'],true)?$mode:'off';
    }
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
    return $tiles===''?'':'<div class="tool-launcher visitor-tool-grid" aria-label="Applications Feuillet">'.$tiles.'</div>';
}

function visitor_launcher_template(): string {
    $tiles=visitor_launcher_tiles();
    if($tiles==='')return '';
    return '<template data-visitor-launcher-template><dialog class="tool-launcher-dialog visitor-tools-dialog" aria-label="Outils"><div class="tool-launcher-dialog-body">'
        .'<header class="tool-launcher-dialog-head"><h2>Outils</h2><form method="dialog"><button class="tool-launcher-close" aria-label="Fermer les outils" autofocus>'
        .visitor_launcher_icon('x').'</button></form></header>'.$tiles.'</div></dialog></template>';
}

function render_visitor_tools(): string {
    return '<main class="utility-workspace"><h1>Outils</h1>'.visitor_launcher_tiles().'</main>';
}
