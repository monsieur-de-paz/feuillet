<?php
declare(strict_types=1);

function quick_action_uuid(mixed $id): string {
    if($id===''||$id===null)return '';
    if(!is_string($id)||!preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$id))fail('Identifiant de raccourci invalide.');
    return $id;
}

function quick_actions_validate(mixed $items): array {
    $kinds=['openPage','newPage','openDatabase','newDatabase','newRecord','newForm','tool'];
    if(!is_array($items)||!array_is_list($items)||count($items)>30)fail('La barre latérale accepte jusqu’à 30 raccourcis.');
    $result=[];$seen=[];
    foreach($items as $item){
        if(!is_array($item)||!in_array($item['kind']??null,$kinds,true))fail('Action de raccourci inconnue.');
        $kind=$item['kind'];$id=quick_action_uuid($item['id']??null);
        $label=str_limit($item['label']??'',60);
        if($label===''||!$id||isset($seen[$id]))fail('Nom ou identifiant de raccourci invalide.');
        $seen[$id]=true;
        $target='';$space='';$template='';$title='';$open='current';
        if($kind==='tool'){
            $target=$item['target']??'';
            if(!in_array($target,['clock','wheel','maps'],true))fail('Choisis un outil Feuillet.');
        }elseif(in_array($kind,['openPage','newPage','openDatabase','newRecord','newForm'],true)){
            $target=quick_action_uuid($item['target']??null);
            if($kind!=='newPage'&&$target==='')fail('Choisis une destination.');
        }
        if(in_array($kind,['openPage','newPage'],true)){
            $open=$item['open']??'current';
            if(!in_array($open,['current','tab','side'],true))fail('Mode d’ouverture inconnu.');
        }
        if(in_array($kind,['newPage','newDatabase','newRecord','newForm'],true))$title=str_limit($item['title']??'',160);
        if($kind==='newPage'){
            $space=$target===''?quick_action_uuid($item['space']??null):'';
            $template=$item['template']??'';
            if(!in_array($template,['','tp','cours','projet'],true))$template=quick_action_uuid($template);
        }
        $result[]=['id'=>$id,'label'=>$label,'icon'=>validate_icon($item['icon']??'lucide:zap'),'kind'=>$kind,
            'target'=>$target,'space'=>$space,'showIn'=>quick_action_uuid($item['showIn']??null),
            'template'=>$template,'title'=>$title,'open'=>$open];
    }
    return $result;
}

function sidebar_shortcuts(string $method): never {
    $account=owner()?'owner':(access_session_account()['id']??null);
    if(!$account)fail('Connexion nécessaire.',401);
    $key='sidebar-shortcuts:'.$account;
    $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
    $state=$raw===false?['version'=>0,'items'=>[]]:json_decode($raw,true,32,JSON_THROW_ON_ERROR);
    if($method==='GET')json_out($state);
    $input=json_in();
    if(($input['version']??null)!==$state['version'])fail('Les raccourcis ont changé dans un autre onglet. Recharge la liste.',409,'conflict');
    $next=['version'=>$state['version']+1,'items'=>quick_actions_validate($input['items']??null)];
    if($raw===false){
        try{query('INSERT INTO app_settings (name,value) VALUES (?,?)',[$key,encoded($next)]);}
        catch(PDOException $error){
            if($error->getCode()==='23000')fail('Les raccourcis ont changé dans un autre onglet. Recharge la liste.',409,'conflict');
            throw $error;
        }
    }elseif(query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[encoded($next),$key,$raw])->rowCount()!==1)
        fail('Les raccourcis ont changé dans un autre onglet. Recharge la liste.',409,'conflict');
    json_out($next);
}
