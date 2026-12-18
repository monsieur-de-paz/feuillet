<?php
declare(strict_types=1);
require_once __DIR__.'/calendar-recurrence.php';

const CALENDAR_EVENT_PREFIX='calendar-event:';
const CALENDAR_TYPE_PREFIX='calendar-type:';

function calendar_default_types(): array {
    $defaults=['event'=>['Événement','#638ddb'],'assessment'=>['Évaluation','#da667c'],
        'deadline'=>['Échéance','#e18b46'],'lesson'=>['Cours','#37a98d'],
        'meeting'=>['Réunion','#a07be0'],'holiday'=>['Congés','#c2aa54']];
    $types=[];
    foreach($defaults as $id=>[$label,$color])$types[$id]=['id'=>$id,'label'=>$label,'color'=>$color,'revision'=>0];
    return $types;
}

function calendar_types(): array {
    $types=calendar_default_types();
    foreach(query("SELECT value FROM app_settings WHERE name LIKE 'calendar-type:%' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN) as $raw){
        $type=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
        $types[$type['id']]=$type;
    }
    return $types;
}

function calendar_type_data(array $input): array {
    $label=str_limit($input['label']??'',60);
    $color=$input['color']??null;
    if($label===''||!is_string($color)||!preg_match('/\A#[a-fA-F0-9]{6}\z/',$color))fail('Indique un nom et une couleur valides.');
    return ['label'=>$label,'color'=>strtolower($color)];
}

function calendar_save_type(array $input): array {
    $types=calendar_types();
    $id=$input['id']??uuid();
    if(!is_string($id))fail('Type d’événement invalide.');
    if(isset($input['id'])&&!isset($types[$id]))fail('Type d’événement introuvable.',404,'not_found');
    $previous=$types[$id]??null;
    if($previous&&($input['revision']??null)!==$previous['revision'])fail('Ce type a changé dans un autre onglet.',409,'conflict');
    $type=calendar_type_data($input)+['id'=>$id,'revision'=>($previous['revision']??0)+1];
    $key=CALENDAR_TYPE_PREFIX.$id;
    $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
    if($raw!==false){
        $stored=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
        if(($input['revision']??null)!==$stored['revision']||query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[encoded($type),$key,$raw])->rowCount()!==1)fail('Ce type a changé dans un autre onglet.',409,'conflict');
    }else{
        try{query('INSERT INTO app_settings(name,value) VALUES (?,?)',[$key,encoded($type)]);}
        catch(PDOException $e){if((string)$e->getCode()==='23000')fail('Ce type a changé dans un autre onglet.',409,'conflict');throw $e;}
    }
    return $type;
}

function calendar_id(mixed $id): string {
    if(!is_string($id)||!preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$id))fail('Identifiant d’événement invalide.');
    return $id;
}

function calendar_date(mixed $value,bool $allDay): string {
    $format=$allDay?'Y-m-d':'Y-m-d\TH:i:s\Z';
    if(!is_string($value)||strlen($value)!==($allDay?10:20))fail('Date invalide.');
    $date=DateTimeImmutable::createFromFormat('!'.$format,$value,new DateTimeZone('UTC'));
    if(!$date||$date->format($format)!==$value||(int)$date->format('Y')<1)fail('Date invalide.');
    return $value;
}

function calendar_relation_ids(mixed $value): array {
    if(!is_array($value)||!array_is_list($value)||count($value)>100)fail('Liste de ressources invalide.');
    return array_values(array_unique(array_map('calendar_id',$value)));
}

function calendar_event_data(array $input,?array $old=null,bool $restore=false): array {
    $title=str_limit($input['title']??'',180);
    if($title==='')fail('Indique le titre de l’événement.');
    $allDay=($input['allDay']??false)===true;
    $start=calendar_date($input['start']??null,$allDay);
    $end=calendar_date($input['end']??null,$allDay);
    if(strcmp($end,$start)<=0)fail('La fin doit être après le début.');
    $kind=$input['kind']??'event';
    if(!is_string($kind)||!isset(calendar_types()[$kind]))fail('Type d’événement invalide.');
    $pageIds=calendar_relation_ids($input['pageIds']??[]);
    $classIds=calendar_relation_ids($input['classIds']??[]);
    $fileIds=calendar_relation_ids($input['fileIds']??[]);
    if(!$restore){
        $newPages=array_diff($pageIds,$old['pageIds']??[]);
        $all=$newPages?page_rows():[];
        foreach($newPages as $id){
            if(!isset($all[$id])||$all[$id]['deleted_at']||!ancestors_active($all[$id],$all))fail('Page associée introuvable.');
        }
        if(!pedagogy_enabled())$classIds=$old['classIds']??[];
        elseif(array_diff($classIds,$old['classIds']??[],array_column(pedagogy_classes(),'id')))fail('Classe associée introuvable.');
        foreach(array_diff($fileIds,$old['fileIds']??[]) as $id){
            if(!query('SELECT id FROM files WHERE id=?',[$id])->fetchColumn())fail('Fichier associé introuvable.');
        }
    }
    $links=$input['links']??[];
    if(!is_array($links)||!array_is_list($links)||count($links)>30)fail('Liste de liens invalide.');
    $validLinks=[];
    foreach($links as $link){
        if(!is_array($link))fail('Lien invalide.');
        $url=safe_url($link['url']??'');
        if($url===''||strlen($url)>2000||!preg_match('~^https?://~i',$url)||!parse_url($url,PHP_URL_HOST))fail('Indique une adresse web HTTP ou HTTPS valide.');
        $validLinks[]=['label'=>str_limit($link['label']??'',160),'url'=>$url];
    }
    $event=['title'=>$title,'allDay'=>$allDay,'start'=>$start,'end'=>$end,'kind'=>$kind,
        'location'=>str_limit($input['location']??'',240),'description'=>str_limit($input['description']??'',4000),
        'public'=>($input['public']??false)===true,'pageIds'=>$pageIds,'classIds'=>$classIds,'fileIds'=>$fileIds,'links'=>$validLinks];
    $event['recurrence']=calendar_recurrence_data(array_key_exists('recurrence',$input)?$input['recurrence']:($old['recurrence']??null),$event);
    $event['excluded']=calendar_exclusions($restore?($input['excluded']??[]):($old['excluded']??[]),$event);
    return $event;
}

function calendar_events(bool $publicOnly=false): array {
    $rows=query("SELECT value FROM app_settings WHERE name LIKE 'calendar-event:%'")->fetchAll(PDO::FETCH_COLUMN);
    $events=[];
    foreach($rows as $raw){
        $event=json_decode($raw,true,32,JSON_THROW_ON_ERROR)+['pageIds'=>[],'classIds'=>[],'fileIds'=>[],'links'=>[],'recurrence'=>null,'excluded'=>[]];
        if(!$publicOnly||$event['public'])$events[]=$event;
    }
    usort($events,static fn($a,$b)=>strcmp($a['start'],$b['start'])?:strcmp($a['title'],$b['title']));
    return $events;
}

function calendar_subscription(): ?array {
    $raw=query("SELECT value FROM app_settings WHERE name='calendar-subscription'")->fetchColumn();
    return $raw===false?null:json_decode($raw,true,16,JSON_THROW_ON_ERROR);
}

function calendar_restore(mixed $records,mixed $types=[],array $pageMap=[],array $fileMap=[],array $classMap=[]): void {
    if(!is_array($records)||!array_is_list($records))fail('Calendrier de sauvegarde invalide.');
    if(!is_array($types)||!array_is_list($types))fail('Types d’événements de sauvegarde invalides.');
    $typeMap=[];$current=calendar_types();
    foreach($types as $type){
        if(!is_array($type)||!is_string($type['id']??null))fail('Type d’événement de sauvegarde invalide.');
        $data=calendar_type_data($type);$id=$type['id'];$existing=$current[$id]??null;
        if($existing&&$existing['label']===$data['label']&&$existing['color']===$data['color'])$typeMap[$id]=$id;
        else{
            $copy=calendar_save_type($data);
            $typeMap[$id]=$copy['id'];
        }
    }
    foreach($records as $record){
        if(!is_array($record))fail('Événement de sauvegarde invalide.');
        $kind=$record['kind']??'event';
        if(!is_string($kind))fail('Type de sauvegarde invalide.');
        $record['kind']=$typeMap[$kind]??$kind;
        foreach(['pageIds'=>$pageMap,'fileIds'=>$fileMap,'classIds'=>$classMap] as $key=>$map){
            $mapped=[];
            foreach(calendar_relation_ids($record[$key]??[]) as $id)if(isset($map[$id]))$mapped[]=$map[$id];
            $record[$key]=$mapped;
        }
        $event=calendar_event_data($record,null,true)+['id'=>uuid(),'revision'=>1,'updatedAt'=>now()];
        // As with restored pages, imported events remain private.
        $event['public']=false;
        query('INSERT INTO app_settings(name,value) VALUES (?,?)',[CALENDAR_EVENT_PREFIX.$event['id'],encoded($event)]);
    }
}

function calendar_dispatch(string $action,string $method): never {
    header('Cache-Control: private, no-store');
    if(in_array($action,['calendar_list','calendar_subscription_status'],true)){
        if($method!=='GET')fail('Méthode non autorisée.',405);
        need_admin();
        session_write_close();
        if($action==='calendar_subscription_status')json_out(['subscription'=>calendar_subscription()]);
        $school=pedagogy_enabled();
        $classes=$school?array_map(static fn($class)=>array_intersect_key($class,array_flip(['id','label','school','school_year'])),pedagogy_classes()):[];
        json_out(['events'=>calendar_events(),'types'=>array_values(calendar_types()),'schoolEnabled'=>$school,'classes'=>$classes]);
    }
    need_admin();
    if($method!=='POST')fail('Méthode non autorisée.',405);
    csrf();
    session_write_close();
    $input=json_in();
    if($action==='calendar_type_save')json_out(['type'=>calendar_save_type($input)],isset($input['id'])?200:201);
    if($action==='calendar_subscription'){
        if(($input['enabled']??false)!==true){
            query("DELETE FROM app_settings WHERE name='calendar-subscription'");
            json_out(['subscription'=>null]);
        }
        $scope=$input['scope']??'public';
        if(!in_array($scope,['all','public'],true))fail('Portée invalide.');
        $subscription=['token'=>bin2hex(random_bytes(32)),'scope'=>$scope];
        $sql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE value=?':'ON CONFLICT(name) DO UPDATE SET value=?';
        $raw=encoded($subscription);
        query("INSERT INTO app_settings(name,value) VALUES ('calendar-subscription',?) ".$sql,[$raw,$raw]);
        json_out(['subscription'=>$subscription]);
    }
    if(!in_array($action,['calendar_save','calendar_delete','calendar_occurrence_save','calendar_occurrence_delete'],true))fail('Action inconnue.',404);
    $old=null;
    if(isset($input['id'])){
        $key=CALENDAR_EVENT_PREFIX.calendar_id($input['id']);
        $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
        if($raw===false)fail('Événement introuvable.',404,'not_found');
        $old=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
        if(($input['revision']??null)!==$old['revision'])fail('Cet événement a changé dans un autre onglet.',409,'conflict');
    }
    if(in_array($action,['calendar_occurrence_save','calendar_occurrence_delete'],true)){
        if(!$old)fail('Série introuvable.',404);
        $day=calendar_date($input['occurrenceDay']??null,true);
        if(!calendar_occurrence_exists($old,$day))fail('Occurrence introuvable ou déplacée.',409,'conflict');
        $pdo=db();$pdo->beginTransaction();
        try{
            $series=$old;$series['excluded']=calendar_exclusions([...($old['excluded']??[]),$day],$old);
            ++$series['revision'];$series['updatedAt']=now();
            if(query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[encoded($series),$key,$raw])->rowCount()!==1)fail('Cette série a changé dans un autre onglet.',409,'conflict');
            $event=null;
            if($action==='calendar_occurrence_save'){
                $input['recurrence']=null;
                $event=calendar_event_data($input,$old)+['id'=>uuid(),'revision'=>1,'updatedAt'=>now()];
                query('INSERT INTO app_settings(name,value) VALUES (?,?)',[CALENDAR_EVENT_PREFIX.$event['id'],encoded($event)]);
            }
            $pdo->commit();
        }catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
        json_out(['event'=>$event,'series'=>$series]);
    }
    if($action==='calendar_delete'){
        if(!$old)fail('Événement introuvable.',404);
        if(query('DELETE FROM app_settings WHERE name=? AND value=?',[$key,$raw])->rowCount()!==1)fail('Cet événement a changé dans un autre onglet.',409,'conflict');
        json_out(['ok'=>true]);
    }
    $event=calendar_event_data($input,$old)+['id'=>$old['id']??uuid(),'revision'=>($old['revision']??0)+1,'updatedAt'=>now()];
    if($old){
        if(query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[encoded($event),$key,$raw])->rowCount()!==1)fail('Cet événement a changé dans un autre onglet.',409,'conflict');
    }else query('INSERT INTO app_settings(name,value) VALUES (?,?)',[CALENDAR_EVENT_PREFIX.$event['id'],encoded($event)]);
    json_out(['event'=>$event],$old?200:201);
}

/** RFC 5545 TEXT escaping and 75-octet folding without splitting UTF-8. */
function calendar_ical_text(string $text): string {
    $text=preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/','',$text)??'';
    return str_replace(["\\","\r\n","\r","\n",",",";"],["\\\\","\\n","\\n","\\n","\\,","\\;"],$text);
}
function calendar_ical_line(string $line): string {
    $result='';
    while(strlen($line)>75){
        $part=mb_strcut($line,0,75,'UTF-8');
        $result.=$part."\r\n";
        $line=' '.substr($line,strlen($part));
    }
    return $result.$line."\r\n";
}
function calendar_ical(array $events,string $name,bool $includeClasses=false): string {
    $lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Feuillet//Calendrier//FR','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'.calendar_ical_text($name)];
    $types=calendar_types();$classes=$includeClasses&&pedagogy_enabled()?array_column(pedagogy_classes(),'label','id'):[];
    $zones=[];foreach($events as $event)if(!empty($event['recurrence'])&&!$event['allDay']){
        $id=$event['recurrence']['timeZone'];$year=(int)calendar_local_start($event)->format('Y');$zones[$id]=min($zones[$id]??$year,$year);
    }
    foreach($zones as $id=>$year)array_push($lines,...calendar_ical_zone($id,$year));
    foreach($events as $event){
        $dateKey=$event['allDay']?';VALUE=DATE:':':';
        $stamp=static fn($value)=>str_replace(['-',':'],'',$value);
        $start=$stamp($event['start']);$end=$stamp($event['end']);
        if(!empty($event['recurrence'])&&!$event['allDay']){
            $zone=calendar_zone($event['recurrence']['timeZone']);$dateKey=';TZID='.$zone->getName().':';
            $start=(new DateTimeImmutable($event['start']))->setTimezone($zone)->format('Ymd\THis');
            $end=(new DateTimeImmutable($event['end']))->setTimezone($zone)->format('Ymd\THis');
        }
        array_push($lines,'BEGIN:VEVENT','UID:'.$event['id'].'@feuillet.invalid','DTSTAMP:'.$stamp($event['updatedAt']),
            'LAST-MODIFIED:'.$stamp($event['updatedAt']),'SEQUENCE:'.max(0,$event['revision']-1),
            'DTSTART'.$dateKey.$start,'DTEND'.$dateKey.$end,
            'SUMMARY:'.calendar_ical_text($event['title']));
        if(!empty($event['recurrence']))array_push($lines,...calendar_ical_recurrence($event));
        $description=$event['description'];
        $labels=array_values(array_intersect_key($classes,array_flip($event['classIds']??[])));
        if($labels)$description.=($description!==''?"\n\n":'').'Classes : '.implode(', ',$labels);
        foreach($event['links']??[] as $link)$description.=($description!==''?"\n":'').($link['label']!==''?$link['label'].' : ':'').$link['url'];
        if($description!=='')$lines[]='DESCRIPTION:'.calendar_ical_text($description);
        if($event['location']!=='')$lines[]='LOCATION:'.calendar_ical_text($event['location']);
        if(isset($types[$event['kind']]))$lines[]='CATEGORIES:'.calendar_ical_text($types[$event['kind']]['label']);
        $lines[]='END:VEVENT';
    }
    $lines[]='END:VCALENDAR';
    return implode('',array_map('calendar_ical_line',$lines));
}
