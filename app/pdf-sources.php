<?php
declare(strict_types=1);

const PDF_SOURCE_PREFIX='pdfsrc:';

function pdf_source_id(mixed $id): bool {
    return is_string($id)&&preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$id)===1;
}
function pdf_source_parent(mixed $id,bool $admin): array {
    if(!pdf_source_id($id))fail('PDF introuvable.',404);
    $file=query('SELECT * FROM files WHERE id=?',[$id])->fetch();
    if(!$file||$file['mime']!=='application/pdf'||(!$admin&&!file_public($id)))fail('PDF introuvable.',404);
    return $file;
}
function pdf_source_key(string $pdf,string $source): string {
    return PDF_SOURCE_PREFIX.$pdf.':'.$source;
}
function pdf_source_allowed(mixed $pdf,string $source,bool $admin): bool {
    if(!pdf_source_id($pdf)||!pdf_source_id($source))return false;
    $value=query('SELECT value FROM app_settings WHERE name=?',[pdf_source_key($pdf,$source)])->fetchColumn();
    if($value===false||(!$admin&&$value!=='public'))return false;
    $parent=query('SELECT mime FROM files WHERE id=?',[$pdf])->fetchColumn();
    return $parent==='application/pdf'&&($admin||file_public($pdf));
}

function pdf_source_records(string $pdf,bool $admin): array {
    $links=[];
    foreach(query('SELECT name,value FROM app_settings WHERE name LIKE ?',[PDF_SOURCE_PREFIX.$pdf.':%'])->fetchAll() as $row){
        $id=substr($row['name'],strlen(PDF_SOURCE_PREFIX.$pdf.':'));
        $visible=$row['value']==='public';
        if(pdf_source_id($id)&&($admin||$visible))$links[$id]=$visible;
    }
    $sources=[];
    foreach(array_chunk(array_keys($links),250) as $ids){
        $marks=implode(',',array_fill(0,count($ids),'?'));
        foreach(query('SELECT * FROM files WHERE id IN ('.$marks.')',$ids)->fetchAll() as $row)
            $sources[]=file_info($row)+['public'=>$links[$row['id']]];
    }
    usort($sources,static fn($a,$b)=>strcmp($a['name'],$b['name'])?:strcmp($a['id'],$b['id']));
    return $sources;
}

function pdf_source_attach(string $pdf,string $source,bool $public): void {
    $sql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE value=?':'ON CONFLICT(name) DO UPDATE SET value=?';
    $value=$public?'public':'private';
    query('INSERT INTO app_settings(name,value) VALUES (?,?) '.$sql,[pdf_source_key($pdf,$source),$value,$value]);
}

function pdf_sources_backup(): array {
    $records=[];
    foreach(query("SELECT name,value FROM app_settings WHERE name LIKE 'pdfsrc:%'")->fetchAll() as $row){
        $parts=explode(':',$row['name']);
        if(count($parts)===3&&pdf_source_id($parts[1])&&pdf_source_id($parts[2]))
            $records[]=['pdf'=>$parts[1],'source'=>$parts[2],'public'=>$row['value']==='public'];
    }
    return $records;
}
function pdf_sources_restore(mixed $records,array $fileMap): void {
    if(!is_array($records)||!array_is_list($records))fail('Sources PDF de sauvegarde invalides.');
    foreach($records as $record){
        if(!is_array($record)||!pdf_source_id($record['pdf']??null)||!pdf_source_id($record['source']??null))fail('Source PDF de sauvegarde invalide.');
        $pdf=$fileMap[$record['pdf']]??null;$source=$fileMap[$record['source']]??null;
        if(!$pdf||!$source||$pdf===$source)continue;
        if(query('SELECT mime FROM files WHERE id=?',[$pdf])->fetchColumn()!=='application/pdf')continue;
        pdf_source_attach($pdf,$source,($record['public']??false)===true);
    }
}

function pdf_sources_dispatch(string $action,string $method): never {
    need_admin();
    header('Cache-Control: private, no-store');
    if($action==='pdf_sources_list'){
        if($method!=='GET')fail('Méthode non autorisée.',405);
        $pdf=pdf_source_parent($_GET['id']??null,true);
        json_out(['sources'=>pdf_source_records($pdf['id'],true)]);
    }
    if($method!=='POST')fail('Méthode non autorisée.',405);
    csrf();
    session_write_close();
    $input=json_in();
    $pdf=pdf_source_parent($input['pdf']??null,true)['id'];
    $source=$input['source']??null;
    if(!pdf_source_id($source)||$source===$pdf||!query('SELECT 1 FROM files WHERE id=?',[$source])->fetchColumn())fail('Fichier source invalide.');
    $key=pdf_source_key($pdf,$source);
    if($action==='pdf_sources_remove')query('DELETE FROM app_settings WHERE name=?',[$key]);
    elseif($action==='pdf_sources_visibility'){
        $value=($input['public']??false)===true?'public':'private';
        query('UPDATE app_settings SET value=? WHERE name=?',[$value,$key]);
    }elseif($action==='pdf_sources_add'){
        // Attaching a file that has already been linked must preserve its visibility.
        $sql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE name=name':'ON CONFLICT(name) DO NOTHING';
        query("INSERT INTO app_settings(name,value) VALUES (?,'private') ".$sql,[$key]);
    }else fail('Action inconnue.',404);
    json_out(['sources'=>pdf_source_records($pdf,true)]);
}
