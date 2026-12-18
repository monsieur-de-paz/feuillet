<?php
declare(strict_types=1);

function calendar_zone(mixed $value): DateTimeZone {
    if(!is_string($value)||!in_array($value,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true))fail('Fuseau horaire invalide.');
    return new DateTimeZone($value);
}
function calendar_local_start(array $event): DateTimeImmutable {
    $date=new DateTimeImmutable($event['start'],new DateTimeZone('UTC'));
    return $event['allDay']?$date:$date->setTimezone(calendar_zone($event['recurrence']['timeZone']));
}
function calendar_recurrence_data(mixed $input,array $event): ?array {
    if($input===null)return null;
    if(!is_array($input))fail('Récurrence invalide.');
    $frequency=$input['frequency']??null;$interval=$input['interval']??null;
    if(!in_array($frequency,['daily','weekly','monthly','yearly'],true)||!is_int($interval)||$interval<1||$interval>365)fail('Fréquence de récurrence invalide.');
    $zone=calendar_zone($input['timeZone']??null);
    $start=(new DateTimeImmutable($event['start'],new DateTimeZone('UTC')))->setTimezone($event['allDay']?new DateTimeZone('UTC'):$zone);
    $weekdays=$input['weekdays']??[];
    if(!is_array($weekdays)||!array_is_list($weekdays)||count($weekdays)>7)fail('Jours de répétition invalides.');
    foreach($weekdays as $day)if(!is_int($day)||$day<1||$day>7)fail('Jour de répétition invalide.');
    $weekdays=$frequency==='weekly'?array_values(array_unique([...$weekdays,(int)$start->format('N')])):[];sort($weekdays);
    $until=$input['until']??null;$count=$input['count']??null;
    if($until!==null){$until=calendar_date($until,true);if($until<$start->format('Y-m-d'))fail('La répétition doit se terminer après son début.');}
    if($count!==null&&(!is_int($count)||$count<1||$count>10000))fail('Nombre de répétitions invalide.');
    if($until!==null&&$count!==null)fail('Choisis une seule fin de répétition.');
    return ['frequency'=>$frequency,'interval'=>$interval,'weekdays'=>$weekdays,'until'=>$until,'count'=>$count,'timeZone'=>$zone->getName()];
}
/** Iterates calendar dates matching the rule, even when a month lacks the original day. */
function calendar_recurrence_days(array $event,string $last): Generator {
    $rule=$event['recurrence'];$local=calendar_local_start($event);$start=$local->format('Y-m-d');
    $last=min($last,$rule['until']??$last);if($last<$start)return;
    $origin=new DateTimeImmutable($start,new DateTimeZone('UTC'));$interval=$rule['interval'];$count=0;
    $frequency=$rule['frequency'];$weekday=(int)$origin->format('N');
    $week=$origin->modify('-'.($weekday-1).' days');
    for($index=0;;$index++){
        $step=$index*$interval;
        if($frequency==='daily')$dates=[$origin->modify('+'.$step.' days')];
        elseif($frequency==='weekly'){
            $base=$week->modify('+'.$step.' weeks');$dates=[];
            foreach($rule['weekdays'] as $day)$dates[]=$base->modify('+'.($day-1).' days');
        }elseif($frequency==='monthly'){
            $base=$origin->modify('first day of this month')->modify('+'.$step.' months');
            if($base->format('Y-m-d')>$last)break;
            $day=(int)$origin->format('j');$dates=$day<=(int)$base->format('t')?[$base->modify('+'.($day-1).' days')]:[];
        }else{
            $year=(int)$origin->format('Y')+$step;
            if($year>(int)substr($last,0,4))break;
            $month=(int)$origin->format('n');$day=(int)$origin->format('j');
            $dates=checkdate($month,$day,$year)?[$origin->setDate($year,$month,$day)]:[];
        }
        foreach($dates as $date){
            if((int)$date->format('Y')>9999)return;
            $key=$date->format('Y-m-d');if($key>$last)return;if($key<$start)continue;
            if(!$event['allDay']){
                $wall=$key.'T'.$local->format('H:i:s');
                $occurrence=new DateTimeImmutable($wall,$local->getTimezone());
                if($occurrence->format('Y-m-d\TH:i:s')!==$wall)continue;
            }
            yield $key;
            if($rule['count']!==null&&++$count>=$rule['count'])return;
        }
    }
}
function calendar_occurrence_exists(array $event,string $day): bool {
    if(empty($event['recurrence'])||in_array($day,$event['excluded']??[],true))return false;
    foreach(calendar_recurrence_days($event,$day) as $candidate)if($candidate===$day)return true;
    return false;
}
function calendar_exclusions(mixed $input,array $event): array {
    if(empty($event['recurrence']))return [];
    if(!is_array($input)||!array_is_list($input)||count($input)>10000)fail('Exceptions de récurrence invalides.');
    $dates=[];foreach($input as $day)$dates[]=calendar_date($day,true);
    return array_values(array_unique($dates));
}
function calendar_ical_offset(int $seconds): string {
    $sign=$seconds<0?'-':'+';$seconds=abs($seconds);
    return $sign.sprintf('%02d%02d',intdiv($seconds,3600),intdiv($seconds%3600,60)).($seconds%60?sprintf('%02d',$seconds%60):'');
}
function calendar_ical_zone(string $id,int $firstYear): array {
    $zone=calendar_zone($id);$first=max(1,$firstYear-1);$last=min(9999,max($firstYear+40,(int)gmdate('Y')+40));
    $start=(new DateTimeImmutable(sprintf('%04d-01-01',$first),new DateTimeZone('UTC')))->getTimestamp();
    $end=(new DateTimeImmutable(sprintf('%04d-12-31',$last),new DateTimeZone('UTC')))->getTimestamp();
    $transitions=$zone->getTransitions($start,$end);
    if(!$transitions)return [];
    $lines=['BEGIN:VTIMEZONE','TZID:'.$id];$previous=$transitions[0];
    foreach($transitions as $transition){
        $kind=$transition['isdst']?'DAYLIGHT':'STANDARD';
        array_push($lines,'BEGIN:'.$kind,'DTSTART:'.gmdate('Ymd\THis',$transition['ts']+$previous['offset']),
            'TZOFFSETFROM:'.calendar_ical_offset($previous['offset']),'TZOFFSETTO:'.calendar_ical_offset($transition['offset']),
            'TZNAME:'.calendar_ical_text($transition['abbr']),'END:'.$kind);
        $previous=$transition;
    }
    $lines[]='END:VTIMEZONE';return $lines;
}
function calendar_ical_recurrence(array $event): array {
    $rule=$event['recurrence'];if(!$rule)return [];
    $name=['daily'=>'DAILY','weekly'=>'WEEKLY','monthly'=>'MONTHLY','yearly'=>'YEARLY'][$rule['frequency']];
    $rrule='RRULE:FREQ='.$name.';INTERVAL='.$rule['interval'];
    if($rule['frequency']==='weekly'){
        $days=[1=>'MO','TU','WE','TH','FR','SA','SU'];
        $rrule.=';BYDAY='.implode(',',array_map(fn($day)=>$days[$day],$rule['weekdays'])).';WKST=MO';
    }
    if($rule['count']!==null)$rrule.=';COUNT='.$rule['count'];
    if($rule['until']!==null){
        $until=$event['allDay']?str_replace('-','',$rule['until']):(new DateTimeImmutable($rule['until'].'T23:59:59',calendar_zone($rule['timeZone'])))->setTimezone(new DateTimeZone('UTC'))->format('Ymd\THis\Z');
        $rrule.=';UNTIL='.$until;
    }
    $lines=[$rrule];$local=calendar_local_start($event);
    foreach($event['excluded']??[] as $day){
        $date=str_replace('-','',$day);
        if($event['allDay'])$lines[]='EXDATE;VALUE=DATE:'.$date;
        else $lines[]='EXDATE;TZID='.$rule['timeZone'].':'.$date.'T'.$local->format('His');
    }
    return $lines;
}
