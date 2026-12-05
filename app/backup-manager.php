<?php
declare(strict_types=1);
require_once __DIR__.'/backup.php';

function managed_backup_directory(): string {
    $dir=storage().'/backups';
    if(!is_dir($dir)&&!mkdir($dir,0700,true)&&!is_dir($dir))fail('Impossible d’ouvrir le dossier des sauvegardes.',500);
    return $dir;
}

function managed_backup_entries(string $dir): array {
    $entries=[];
    foreach(glob($dir.'/*.zip')?:[] as $path){
        $id=basename($path,'.zip');
        if(!preg_match('/\A[0-9]{8}-[0-9]{6}-[a-f0-9]{12}\z/',$id)||!is_file($path)||is_link($path))continue;
        $checked=is_file($path.'.checked') ? filemtime($path.'.checked') : false;
        $entries[]=['id'=>$id,'created_at'=>gmdate(DATE_ATOM,filemtime($path)),'size'=>filesize($path),'checked_at'=>$checked?gmdate(DATE_ATOM,$checked):null];
    }
    usort($entries,fn($a,$b)=>strcmp($b['id'],$a['id']));
    return $entries;
}

function backup_manager(string $action): never {
    need_owner();
    header('Cache-Control: private, no-store');
    $dir=managed_backup_directory();
    if($action==='backup_list')json_out(['archives'=>managed_backup_entries($dir),'space'=>disk_free_space($dir)?:null]);
    if($action==='backup_create'){
        $lock=fopen($dir.'/.create.lock','c');
        if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))fail('Une sauvegarde est déjà en cours.',409);
        $id=gmdate('Ymd-His').'-'.bin2hex(random_bytes(6));
        $temporary=$dir.'/.'.$id.'.tmp';
        try{
            write_backup($temporary);
            if(!rename($temporary,$dir.'/'.$id.'.zip'))fail('Impossible de conserver cette sauvegarde.',500);
        }finally{
            if(is_file($temporary))unlink($temporary);
            fclose($lock);
        }
        json_out(['archives'=>managed_backup_entries($dir),'space'=>disk_free_space($dir)?:null]);
    }
    $id=str_limit($_GET['id']??'',28);
    if($action==='backup_verify'&&$id==='')import_backup(null,true);
    if(!preg_match('/\A[0-9]{8}-[0-9]{6}-[a-f0-9]{12}\z/',$id))fail('Sauvegarde introuvable.',404);
    $path=$dir.'/'.$id.'.zip';
    if(!is_file($path)||is_link($path))fail('Sauvegarde introuvable.',404);
    if($action==='backup_download')send_backup($path,$id);
    if($action==='backup_verify')import_backup($path,true,static function()use($path){if(is_file($path))touch($path.'.checked');});
    if($action==='backup_restore')import_backup($path);
    if($action==='backup_delete'){
        if(!unlink($path))fail('Impossible de supprimer cette archive.',500);
        if(is_file($path.'.checked'))unlink($path.'.checked');
        json_out(['archives'=>managed_backup_entries($dir),'space'=>disk_free_space($dir)?:null]);
    }
    fail('Action inconnue.',404);
}
