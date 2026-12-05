<?php
declare(strict_types=1);

function page_template_backups(): array {
    return array_map(fn($row)=>json_decode($row['blueprint'],true,90,JSON_THROW_ON_ERROR),query('SELECT blueprint FROM page_templates ORDER BY id')->fetchAll());
}

function import_page_template_backups(mixed $models,array $fileMap,array $pageMap): int {
    if(!is_array($models)||!array_is_list($models)||count($models)>100)fail('Modèles de pages invalides.');
    $file=static function(mixed $id)use($fileMap): string {
        if(!is_string($id)||!isset($fileMap[$id]))fail('Fichier d’un modèle de page manquant.');
        return $fileMap[$id];
    };
    foreach($models as $model){
        if(!is_array($model)||!is_array($model['page']??null)||!is_array($model['pages']??null)||
           !is_array($model['documents']??null)||!is_array($model['files']??null)||!is_array($model['databases']??null)||
           count($model['pages'])>100||count($model['files'])>500)fail('Modèle de page invalide.');
        $root=$model['page']['id']??null;
        $name=str_limit($model['name']??'',90);
        if(!is_string($root)||!preg_match('/\A[a-f0-9-]{36}\z/',$root)||$name===''||isset($model['pages'][$root]))fail('Modèle de page invalide.');
        $keep=array_fill_keys(array_keys($model['pages']),true);$keep[$root]=true;
        $remapDoc=static function(array $doc)use($file,$keep,$pageMap): array {
            backup_document_shape($doc);
            $visit=static function(array $node)use(&$visit,$file,$keep,$pageMap): array {
                if(isset($node['attrs'])&&!is_array($node['attrs']))fail('Attributs de modèle invalides.');
                $attrs=$node['attrs']??[];
                foreach(['fileId','iconId','posterId'] as $key)if(!empty($attrs[$key]))$attrs[$key]=$file($attrs[$key]);
                if(($node['type']??'')==='image'&&!empty($attrs['fileId']))$attrs['src']='media.php?id='.$attrs['fileId'];
                if(is_string($attrs['pageId']??null)&&!isset($keep[$attrs['pageId']]))$attrs['pageId']=$pageMap[$attrs['pageId']]??$attrs['pageId'];
                if(is_array($attrs['pageIds']??null))$attrs['pageIds']=array_map(fn($id)=>is_string($id)&&!isset($keep[$id])?($pageMap[$id]??$id):$id,$attrs['pageIds']);
                if(($node['type']??'')==='mindMap'){
                    foreach($attrs['map']['nodes']??[] as $i=>$idea)foreach($idea['media']??[] as $j=>$item)
                        if(($item['kind']??'')==='file')$attrs['map']['nodes'][$i]['media'][$j]['fileId']=$file($item['fileId']??null);
                }
                if(isset($node['attrs']))$node['attrs']=$attrs;
                foreach($node['content']??[] as $i=>$child)$node['content'][$i]=$visit($child);
                return $node;
            };
            return $visit($doc);
        };
        $remapPage=static function(array $row)use($file): array {
            foreach(['icon_id','cover_id'] as $key)if(!empty($row[$key]))$row[$key]=$file($row[$key]);
            return $row;
        };
        if(!is_array($model['page']['content']??null))fail('Contenu de modèle invalide.');
        $model['page']=$remapPage($model['page']);
        $model['page']['content']=$remapDoc($model['page']['content']);
        foreach($model['pages'] as $id=>$row){
            if(!is_string($id)||!preg_match('/\A[a-f0-9-]{36}\z/',$id)||!is_array($row)||
               ($row['id']??null)!==$id||!is_array($model['documents'][$id]??null))fail('Sous-page de modèle invalide.');
            $model['pages'][$id]=$remapPage($row);
            $model['documents'][$id]=$remapDoc($model['documents'][$id]);
        }
        $model['files']=array_map($file,$model['files']);
        $model['databases']['rows']=[];
        if(!is_array($model['databases']['forms']??null))fail('Formulaires de modèle invalides.');
        foreach($model['databases']['forms'] as $i=>$form){
            if(!is_array($form))fail('Formulaire de modèle invalide.');
            $design=json_decode(is_string($form['config']??null)?$form['config']:'null',true);
            if(!empty($design['coverId'])){
                $design['coverId']=$file($design['coverId']);
                $model['databases']['forms'][$i]['config']=encoded($design);
            }
        }
        $payload=encoded($model);
        if(strlen($payload)>8*1024*1024)fail('Modèle de page trop volumineux.');
        query('INSERT INTO page_templates (id,name,blueprint) VALUES (?,?,?)',[uuid(),$name,$payload]);
    }
    return count($models);
}
