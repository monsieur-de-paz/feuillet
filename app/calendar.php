<?php
declare(strict_types=1);

const CALENDAR_EVENT_PREFIX='calendar-event:';
const CALENDAR_KINDS=['event','assessment','deadline','lesson','meeting','holiday'];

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

function calendar_event_data(array $input): array {
    $title=str_limit($input['title']??'',180);
    if($title==='')fail('Indique le titre de l’événement.');
    $allDay=($input['allDay']??false)===true;
    $start=calendar_date($input['start']??null,$allDay);
    $end=calendar_date($input['end']??null,$allDay);
    if(strcmp($end,$start)<=0)fail('La fin doit être après le début.');
    $kind=$input['kind']??'event';
    if(!in_array($kind,CALENDAR_KINDS,true))fail('Type d’événement invalide.');
    return ['title'=>$title,'allDay'=>$allDay,'start'=>$start,'end'=>$end,'kind'=>$kind,
        'location'=>str_limit($input['location']??'',240),'description'=>str_limit($input['description']??'',4000),
        'public'=>($input['public']??false)===true];
}

function calendar_events(bool $publicOnly=false): array {
    $rows=query("SELECT value FROM app_settings WHERE name LIKE 'calendar-event:%'")->fetchAll(PDO::FETCH_COLUMN);
    $events=[];
    foreach($rows as $raw){
        $event=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
        if(!$publicOnly||$event['public'])$events[]=$event;
    }
    usort($events,static fn($a,$b)=>strcmp($a['start'],$b['start'])?:strcmp($a['title'],$b['title']));
    return $events;
}

function calendar_subscription(): ?array {
    $raw=query("SELECT value FROM app_settings WHERE name='calendar-subscription'")->fetchColumn();
    return $raw===false?null:json_decode($raw,true,16,JSON_THROW_ON_ERROR);
}

function calendar_restore(mixed $records): void {
    if(!is_array($records)||!array_is_list($records))fail('Calendrier de sauvegarde invalide.');
    foreach($records as $record){
        if(!is_array($record))fail('Événement de sauvegarde invalide.');
        $event=calendar_event_data($record)+['id'=>uuid(),'revision'=>1,'updatedAt'=>now()];
        // As with restored pages, imported events remain private.
        $event['public']=false;
        query('INSERT INTO app_settings(name,value) VALUES (?,?)',[CALENDAR_EVENT_PREFIX.$event['id'],encoded($event)]);
    }
}

function calendar_dispatch(string $action,string $method): never {
    header('Cache-Control: private, no-store');
    if($action==='calendar_list'){
        if($method!=='GET')fail('Méthode non autorisée.',405);
        $admin=admin();
        if(!$admin&&!visitor_tool_access('calendar'))fail('Calendrier indisponible.',404);
        session_write_close();
        $result=['events'=>calendar_events(!$admin)];
        if($admin)$result['subscription']=calendar_subscription();
        json_out($result);
    }
    need_admin();
    if($method!=='POST')fail('Méthode non autorisée.',405);
    csrf();
    session_write_close();
    $input=json_in();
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
    if(!in_array($action,['calendar_save','calendar_delete'],true))fail('Action inconnue.',404);
    $old=null;
    if(isset($input['id'])){
        $key=CALENDAR_EVENT_PREFIX.calendar_id($input['id']);
        $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
        if($raw===false)fail('Événement introuvable.',404,'not_found');
        $old=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
        if(($input['revision']??null)!==$old['revision'])fail('Cet événement a changé dans un autre onglet.',409,'conflict');
    }
    if($action==='calendar_delete'){
        if(!$old)fail('Événement introuvable.',404);
        if(query('DELETE FROM app_settings WHERE name=? AND value=?',[$key,$raw])->rowCount()!==1)fail('Cet événement a changé dans un autre onglet.',409,'conflict');
        json_out(['ok'=>true]);
    }
    $event=calendar_event_data($input)+['id'=>$old['id']??uuid(),'revision'=>($old['revision']??0)+1,'updatedAt'=>now()];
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
function calendar_ical(array $events,string $name): string {
    $lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Feuillet//Calendrier//FR','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'.calendar_ical_text($name)];
    foreach($events as $event){
        $dateKey=$event['allDay']?';VALUE=DATE:':':';
        $stamp=static fn($value)=>str_replace(['-',':'],'',$value);
        array_push($lines,'BEGIN:VEVENT','UID:'.$event['id'].'@feuillet.invalid','DTSTAMP:'.$stamp($event['updatedAt']),
            'LAST-MODIFIED:'.$stamp($event['updatedAt']),'SEQUENCE:'.max(0,$event['revision']-1),
            'DTSTART'.$dateKey.$stamp($event['start']),'DTEND'.$dateKey.$stamp($event['end']),
            'SUMMARY:'.calendar_ical_text($event['title']));
        if($event['description']!=='')$lines[]='DESCRIPTION:'.calendar_ical_text($event['description']);
        if($event['location']!=='')$lines[]='LOCATION:'.calendar_ical_text($event['location']);
        $lines[]='END:VEVENT';
    }
    $lines[]='END:VCALENDAR';
    return implode('',array_map('calendar_ical_line',$lines));
}
