<?php
declare(strict_types=1);

function file_transfers_schema(): void {
    $db=db();
    try{$db->query('SELECT token FROM file_transfers WHERE 1=0');return;}catch(PDOException){}
    $suffix=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS file_transfers (
        token VARCHAR(64) PRIMARY KEY,
        file_id VARCHAR(36) NOT NULL,
        message TEXT NOT NULL,
        access_hash VARCHAR(255) NULL,
        expires_at BIGINT NOT NULL,
        download_limit INTEGER NULL,
        downloads INTEGER NOT NULL DEFAULT 0,
        revoked_at BIGINT NULL,
        created_at BIGINT NOT NULL
    )$suffix");
}

function transfer_file_id(mixed $id): bool {
    return is_string($id)&&preg_match('/^[0-9a-f-]{36}$/D',$id)===1;
}

function transfer_token(mixed $token): bool {
    return is_string($token)&&preg_match('/^[0-9a-f]{64}$/D',$token)===1;
}

function transfer_list(): array {
    // Legacy databases can assign different collations to UUID columns.
    $fileId=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'CAST(t.file_id AS BINARY)':'t.file_id';
    $rows=query('SELECT t.token,t.file_id,t.message,t.access_hash,t.expires_at,t.download_limit,t.downloads,t.revoked_at,t.created_at,f.name,f.size
        FROM file_transfers t LEFT JOIN files f ON f.id='.$fileId.' ORDER BY t.created_at DESC,t.token DESC')->fetchAll();
    foreach($rows as &$row){
        $row['protected']=$row['access_hash']!==null;
        unset($row['access_hash']);
        $row['status']=transfer_status($row);
    }
    return $rows;
}

function transfer_status(array $row): string {
    if($row['revoked_at']!==null)return 'revoked';
    if($row['name']===null||$row['expires_at']<=time())return 'expired';
    if($row['download_limit']!==null&&$row['downloads']>=$row['download_limit'])return 'exhausted';
    return 'active';
}

function transfer_create(array $data): string {
    $file=$data['file_id']??null;
    $hours=$data['hours']??null;
    $max=$data['download_limit']??null;
    $code=$data['code']??'';
    $message=$data['message']??'';
    if(!transfer_file_id($file)||!query('SELECT id FROM files WHERE id=?',[$file])->fetchColumn()
        ||query('SELECT file_id FROM form_uploads WHERE file_id=? AND used_row_id IS NULL',[$file])->fetchColumn()){
        fail('Ce fichier est introuvable ou son dépôt est encore en cours.',404);
    }
    if(!is_int($hours)||$hours<1||$hours>720)fail('Choisis une durée de 1 heure à 30 jours.');
    if($max!==null&&(!is_int($max)||$max<1||$max>10000))fail('Choisis entre 1 et 10 000 téléchargements.');
    if(!is_string($code)||strlen($code)>64||str_contains($code,chr(0))||($code!==''&&mb_strlen(trim($code))<6))fail('Le code doit contenir au moins 6 caractères et au plus 64 octets.');
    if(!is_string($message)||mb_strlen($message)>400)fail('Le message est limité à 400 caractères.');
    $token=bin2hex(random_bytes(32));
    $now=time();
    query('INSERT INTO file_transfers (token,file_id,message,access_hash,expires_at,download_limit,created_at) VALUES (?,?,?,?,?,?,?)',
        [$token,$file,trim($message),$code===''?null:password_hash($code,PASSWORD_DEFAULT),$now+$hours*3600,$max,$now]);
    return $token;
}

function file_transfers_dispatch(string $action, string $method): never {
    need_admin();
    $read=$action==='transfer_list';
    if($method!==($read?'GET':'POST'))fail('Méthode non autorisée.',405);
    if(!$read)csrf();
    file_transfers_schema();
    if($read)json_out(['transfers'=>transfer_list()]);
    $data=json_in();
    if($action==='transfer_create')json_out(['token'=>transfer_create($data),'transfers'=>transfer_list()],201);
    if($action==='transfer_revoke'){
        $token=$data['token']??null;
        if(!transfer_token($token)||!query('SELECT token FROM file_transfers WHERE token=?',[$token])->fetchColumn())fail('Partage introuvable.',404);
        query('UPDATE file_transfers SET revoked_at=? WHERE token=? AND revoked_at IS NULL',[time(),$token]);
        json_out(['transfers'=>transfer_list()]);
    }
    fail('Action inconnue.',404);
}

function transfer_get(mixed $token): array {
    if(!transfer_token($token))fail('Ce lien de partage est indisponible.',404);
    file_transfers_schema();
    $row=query('SELECT * FROM file_transfers WHERE token=?',[$token])->fetch();
    $file=$row?query('SELECT name,size,path FROM files WHERE id=?',[$row['file_id']])->fetch():false;
    if(!$file||transfer_status($row+$file)!=='active')fail('Ce lien de partage est indisponible.',404);
    return $row+$file;
}

function transfer_download(array $transfer): never {
    $path=storage().'/files/'.$transfer['path'];
    $stream=is_file($path)?fopen($path,'rb'):false;
    if(!$stream)fail('Le fichier est indisponible.',404);
    $stat=fstat($stream);
    if($stat===false){fclose($stream);fail('Le fichier est indisponible.',404);}
    $claimed=query('UPDATE file_transfers SET downloads=downloads+1
        WHERE token=? AND revoked_at IS NULL AND expires_at>? AND (download_limit IS NULL OR downloads<download_limit)',
        [$transfer['token'],time()])->rowCount();
    if($claimed!==1){fclose($stream);fail('Ce lien de partage est indisponible.',404);}
    header('Content-Type: application/octet-stream');
    header("Content-Disposition: attachment; filename=\"fichier\"; filename*=UTF-8''".rawurlencode($transfer['name']));
    header('Content-Length: '.$stat['size']);
    fpassthru($stream);
    fclose($stream);
    exit;
}
