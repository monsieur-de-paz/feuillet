<?php
declare(strict_types=1);

function pedagogy_schema(PDO $pdo): void {
    try {
        $pdo->query('SELECT id FROM pedagogy_classes WHERE 1=0');
        return;
    } catch (PDOException) {}
    $mysql=$pdo->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $text=$mysql?'LONGTEXT':'TEXT';
    $suffix=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $pdo->exec("CREATE TABLE IF NOT EXISTS pedagogy_classes (
        id VARCHAR(36) PRIMARY KEY,
        revision INTEGER NOT NULL,
        label VARCHAR(100) NOT NULL,
        school VARCHAR(160) NOT NULL,
        school_year INTEGER NOT NULL,
        program_id VARCHAR(120) NOT NULL,
        plan $text NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL
    )$suffix");
}

function pedagogy_enabled(): bool {
    return query("SELECT value FROM app_settings WHERE name='pedagogy_enabled'")->fetchColumn()==='1';
}

function pedagogy_set_enabled(bool $enabled): void {
    $mysql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $sql=$mysql?'ON DUPLICATE KEY UPDATE value=?':'ON CONFLICT(name) DO UPDATE SET value=?';
    $value=$enabled?'1':'0';
    query('INSERT INTO app_settings (name,value) VALUES (?,?) '.$sql,['pedagogy_enabled',$value,$value]);
}

function pedagogy_catalogue(): array {
    static $programs;
    if($programs!==null)return $programs;
    $data=json_decode(file_get_contents(__DIR__.'/pedagogy-catalogue.json'),true,40,JSON_THROW_ON_ERROR);
    $programs=array_column($data['profiles'],null,'id');
    return $programs;
}

function pedagogy_program_fits(array $program,int $year): bool {
    return $year>=(int)($program['effective_from']??0) && $year<=(int)($program['effective_to']??9999);
}

function pedagogy_program(string $id): array {
    $program=pedagogy_catalogue()[$id]??null;
    if(!$program)fail('Programme introuvable.',404,'not_found');
    return $program;
}

function pedagogy_program_summaries(): array {
    return array_values(array_map(static function(array $program): array {
        $program['competency_count']=array_sum(array_map(fn($section)=>count($section['items']),$program['sections']??[]));
        unset($program['sections']);
        return $program;
    },pedagogy_catalogue()));
}

function pedagogy_id(mixed $id): string {
    if(!is_string($id)||!preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$id))fail('Identifiant invalide.');
    return $id;
}

function pedagogy_list(mixed $value,int $max,string $message): array {
    if(!is_array($value)||!array_is_list($value)||count($value)>$max)fail($message);
    return $value;
}

function pedagogy_custom_sections(mixed $value): array {
    $sectionIds=[];
    $itemIds=[];
    $result=[];
    foreach(pedagogy_list($value,30,'La liste des domaines personnalisés est invalide.') as $section){
        if(!is_array($section))fail('Domaine personnalisé invalide.');
        $id=isset($section['id'])?pedagogy_id($section['id']):uuid();
        $label=str_limit($section['label']??null,180);
        if(isset($sectionIds[$id])||$label==='')fail('Chaque domaine personnalisé doit avoir un titre.');
        $sectionIds[$id]=true;
        $items=[];
        foreach(pedagogy_list($section['items']??[],60,'La liste des compétences personnalisées est invalide.') as $item){
            if(!is_array($item))fail('Compétence personnalisée invalide.');
            $itemId=isset($item['id'])?pedagogy_id($item['id']):uuid();
            $itemLabel=str_limit($item['label']??null,550);
            if(isset($itemIds[$itemId])||$itemLabel==='')fail('Chaque compétence personnalisée doit avoir un intitulé.');
            $itemIds[$itemId]=true;
            $items[]=['id'=>$itemId,'label'=>$itemLabel];
        }
        $result[]=['id'=>$id,'label'=>$label,'items'=>$items];
    }
    return $result;
}

function pedagogy_competencies(array $sections): array {
    $items=[];
    foreach($sections as $section)foreach($section['items']??[] as $item)$items[$item['id']]=$item;
    return $items;
}

function pedagogy_page_rows(): array {
    return array_column(query('SELECT id,parent_id,deleted_at,title,slug,space_id FROM pages ORDER BY title,id')->fetchAll(),null,'id');
}

function pedagogy_pages(): array {
    $rows=pedagogy_page_rows();
    $spaces=array_column(query('SELECT id,name FROM spaces')->fetchAll(),'name','id');
    $pages=[];
    foreach($rows as $row){
        if($row['deleted_at']||!ancestors_active($row,$rows))continue;
        $location=implode(' / ',array_filter([$spaces[$row['space_id']]??'', $rows[$row['parent_id']]['title']??''],static fn($part)=>$part!==''));
        $pages[]=['id'=>$row['id'],'title'=>$row['title'],'slug'=>$row['slug'],'space_id'=>$row['space_id'],'location'=>$location];
    }
    return $pages;
}

function pedagogy_class_from_row(array $row): array {
    $plan=json_decode($row['plan'],true,40,JSON_THROW_ON_ERROR);
    unset($row['plan']);
    $row['revision']=(int)$row['revision'];
    $row['school_year']=(int)$row['school_year'];
    $row['custom_sections']=$plan['custom_sections'];
    $row['sessions']=$plan['sessions'];
    $row['is_progression']=!empty($plan['is_progression']);
    $row['progression_id']=$plan['progression_id']??null;
    $row['progress']=$plan['progress']??[];
    return $row;
}

function pedagogy_records(): array {
    return array_map('pedagogy_class_from_row',query('SELECT * FROM pedagogy_classes ORDER BY school_year DESC,school,label,id')->fetchAll());
}

function pedagogy_classes(): array {
    return array_values(array_filter(pedagogy_records(),fn($record)=>!$record['is_progression']));
}

function pedagogy_progressions(): array {
    return array_values(array_filter(pedagogy_records(),fn($record)=>$record['is_progression']));
}

function pedagogy_get_progression(string $id): array {
    $row=query('SELECT * FROM pedagogy_classes WHERE id=?',[pedagogy_id($id)])->fetch();
    $record=$row?pedagogy_class_from_row($row):null;
    if(!$record||!$record['is_progression'])fail('Progression introuvable.',404,'not_found');
    return $record;
}

function pedagogy_get_class(mixed $id,mixed $revision): array {
    $row=query('SELECT * FROM pedagogy_classes WHERE id=?',[pedagogy_id($id)])->fetch();
    if(!$row)fail('Classe introuvable.',404,'not_found');
    $class=pedagogy_class_from_row($row);
    if(!is_int($revision)||$class['revision']!==$revision)pedagogy_conflict();
    return $class;
}

function pedagogy_conflict(): never {
    fail('La progression a été modifiée ailleurs. Recharge-la avant de continuer.',409,'conflict');
}

function pedagogy_class_details(array $input): array {
    $label=str_limit($input['label']??null,100);
    $year=$input['school_year']??null;
    if($label==='')fail('Donne un nom à cette classe.');
    if(!is_int($year)||$year<1980||$year>2100)fail('Année scolaire invalide.');
    return ['label'=>$label,'school'=>str_limit($input['school']??null,160),'school_year'=>$year];
}

function pedagogy_insert_class(array $class): array {
    $class+=['is_progression'=>false,'progression_id'=>null,'progress'=>[]];
    $class['id']=uuid();
    $class['revision']=1;
    $class['created_at']=$class['updated_at']=now();
    query('INSERT INTO pedagogy_classes (id,revision,label,school,school_year,program_id,plan,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',[
        $class['id'],1,$class['label'],$class['school'],$class['school_year'],$class['program_id'],
        pedagogy_encode_plan($class),$class['created_at'],$class['updated_at'],
    ]);
    return $class;
}

function pedagogy_encode_plan(array $class): string {
    $plan=encoded(array_intersect_key($class,array_flip(['custom_sections','sessions','is_progression','progression_id','progress'])));
    if(strlen($plan)>2*1024*1024)fail('Cette progression est trop volumineuse.',413);
    return $plan;
}

function pedagogy_update_class(array $class): array {
    $class['updated_at']=now();
    $written=query('UPDATE pedagogy_classes SET revision=revision+1,label=?,school=?,school_year=?,program_id=?,plan=?,updated_at=? WHERE id=? AND revision=?',[
        $class['label'],$class['school'],$class['school_year'],$class['program_id'],pedagogy_encode_plan($class),
        $class['updated_at'],$class['id'],$class['revision'],
    ]);
    if($written->rowCount()!==1)pedagogy_conflict();
    ++$class['revision'];
    return $class;
}

function pedagogy_save_class(array $input): array {
    $existing=isset($input['id'])?pedagogy_get_class($input['id'],$input['revision']??null):null;
    $class=array_replace($existing??['custom_sections'=>[],'sessions'=>[]],pedagogy_class_details($input+($existing??[])));
    $class['is_progression']=$existing['is_progression']??(($input['is_progression']??false)===true);
    $class['progression_id']=$existing['progression_id']??null;
    if(!$existing&&isset($input['progression_id'])){
        if($class['is_progression'])fail('Une progression de niveau ne peut pas être rattachée.');
        $class['progression_id']=pedagogy_id($input['progression_id']);
    }
    $progression=$class['progression_id']?pedagogy_get_progression($class['progression_id']):null;
    $programId=str_limit($input['program_id']??$existing['program_id']??$progression['program_id']??null,120);
    if($progression&&($class['school_year']!==$progression['school_year']||$programId!==$progression['program_id']))fail('Le référentiel et l’année doivent correspondre à la progression.');
    $changesProgram=$existing && $existing['program_id']!==$programId;
    $changesYear=$existing && $existing['school_year']!==$class['school_year'];
    if(($changesProgram||$changesYear)&&($existing['sessions']||$existing['is_progression']))fail('Duplique la progression pour changer d’année scolaire ou de programme.');
    if(!$existing||$changesProgram||$changesYear){
        $program=pedagogy_program($programId);
        if(!pedagogy_program_fits($program,$class['school_year']))fail('Ce programme ne s’applique pas à cette année scolaire. Choisis l’édition correspondante.');
    }
    $class['program_id']=$programId;
    if(array_key_exists('custom_sections',$input)){
        $custom=pedagogy_custom_sections($input['custom_sections']);
        $removed=array_diff_key(pedagogy_competencies($class['custom_sections']),pedagogy_competencies($custom));
        $sessions=$class['sessions'];
        if($removed&&$class['is_progression']){
            foreach(pedagogy_classes() as $linked)if($linked['progression_id']===$class['id'])array_push($sessions,...$linked['sessions']);
        }
        if($removed)foreach($sessions as $session){
            if(array_intersect_key($removed,array_fill_keys($session['competency_ids'],true)))fail('Retire les liens de cette compétence dans les séances avant de la supprimer.',409,'competency_in_use');
        }
        $class['custom_sections']=$custom;
    }
    return $existing?pedagogy_update_class($class):pedagogy_insert_class($class);
}

function pedagogy_duplicate_class(array $input): array {
    $source=pedagogy_get_class($input['id']??null,$input['revision']??null);
    $class=array_replace($source,pedagogy_class_details($input+['school'=>$source['school']]));
    if($source['progression_id']){
        $plan=pedagogy_get_progression($source['progression_id']);
        if($class['school_year']!==$source['school_year']){
            $class['sessions']=array_merge($plan['sessions'],$class['sessions']);
            $class['custom_sections']=pedagogy_union_sections($plan['custom_sections'],$class['custom_sections']);
            $class['progression_id']=null;
        }
        $class['progress']=[];
    }
    $program=pedagogy_catalogue()[$source['program_id']]??null;
    $yearChanged=$class['school_year']!==$source['school_year'];
    $removedLinks=0;
    $removedDates=0;
    if($yearChanged&&$program&&!pedagogy_program_fits($program,$class['school_year'])){
        $editions=array_values(array_filter(pedagogy_catalogue(),fn($candidate)=>
            $candidate['track']===$program['track']&&$candidate['subject']===$program['subject']&&
            $candidate['level']===$program['level']&&pedagogy_program_fits($candidate,$class['school_year'])
        ));
        usort($editions,fn($a,$b)=>($b['effective_from']??0)<=>($a['effective_from']??0));
        if(!$editions)fail('Aucune édition de ce programme n’est disponible pour l’année choisie.');
        $program=$editions[0];
        $class['program_id']=$program['id'];
    }
    $known=pedagogy_competencies($program['sections']??[])+pedagogy_competencies($class['custom_sections']);
    foreach($class['sessions'] as &$session){
        $session['id']=uuid();
        $session['status']='planned';
        $session['completed_at']=null;
        if($yearChanged&&$session['date']!==null){
            $session['date']=null;
            ++$removedDates;
        }
        if($class['program_id']!==$source['program_id']){
            $matched=array_values(array_intersect($session['competency_ids'],array_keys($known)));
            $removedLinks+=count($session['competency_ids'])-count($matched);
            $session['competency_ids']=$matched;
        }
    }
    unset($session);
    return ['class'=>pedagogy_insert_class($class),'program_changed'=>$class['program_id']!==$source['program_id'],
        'removed_competency_links'=>$removedLinks,'cleared_dates'=>$removedDates];
}

function pedagogy_date(mixed $date,string $message='Date de séance invalide.'): ?string {
    if($date===null||$date==='')return null;
    if(!is_string($date)||!preg_match('/\A(\d{4})-(\d{2})-(\d{2})\z/',$date,$matches)||!checkdate((int)$matches[2],(int)$matches[3],(int)$matches[1]))fail($message);
    return $date;
}

function pedagogy_session_fields(array $input,?array $existing): array {
    $title=str_limit($input['title']??$existing['title']??null,180);
    $status=$input['status']??$existing['status']??'planned';
    if($title==='')fail('Donne un titre à cette séance.');
    if(!in_array($status,['planned','in_progress','completed','revisit'],true))fail('État de séance invalide.');
    $date=pedagogy_date(array_key_exists('date',$input)?$input['date']:($existing['date']??null));
    return ['id'=>$existing['id']??uuid(),'title'=>$title,'date'=>$date,'notes'=>str_limit($input['notes']??$existing['notes']??null,5000),
        'status'=>$status,'completed_at'=>$status==='completed'?($existing['completed_at']??now()):null];
}

function pedagogy_union_sections(array $common,array $local): array {
    $known=pedagogy_competencies($common);
    foreach($local as $section){
        $section['items']=array_values(array_filter($section['items'],fn($item)=>!isset($known[$item['id']])));
        if(!$section['items'])continue;
        if(in_array($section['id'],array_column($common,'id'),true))$section['id']=uuid();
        $common[]=$section;
    }
    return $common;
}

function pedagogy_follow_session(array $base,array $patch,array $previous): array {
    $status=$patch['status']??$previous['status']??'planned';
    if(!in_array($status,['planned','in_progress','completed','revisit'],true))fail('État de séance invalide.');
    $follow=['status'=>$status,'completed_at'=>$status==='completed'?($previous['completed_at']??now()):null];
    foreach(['date','notes'] as $field){
        if(!array_key_exists($field,$patch)&&!array_key_exists($field,$previous))continue;
        $value=array_key_exists($field,$patch)?$patch[$field]:$previous[$field];
        $value=$field==='date'?pedagogy_date($value):str_limit($value,5000);
        if($value!==$base[$field])$follow[$field]=$value;
    }
    return $follow;
}

function pedagogy_attach_class(array $input): array {
    $class=pedagogy_get_class($input['class_id']??null,$input['revision']??null);
    if($class['is_progression']||$class['progression_id'])fail('Ce suivi est déjà rattaché à une progression.');
    $level=pedagogy_get_progression(pedagogy_id($input['progression_id']??null));
    if($level['school_year']!==$class['school_year']||$level['program_id']!==$class['program_id'])fail('Choisis une classe du même référentiel et de la même année.');
    if(count($level['sessions'])+count($class['sessions'])>400)fail('Ce suivi dépasse la limite de 400 séances.');
    $class['progression_id']=$level['id'];
    return pedagogy_update_class($class);
}

function pedagogy_promote_class(array $input): array {
    $class=pedagogy_get_class($input['id']??null,$input['revision']??null);
    if($class['is_progression']||$class['progression_id'])fail('Ce suivi appartient déjà à une progression.');
    $label=str_limit($input['label']??null,100);
    if($label==='')fail('Donne un nom à la progression.');
    $level=array_replace($class,['label'=>$label,'school'=>'','is_progression'=>true]);
    $class['progress']=[];
    foreach($level['sessions'] as &$session){
        if($session['status']!=='planned'){
            $class['progress'][$session['id']]=array_intersect_key($session,['status'=>true,'completed_at'=>true]);
        }
        $session['status']='planned';
        $session['completed_at']=null;
    }
    unset($session);
    $level=pedagogy_insert_class($level);
    $class['progression_id']=$level['id'];
    $class['sessions']=[];
    $class['custom_sections']=[];
    $class=pedagogy_update_class($class);
    return ['progression'=>$level,'class'=>$class];
}

function pedagogy_unlink_class(array $input): array {
    $class=pedagogy_get_class($input['id']??null,$input['revision']??null);
    if(!$class['progression_id'])fail('Cette classe a déjà un suivi indépendant.');
    $level=pedagogy_get_progression($class['progression_id']);
    if(count($level['sessions'])+count($class['sessions'])>400)fail('Ce suivi contient trop de séances pour être dissocié.');
    foreach($level['sessions'] as $session){
        $class['sessions'][]=array_replace($session,$class['progress'][$session['id']]??[]);
    }
    $class['custom_sections']=pedagogy_union_sections($level['custom_sections'],$class['custom_sections']);
    $class['progression_id']=null;
    $class['progress']=[];
    return pedagogy_update_class($class);
}

function pedagogy_save_session(array $input): array {
    $class=pedagogy_get_class($input['class_id']??null,$input['revision']??null);
    if(!is_array($input['session']??null))fail('Séance invalide.');
    $patch=$input['session'];
    $id=isset($patch['id'])?pedagogy_id($patch['id']):null;
    $progression=$class['progression_id']?pedagogy_get_progression($class['progression_id']):null;
    if($progression&&$id!==null){
        $shared=array_column($progression['sessions'],null,'id')[$id]??null;
        if($shared){
            $follow=pedagogy_follow_session($shared,$patch,$class['progress'][$id]??[]);
            if($follow===['status'=>'planned','completed_at'=>null])unset($class['progress'][$id]);
            else $class['progress'][$id]=$follow;
            return pedagogy_update_class($class);
        }
    }
    if($class['is_progression'])$patch['status']='planned';
    $sesIndex=$id===null?false:array_search($id,array_column($class['sessions'],'id'),true);
    if($id!==null&&$sesIndex===false)fail('Séance introuvable.',404,'not_found');
    if($sesIndex===false&&count($class['sessions'])+count($progression['sessions']??[])>=400)fail('Cette classe contient déjà 400 séances.');
    if($sesIndex===false&&$class['is_progression']){
        foreach(pedagogy_classes() as $linked)
            if($linked['progression_id']===$class['id']&&count($linked['sessions'])+count($class['sessions'])>=400)
                fail('Une classe rattachée a atteint la limite de 400 séances.');
    }
    $old=$sesIndex===false?null:$class['sessions'][$sesIndex];
    $session=pedagogy_session_fields($patch,$old);
    $session['page_ids']=$old['page_ids']??[];
    if(array_key_exists('page_ids',$patch)){
        $newPages=pedagogy_list($patch['page_ids'],40,'La liste des liens de pages est invalide.');
        $rows=pedagogy_page_rows();
        foreach($newPages as $id){
            $id=pedagogy_id($id);
            if(in_array($id,$session['page_ids'],true))continue;
            $row=$rows[$id]??null;
            if(!$row||$row['deleted_at']||!ancestors_active($row,$rows))fail('Une des pages liées est introuvable.',404,'not_found');
        }
        $session['page_ids']=array_values(array_unique($newPages));
    }
    $session['competency_ids']=$old['competency_ids']??[];
    if(array_key_exists('competency_ids',$patch)){
        $program=pedagogy_catalogue()[$class['program_id']]??[];
        $items=pedagogy_competencies($program['sections']??[])+pedagogy_competencies($class['custom_sections'])+pedagogy_competencies($progression['custom_sections']??[]);
        $competencies=pedagogy_list($patch['competency_ids'],200,'La liste des compétences de la séance est invalide.');
        foreach($competencies as $id){
            if(!is_string($id)||(!isset($items[$id])&&!in_array($id,$session['competency_ids'],true)))fail('Une compétence est absente du programme de cette classe.');
        }
        $session['competency_ids']=array_values(array_unique($competencies));
    }
    if($sesIndex===false)$class['sessions'][]=$session;
    else $class['sessions'][$sesIndex]=$session;
    return pedagogy_update_class($class);
}

function pedagogy_delete_session(array $input): array {
    $class=pedagogy_get_class($input['class_id']??null,$input['revision']??null);
    $id=pedagogy_id($input['id']??null);
    $index=array_search($id,array_column($class['sessions'],'id'),true);
    if($index===false)fail('Séance introuvable.',404,'not_found');
    if($class['is_progression']){
        foreach(pedagogy_classes() as $linked){
            if($linked['progression_id']===$class['id']&&isset($linked['progress'][$id]))fail('Une classe a déjà renseigné cette séance. Efface son suivi par classe ou dissocie la classe pour conserver son historique.',409,'lesson_in_use');
        }
    }
    array_splice($class['sessions'],$index,1);
    return pedagogy_update_class($class);
}

function pedagogy_delete_class(array $input): string {
    $class=pedagogy_get_class($input['id']??null,$input['revision']??null);
    if($class['is_progression']&&in_array($class['id'],array_column(pedagogy_classes(),'progression_id'),true))
        fail('Dissocie les classes depuis leur suivi avant de supprimer la progression.',409,'progression_in_use');
    $deleted=query('DELETE FROM pedagogy_classes WHERE id=? AND revision=?',[$class['id'],$class['revision']]);
    if($deleted->rowCount()!==1)pedagogy_conflict();
    return $class['id'];
}

function pedagogy_page_competencies(string $pageId): array {
    $rows=pedagogy_page_rows();
    $page=$rows[$pageId]??null;
    if(!$page||$page['deleted_at']||!ancestors_active($page,$rows))fail('Page introuvable.',404,'not_found');
    $found=[];
    $records=pedagogy_records();
    $indexed=array_column($records,null,'id');
    foreach($records as $class){
        $ids=[];
        foreach($class['sessions'] as $session){
            if(in_array($pageId,$session['page_ids'],true))foreach($session['competency_ids'] as $id)$ids[$id]=true;
        }
        if(!$ids)continue;
        $program=pedagogy_catalogue()[$class['program_id']]??[];
        $official=pedagogy_competencies($program['sections']??[]);
        $items=$official+pedagogy_competencies($class['custom_sections'])+pedagogy_competencies($indexed[$class['progression_id']]['custom_sections']??[]);
        foreach(array_intersect_key($items,$ids) as $id=>$item){
            $label=$item['label'];
            $found[$class['program_id'].'/'.$id.'/'.$label]=['id'=>$id,'label'=>$label,'program_id'=>$class['program_id'],
                'source_url'=>isset($official[$id])?($program['source_url']??''):'',
                'source_label'=>isset($official[$id])?($program['source_label']??''):''];
        }
    }
    return array_values($found);
}

function pedagogy_backup(): array {
    return ['enabled'=>pedagogy_enabled(),'classes'=>pedagogy_classes(),'progressions'=>pedagogy_progressions()];
}

function pedagogy_restore(mixed $archive,array $pageMap,bool $applySettings,?array &$classMap=null): int {
    if($archive===null)return 0;
    if(!is_array($archive)||!is_bool($archive['enabled']??null))fail('Sauvegarde du module pédagogique invalide.');
    $classes=pedagogy_list($archive['classes']??null,5000,'Liste de classes invalide.');
    $plans=pedagogy_list($archive['progressions']??[],5000,'Liste de progressions invalide.');
    $planMap=[];
    foreach(array_merge(array_map(fn($record)=>[$record,true],$plans),array_map(fn($record)=>[$record,false],$classes)) as [$record,$shared]){
        if(!is_array($record))fail('Classe du module pédagogique invalide.');
        $class=pedagogy_class_details($record);
        $programId=$record['program_id']??null;
        if(!is_string($programId)||!preg_match('/\A[a-z0-9][a-z0-9_-]{0,119}\z/',$programId))fail('Programme archivé invalide.');
        $class['program_id']=$programId;
        $class['custom_sections']=pedagogy_custom_sections($record['custom_sections']??[]);
        $class['is_progression']=$shared;
        $class['progression_id']=null;
        $class['progress']=[];
        if(!$shared&&isset($record['progression_id'])){
            $parent=pedagogy_id($record['progression_id']);
            $level=$planMap[$parent]??null;
            if(!$level||$level['program_id']!==$class['program_id']||$level['school_year']!==$class['school_year'])fail('Progression de niveau introuvable dans la sauvegarde.');
            $class['progression_id']=$level['id'];
            $references=array_column($level['sessions'],null,'id');
            $tracked=$record['progress']??[];
            if(!is_array($tracked)||count($tracked)>400)fail('Suivi de classe archivé invalide.');
            foreach($tracked as $sessionId=>$follow){
                if(!is_array($follow)||!isset($references[pedagogy_id($sessionId)]))fail('Séance de suivi archivée invalide.');
                $stamp=$follow['completed_at']??null;
                if($stamp!==null&&(!is_string($stamp)||!preg_match('/\A\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\dZ\z/',$stamp)))fail('Date de réalisation invalide.');
                if($stamp!==null)pedagogy_date(substr($stamp,0,10),'Date de réalisation invalide.');
                $class['progress'][$sessionId]=pedagogy_follow_session($references[$sessionId],$follow,$follow);
            }
        }
        $class['sessions']=[];
        foreach(pedagogy_list($record['sessions']??null,400,'Liste de séances invalide.') as $saved){
            if(!is_array($saved))fail('Séance du module pédagogique invalide.');
            $session=pedagogy_session_fields($saved,null);
            if($shared){
                $session['id']=pedagogy_id($saved['id']??null);
                $session['status']='planned';
            }
            $timestamp=$saved['completed_at']??null;
            if($timestamp!==null&&(!is_string($timestamp)||!preg_match('/\A\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\dZ\z/',$timestamp)))fail('Date de réalisation invalide.');
            if($timestamp!==null)pedagogy_date(substr($timestamp,0,10),'Date de réalisation invalide.');
            $session['completed_at']=$session['status']==='completed'?$timestamp:null;
            $session['page_ids']=[];
            foreach(pedagogy_list($saved['page_ids']??[],40,'Liens de pages invalides.') as $page){
                $id=pedagogy_id($page);
                if(isset($pageMap[$id]))$session['page_ids'][]=$pageMap[$id];
            }
            $session['page_ids']=array_values(array_unique($session['page_ids']));
            $competencies=pedagogy_list($saved['competency_ids']??[],200,'Liste de compétences invalide.');
            foreach($competencies as $id)if(!is_string($id)||!preg_match('/\A[a-zA-Z0-9_.:-]{1,120}\z/',$id))fail('Compétence archivée invalide.');
            $session['competency_ids']=array_values(array_unique($competencies));
            $class['sessions'][]=$session;
        }
        if($shared){
            $original=pedagogy_id($record['id']??null);
            if(isset($planMap[$original]))fail('Progression en double dans la sauvegarde.');
            $planMap[$original]=pedagogy_insert_class($class);
        }else {
            $restored=pedagogy_insert_class($class);
            if($classMap!==null&&is_string($record['id']??null))$classMap[$record['id']]=$restored['id'];
        }
    }
    if($applySettings)pedagogy_set_enabled($archive['enabled']);
    return count($classes);
}

function pedagogy_dispatch(string $action,string $method): never {
    need_admin();
    header('Cache-Control: private, no-store');
    $writes=['pedagogy_toggle','pedagogy_save_class','pedagogy_duplicate_class','pedagogy_delete_class','pedagogy_save_session','pedagogy_delete_session','pedagogy_attach_class','pedagogy_promote_class','pedagogy_unlink_class'];
    $reads=['pedagogy_status','pedagogy_workspace','pedagogy_program','pedagogy_page'];
    $write=in_array($action,$writes,true);
    if(!$write&&!in_array($action,$reads,true))fail('Action inconnue.',404);
    if($method!==($write?'POST':'GET'))fail('Méthode non autorisée.',405);
    if($write)csrf();
    session_write_close();
    $enabled=pedagogy_enabled();
    if($action==='pedagogy_status')json_out(['enabled'=>$enabled]);
    if($action==='pedagogy_toggle'){
        $value=json_in()['enabled']??null;
        if(!is_bool($value))fail('Réglage invalide.');
        pedagogy_set_enabled($value);
        json_out(['enabled'=>$value]);
    }
    if($action==='pedagogy_workspace'){
        $records=$enabled?pedagogy_records():[];
        json_out(['enabled'=>$enabled,
            'classes'=>array_values(array_filter($records,fn($record)=>!$record['is_progression'])),
            'progressions'=>array_values(array_filter($records,fn($record)=>$record['is_progression'])),
            'programs'=>$enabled?pedagogy_program_summaries():[],'pages'=>$enabled?pedagogy_pages():[]]);
    }
    if($action==='pedagogy_page')json_out(['enabled'=>$enabled,'competencies'=>$enabled?pedagogy_page_competencies(pedagogy_id($_GET['id']??null)):[]]);
    if(!$enabled)fail('Active le module pédagogique pour continuer.',409,'pedagogy_disabled');
    if($action==='pedagogy_program')json_out(['program'=>pedagogy_program(str_limit($_GET['id']??null,120))]);
    $input=json_in();
    $pdo=db();
    $pdo->beginTransaction();
    try {
        // Lock the module setting before validating links across separate plan records.
        query("UPDATE app_settings SET value=value WHERE name='pedagogy_enabled'");
        if(!pedagogy_enabled())fail('Active le module pédagogique pour continuer.',409,'pedagogy_disabled');
        $result=match($action){
            'pedagogy_attach_class'=>['class'=>pedagogy_attach_class($input)],
            'pedagogy_promote_class'=>pedagogy_promote_class($input),
            'pedagogy_unlink_class'=>['class'=>pedagogy_unlink_class($input)],
            'pedagogy_save_class'=>['class'=>pedagogy_save_class($input)],
            'pedagogy_duplicate_class'=>pedagogy_duplicate_class($input),
            'pedagogy_delete_class'=>['id'=>pedagogy_delete_class($input)],
            'pedagogy_save_session'=>['class'=>pedagogy_save_session($input)],
            'pedagogy_delete_session'=>['class'=>pedagogy_delete_session($input)],
            default=>fail('Action inconnue.',404),
        };
        $pdo->commit();
    } catch (Throwable $error) {
        if($pdo->inTransaction())$pdo->rollBack();
        throw $error;
    }
    json_out($result);
}
