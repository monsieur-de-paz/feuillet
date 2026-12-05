<?php
declare(strict_types=1);

function page_comparison_source(string $id,string $source): array {
    if($source==='published')$snapshot=query("SELECT published FROM pages WHERE id=? AND visibility='public'",[$id])->fetchColumn();
    else $snapshot=query('SELECT snapshot FROM revisions WHERE id=? AND page_id=?',[$source,$id])->fetchColumn();
    $page=$snapshot?json_decode($snapshot,true):null;
    if(!$page)fail('Version de référence introuvable.',404);
    return $page;
}

function page_comparison_action(string $action): never {
    $in=$action==='page_comparison'?$_GET:json_in();
    $page=get_page(str_limit($in['id']??'',36));
    $source=str_limit($in['source']??'published',36);
    $reference=page_comparison_source($page['id'],$source);
    $reference=['title'=>$reference['title'],'content'=>$reference['content']];
    $referenceKey=hash('sha256',encoded($reference));
    if($action==='page_comparison'){
        json_out(['current'=>['title'=>$page['title'],'content'=>$page['content'],'version'=>$page['version']],
                  'reference'=>$reference,'referenceKey'=>$referenceKey]);
    }
    if($page['version']!==($in['version']??null)||$referenceKey!==($in['reference_key']??null))fail('Le brouillon a changé. Recharge la comparaison.',409,'conflict');
    if(!empty($in['whole'])){
        $page['title']=$reference['title'];
        $page['content']=$reference['content'];
    }elseif($in['title']??false)$page['title']=$reference['title'];
    else{
        $blocks=$page['content']['content']??[];
        $previous=$reference['content']['content']??[];
        $at=$in['at']??null;$old=$in['old']??null;$remove=$in['remove']??null;
        if(!is_int($at)||$at<0||$at>count($blocks)||!is_bool($remove)||($remove&&!isset($blocks[$at]))||
            ($old!==null&&(!is_int($old)||!isset($previous[$old])))||(!$remove&&$old===null))fail('Modification de bloc invalide.');
        array_splice($blocks,$at,(int)$remove,$old===null?[]:[$previous[$old]]);
        $page['content']['content']=$blocks?:[['type'=>'paragraph']];
    }
    json_out(['page'=>save_page($page,false)]);
}
