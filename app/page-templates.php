<?php
declare(strict_types=1);
require_once __DIR__.'/block-copy.php';

function builtin_page_templates(): array {
    $make=static function(string $name,string $description,string $icon,array $sections): array {
        $blocks=[];
        foreach($sections as $heading=>$body){
            $blocks[]=['type'=>'heading','attrs'=>['level'=>2],'content'=>[['type'=>'text','text'=>$heading]]];
            $blocks[]=['type'=>'paragraph','content'=>[['type'=>'text','text'=>$body]]];
        }
        return ['name'=>$name,'description'=>$description,'icon'=>$icon,'page'=>['title'=>$name,'icon'=>$icon,'content'=>['type'=>'doc','content'=>$blocks]]];
    };
    return [
        'tp'=>$make('Travaux pratiques','Objectif, matériel, consignes et travail à rendre.','lucide:flask-conical',[
            'Objectif'=>'Ce que vous allez apprendre ou réaliser.',
            'Matériel'=>'Liste du matériel nécessaire.',
            'Consignes'=>'Décrivez les étapes du travail.',
            'Travail à rendre'=>'Précisez le format attendu et la date de remise.',
        ]),
        'cours'=>$make('Cours','Une page pour transmettre une notion et proposer une activité.','lucide:book-open',[
            'À retenir'=>'Les notions essentielles.',
            'Exemple'=>'Décrivez un exemple concret.',
            'Activité'=>'Ajoutez une question ou une activité.',
        ]),
        'projet'=>$make('Suivi de projet','Objectif, jalons et décisions à retrouver en un coup d’œil.','lucide:clipboard-list',[
            'Objectif'=>'Décrivez le résultat attendu.',
            'Étapes'=>'Listez les prochaines échéances.',
            'Décisions'=>'Consignez ici les décisions prises.',
        ]),
    ];
}

function page_template_catalogue(): array {
    $models=[];
    foreach(builtin_page_templates() as $id=>$model)$models[]=['id'=>$id,'name'=>$model['name'],'description'=>$model['description'],'icon'=>$model['icon'],'builtin'=>true];
    foreach(query("SELECT id,blueprint FROM page_templates ORDER BY name,id")->fetchAll() as $row){
        $model=json_decode($row['blueprint'],true);
        if(!is_array($model)||!isset($model['name'],$model['page']['icon']))continue;
        $models[]=['id'=>$row['id'],'name'=>$model['name'],'icon'=>$model['page']['icon'],'description'=>$model['description'],'builtin'=>false,'created_at'=>$model['created_at']];
    }
    return $models;
}

function page_template_load(string $id): array {
    $builtin=builtin_page_templates()[$id]??null;
    if($builtin!==null)return [$builtin,true];
    $model=json_decode(query('SELECT blueprint FROM page_templates WHERE id=?',[$id])->fetchColumn()?:'null',true);
    if(!is_array($model))fail('Modèle introuvable.',404);
    return [$model,false];
}

function page_template_action(string $action): never {
    if($action==='page_templates')json_out(['templates'=>page_template_catalogue()]);
    $input=json_in();
    if($action==='save_page_template'){
        $page=get_page(str_limit($input['page_id']??'',36));
        $name=str_limit($input['name']??'',90);
        if($name==='')fail('Donne un nom au modèle.');
        $id=uuid();
        $blueprint=(new BlockCopy($page['id'],$page['id']))->blueprint($page);
        $data=encoded(array_merge($blueprint,['name'=>$name,'description'=>str_limit($input['description']??'',180),'created_at'=>now()]));
        if(strlen($data)>8*1024*1024)fail('Ce modèle est trop volumineux.',413);
        if((int)query("SELECT COUNT(*) FROM page_templates")->fetchColumn()>=100)fail('La bibliothèque contient déjà 100 modèles.',409);
        query('INSERT INTO page_templates (id,name,blueprint) VALUES (?,?,?)',[$id,$name,$data]);
        json_out(['templates'=>page_template_catalogue()]);
    }
    $templateId=str_limit($input['template_id']??'',36);
    if($action==='delete_page_template'){
        if(!preg_match('/\A[a-f0-9-]{36}\z/',$templateId))fail('Modèle introuvable.',404);
        query('DELETE FROM page_templates WHERE id=?',[$templateId]);
        json_out(['templates'=>page_template_catalogue()]);
    }
    [$model,$builtin]=page_template_load($templateId);
    $id=str_limit($input['page_id']??'',36);
    $pdo=db();$pdo->beginTransaction();$copy=null;
    try{
        $creating=$action==='create_from_template';
        if($creating){
            $draft=is_array($input['page']??null)?$input['page']:[];
            $draft=array_intersect_key($draft,array_flip(['parent_id','space_id','category_id','title','kind']));
            foreach(['parent_id','space_id','category_id'] as $key){
                if(isset($draft[$key])&&(!is_string($draft[$key])||!preg_match('/\A[a-f0-9-]{36}\z/',$draft[$key])))
                    fail('Destination de modèle invalide.');
            }
            $page=save_page($draft,false);
            $id=$page['id'];
        }else $page=get_page($id);
        if(!$creating&&$page['version']!==($input['version']??null))fail('La page a changé. Recharge-la avant d’appliquer le modèle.',409,'conflict');
        foreach($page['content']['content']??[] as $node)
            if(($node['type']??'')!=='paragraph'||!empty($node['content']))fail('Un modèle s’applique à une page dont le contenu est vide.',409);
        $source=$model['page'];
        $patch=['content'=>$source['content'],'icon'=>$source['icon']];
        if($page['title']==='Sans titre')$patch['title']=$builtin?$source['title']:$model['name'];
        if(!$builtin){
            $copy=new BlockCopy($id,$source['id']);
            $copy->loadBlueprint($model);
            $copy->createFiles();
            $copy->createPages($page);
            $patch['content']=$copy->rewrite($source['content']);
            foreach(['icon_id','cover_id'] as $key)$patch[$key]=$copy->fileMap[$source[$key]??'']??null;
            $patch['cover_position']=$source['cover_position'];
        }
        $result=save_page(array_replace($page,$patch),false);
        if($creating&&$result['parent_id']){
            publish_inherited_children($result['parent_id']);
            $result=get_page($id);
        }
        $pdo->commit();
        json_out(['page'=>$result]);
    }catch(Throwable $error){
        if($pdo->inTransaction())$pdo->rollBack();
        if($copy)foreach($copy->paths as $path)if(is_file($path))unlink($path);
        throw $error;
    }
}
