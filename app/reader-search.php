<?php
declare(strict_types=1);
require_once __DIR__.'/database-views.php';
require_once __DIR__.'/workspace-search.php';

function reader_search_files(array $node,array &$bundles): array {
    $files=files_in($node);
    $walk=function(array $item)use(&$walk,&$bundles,&$files): void {
        if(($item['type']??'')==='databaseView'){
            $attrs=$item['attrs']??[];
            $id=str_limit($attrs['dbId']??'',36);
            $view=is_array($attrs['viewConfig']??null)?$attrs['viewConfig']:[];
            if($id!==''&&($view['layout']??'table')==='table'){
                if(!array_key_exists($id,$bundles)){
                    try{$bundles[$id]=database_bundle($id,true);}catch(AppError){$bundles[$id]=null;}
                }
                if($bundle=$bundles[$id]){
                    $hidden=is_array($view['hiddenPropertyIds']??null)?$view['hiddenPropertyIds']:[];
                    $columns=array_column(array_filter($bundle['properties'],fn($property)=>
                        $property['type']==='files'&&!in_array($property['id'],$hidden,true)),'id');
                    foreach(array_slice(database_view_rows($bundle,$view),0,500) as $row){
                        foreach($columns as $column){
                            foreach($row['values'][$column]??[] as $file)$files[]=$file;
                        }
                    }
                }
            }
        }
        foreach($item['content']??[] as $child)$walk($child);
    };
    $walk($node);
    return array_values(array_unique($files));
}

function reader_search_words(array $words,string $text): bool {
    $folded=workspace_search_fold($text);
    foreach($words as $word)if(!str_contains($folded,$word))return false;
    return true;
}

function reader_search(): array {
    $GLOBALS['feuillet_readonly']=true;
    $current=str_limit($_GET['page']??'',190);
    reader_scope_request($current);
    $active=$current!==''?get_page($current,true):public_home_page();
    if(!$active)return ['results'=>[]];

    $term=workspace_search_fold(str_limit($_GET['q']??'',120));
    $words=preg_split('/\s+/',trim($term),-1,PREG_SPLIT_NO_EMPTY)?:[];
    $matches=[];$references=[];$bundles=[];$all=page_rows();
    $branch=reader_published_branch($active['id'],$all);
    // Keep the original root for navigation, and restrict results to this page's subtree.
    foreach($branch as $id=>$_){
        if(!reader_page_allowed($id))continue;
        $row=$all[$id];
        $published=json_decode($row['published'],true);
        if(!is_array($published)||!is_array($published['content']??null))continue;
        $title=$published['title'];
        $description=$published['description']??'';
        $currentPage=$row['id']===$active['id'];
        $url=reader_page_url($published,true);
        $body='';
        if($words){
            $doc=public_doc($published['content']);
            $body=trim(preg_replace('/\s+/u',' ',document_text($doc)));
            $fileIds=reader_search_files($doc,$bundles);
            foreach(['cover_id','icon_id'] as $field)if(!empty($published[$field]))$fileIds[]=$published[$field];
            foreach($fileIds as $file){
                if($currentPage||!isset($references[$file]))$references[$file]=['id'=>$row['id'],'url'=>$url,'title'=>$title,'current'=>$currentPage];
            }
        }
        if(!reader_search_words($words,$title.' '.$description.' '.$body))continue;
        $pos=$words?mb_stripos(workspace_search_fold($body),$words[0]):false;
        $start=$pos===false?0:max(0,$pos-32);
        $snippet=$pos===false?$description:($start?'…':'').mb_substr($body,$start,124);
        if($pos!==false&&mb_strlen($body)>$start+124)$snippet.='…';
        $matches[]=[
            'rank'=>($currentPage?4:0)+($term!==''&&str_contains(workspace_search_fold($title),$term)?2:0),
            'result'=>['type'=>'page','id'=>$row['id'],'page_id'=>$row['id'],'url'=>$url,
                'title'=>$title,'detail'=>($currentPage?'Page actuelle':'Page partagée').($snippet!==''?' · '.mb_substr($snippet,0,155):'')],
        ];
    }
    foreach(array_chunk(array_keys($references),200) as $ids){
        $marks=implode(',',array_fill(0,count($ids),'?'));
        foreach(query('SELECT id,name,mime,description FROM files WHERE id IN ('.$marks.')',$ids) as $file){
            $description=$file['description']??'';
            if(!reader_search_words($words,$file['name'].' '.$description))continue;
            $page=$references[$file['id']];
            $type=explode('/',$file['mime'],2)[0];
            if(!in_array($type,['image','audio','video'],true))$type='file';
            $matches[]=['rank'=>($page['current']?4:0)+(str_contains(workspace_search_fold($file['name']),$term)?3:1),
                'result'=>['type'=>$type,'id'=>$file['id'],'file_id'=>$file['id'],'mime'=>$file['mime'],
                    'page_id'=>$page['id'],'url'=>$page['url'],'title'=>$file['name'],
                    'detail'=>$page['title'].($description!==''?' · '.str_limit(preg_replace('/\s+/u',' ',$description),160):'')]];
        }
    }
    usort($matches,fn($a,$b)=>$b['rank']<=>$a['rank']?:strnatcasecmp($a['result']['title'],$b['result']['title']));
    return ['results'=>array_column(array_slice($matches,0,30),'result')];
}
