<?php
declare(strict_types=1);

const FEEDBACK_HOST = 'cours.sandrodepaz.fr';
const FEEDBACK_IMAGE_MAX = 750000;
const FEEDBACK_TYPES = ['bug'=>'Bug','idea'=>'Idée ou évolution','typo'=>'Orthographe'];
const FEEDBACK_STATES = ['new'=>'Nouveau','planned'=>'À traiter','done'=>'Traité','archived'=>'Archivé'];
const FEEDBACK_DIAGNOSTICS = [
    'version'=>['Version de Feuillet',40], 'browser'=>['Navigateur',120], 'agent'=>['Agent utilisateur',300],
    'os'=>['Système',80], 'time'=>['Horodatage côté navigateur',40], 'zone'=>['Fuseau horaire',80],
    'offset'=>['Décalage UTC',16], 'language'=>['Langue',32], 'viewport'=>['Fenêtre',32],
    'screen'=>['Écran',32], 'density'=>['Densité de pixels',12], 'theme'=>['Thème',16],
    'mode'=>['Vue',32], 'pwa'=>['Mode application',8], 'online'=>['Connexion au moment du retour',8],
    'motion'=>['Animations réduites',8],
];

function feedback_local(): bool {
    return PHP_SAPI === 'cli-server' && getenv('FEUILLET_FEEDBACK_LOCAL') === '1';
}

function feedback_receiver(): bool {
    return strtolower($_SERVER['HTTP_HOST'] ?? '') === FEEDBACK_HOST || feedback_local();
}

function feedback_destination(): string {
    if (PHP_SAPI === 'cli-server') {
        $origin = getenv('FEUILLET_FEEDBACK_TARGET') ?: '';
        if (preg_match('~\Ahttp://127\.0\.0\.1:[1-9][0-9]{0,4}\z~D', $origin)) return $origin;
        if (feedback_local()) return '';
    }
    return 'https://'.FEEDBACK_HOST;
}

function feedback_assets(string $mode): void {
    $version = rawurlencode(FEUILLET_VERSION);
    $endpoint = feedback_destination() ? feedback_destination().'/feedback-submit.php' : 'feedback-submit.php';
    echo '<link rel="stylesheet" href="feedback.css?v='.$version.'">';
    echo '<script defer src="feedback.js?v='.$version.'" data-feedback-endpoint="'.h($endpoint).'" data-feedback-version="'.$version.'" data-feedback-mode="'.h($mode).'"></script>';
}

function feedback_schema(PDO $db): void {
    try { $db->query('SELECT number FROM feedback_tickets WHERE 1=0'); return; } catch (PDOException) {}
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $serial = $mysql ? 'BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $image = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $suffix = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS feedback_tickets (
        number $serial, id VARCHAR(36) NOT NULL UNIQUE, kind VARCHAR(8) NOT NULL,
        state VARCHAR(10) NOT NULL, title VARCHAR(160) NOT NULL, message TEXT NOT NULL,
        expected TEXT NOT NULL, page_url TEXT NOT NULL, diagnostics TEXT NOT NULL,
        screenshot $image NULL, received_at VARCHAR(32) NOT NULL
    )$suffix");
}

function feedback_text(mixed $value, int $max): string {
    $text = str_limit($value,$max);
    if (!mb_check_encoding($text, 'UTF-8')) fail('Le texte contient des caractères illisibles.');
    return preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u','',$text) ?? '';
}

function feedback_url(mixed $value): string {
    $url = safe_url(str_limit($value, 1000));
    $parts = parse_url($url);
    if (!$parts || !in_array($parts['scheme']??'', ['https','http'], true) || empty($parts['host']) ||
        isset($parts['user']) || isset($parts['pass'])) return '';
    $query = [];
    parse_str($parts['query'] ?? '', $input);
    if (isset($input['page']) && is_string($input['page']) && preg_match('/\A[a-z0-9][a-z0-9-]{0,189}\z/iD', $input['page'])) {
        $query['page'] = $input['page'];
        if (($input['read'] ?? '') === '1') $query['read'] = '1';
    }
    return $parts['scheme'].'://'.$parts['host'].(isset($parts['port']) ? ':'.$parts['port'] : '').
        ($parts['path'] ?? '/').($query ? '?'.http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
}

function feedback_diagnostics(mixed $raw): array {
    $input = is_string($raw) && strlen($raw) <= 3000 ? json_decode($raw,true,4) : null;
    if (!is_array($input)) return [];
    $result = [];
    foreach (FEEDBACK_DIAGNOSTICS as $key=>[$label,$limit]) {
        $value = feedback_text($input[$key] ?? '',$limit);
        if ($value !== '') $result[$key] = str_replace(["\r","\n"],' ',$value);
    }
    return $result;
}

function feedback_attachment(mixed $file): ?string {
    if ($file === null || ($file['error'] ?? null) === UPLOAD_ERR_NO_FILE) return null;
    if (!is_array($file) || ($file['error'] ?? null) !== UPLOAD_ERR_OK || !is_string($file['tmp_name'] ?? null) ||
        !is_uploaded_file($file['tmp_name'])) fail('La capture n’a pas pu être reçue.');
    if ($file['size'] < 1 || $file['size'] > FEEDBACK_IMAGE_MAX) fail('La capture dépasse la taille autorisée.',413);
    $content = file_get_contents($file['tmp_name'], false, null, 0, FEEDBACK_IMAGE_MAX+1);
    $size = is_string($content) ? @getimagesizefromstring($content) : false;
    if (!$size || $size[2] !== IMAGETYPE_JPEG || $size[0] < 1 || $size[1] < 1 || max($size[0],$size[1]) > 1600 ||
        !str_ends_with($content, "\xFF\xD9")) fail('La capture JPEG est invalide.');
    return $content;
}

function feedback_submit(array $input, array $files): array {
    $id = $input['request_id'] ?? '';
    if (!is_string($id) || !preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/D',$id)) fail('Demande invalide.');
    $kind = $input['kind'] ?? '';
    if (!is_string($kind) || !isset(FEEDBACK_TYPES[$kind])) fail('Choisis un type de demande.');
    $title = str_replace(["\r","\n"], ' ', feedback_text($input['title'] ?? '',160));
    $message = feedback_text($input['message'] ?? '',6000);
    if ($title === '' || $message === '') fail('Indique un titre et décris ta demande.');
    if (feedback_text($input['website'] ?? '',100) !== '') fail('La demande n’a pas été envoyée.');
    if ($kind !== 'bug' && isset($files['screenshot'])) fail('Les captures sont réservées aux rapports de bug.');
    $previous = query('SELECT number FROM feedback_tickets WHERE id=?',[$id])->fetchColumn();
    if ($previous !== false) return ['number'=>(int)$previous];
    limit_rate('feedback-submit',24,600);
    $capture = feedback_attachment($files['screenshot'] ?? null);
    $expected = $kind === 'bug' ? feedback_text($input['expected'] ?? '',3000) : '';
    $values = [$id,$kind,'new',$title,$message,$expected,feedback_url($input['page_url'] ?? ''),encoded(feedback_diagnostics($input['diagnostics'] ?? '')),$capture===null ? null : base64_encode($capture),now()];
    $statement = db()->prepare('INSERT INTO feedback_tickets (id,kind,state,title,message,expected,page_url,diagnostics,screenshot,received_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
    try { $statement->execute($values); }
    catch (PDOException $error) {
        $previous = query('SELECT number FROM feedback_tickets WHERE id=?',[$id])->fetchColumn();
        if ($previous === false) throw $error;
        return ['number'=>(int)$previous];
    }
    return ['number'=>(int)db()->lastInsertId()];
}

function feedback_filter(array $input): array {
    $args = [];
    $filters = [];
    foreach (['kind'=>FEEDBACK_TYPES,'state'=>FEEDBACK_STATES] as $key=>$allowed) {
        $value = $input[$key]??'';
        if (is_string($value) && isset($allowed[$value])) { $filters[] = "$key=?"; $args[] = $value; }
    }
    $term = feedback_text($input['q']??'',120);
    if ($term !== '') {
        if (preg_match('/\A#?([0-9]{1,14})\z/D', $term,$match)) {
            $filters[] = 'number=?';
            $args[] = $match[1];
        } else {
            $filters[] = "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(message) LIKE ? ESCAPE '!' OR LOWER(page_url) LIKE ? ESCAPE '!')";
            $pattern = '%'.strtr(mb_strtolower($term), ['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
            array_push($args, $pattern, $pattern, $pattern);
        }
    }
    return [$filters ? ' WHERE '.implode(' AND ',$filters) : '',$args];
}

function feedback_ticket_row(array $row): array {
    $row['number'] = (int)$row['number'];
    $row['capture'] = (bool)$row['capture'];
    $data = json_decode($row['diagnostics'],true) ?: [];
    $row['diagnostics'] = [];
    foreach (FEEDBACK_DIAGNOSTICS as $key=>[$label]) if (isset($data[$key])) $row['diagnostics'][$label] = $data[$key];
    return $row;
}

function feedback_ids(mixed $value): array {
    if (!is_array($value) || count($value) > 5000) fail('Sélection trop grande.',413);
    $ids = [];
    foreach ($value as $number) {
        if (!is_int($number) || $number < 1) fail('Sélection invalide.');
        $ids[$number] = $number;
    }
    if (!$ids) fail('Sélectionne au moins une demande.');
    return array_values($ids);
}

const FEEDBACK_COPY_FIELDS = [
    'received'=>'Date de réception', 'state'=>'État', 'page'=>'Adresse de la page',
    'capture'=>'Mention de la capture', 'expected'=>'Résultat attendu',
];

function feedback_copy_options(mixed $value): array {
    $defaults=['fields'=>array_keys(FEEDBACK_COPY_FIELDS),'bug'=>'all','other'=>'none'];
    if($value===null)return $defaults;
    if(!is_array($value)||!is_array($value['fields']??null))fail('Options de copie invalides.');
    $fields=array_values(array_intersect(array_keys(FEEDBACK_COPY_FIELDS),array_filter($value['fields'],'is_string')));
    $options=['fields'=>$fields];
    foreach(['bug','other'] as $type){
        $mode=$value[$type]??$defaults[$type];
        if(!in_array($mode,['none','basic','all'],true))fail('Choix des informations techniques invalide.');
        $options[$type]=$mode;
    }
    return $options;
}

function feedback_markdown(array $rows, array $options): string {
    $include=array_fill_keys($options['fields'],true);
    $basic=array_column(array_intersect_key(FEEDBACK_DIAGNOSTICS,array_fill_keys(['version','browser','os'],true)),0);
    $lines = ['# Demandes Feuillet'];
    $quote = fn(string $text): string => '> '.str_replace("\n","\n> ",str_replace(["\r\n","\r"],"\n",$text));
    foreach ($rows as $ticket) {
        $lines[] = '## #'.$ticket['number'].' · '.FEEDBACK_TYPES[$ticket['kind']];
        $metadata=[];
        if(isset($include['received']))$metadata[]='Reçu le '.$ticket['received_at'];
        if(isset($include['state']))$metadata[]=FEEDBACK_STATES[$ticket['state']];
        if($metadata)$lines[]='- '.implode(' · ',$metadata);
        if(isset($include['page'])&&$ticket['page_url'])$lines[]='- Page jointe '.str_replace(['<','>'], '', $ticket['page_url']);
        if(isset($include['capture'])&&$ticket['capture'])$lines[]='- Capture disponible dans la boîte de réception';
        $mode=$options[$ticket['kind']==='bug'?'bug':'other'];
        foreach($ticket['diagnostics'] as $label=>$value){
            if($mode==='all'||($mode==='basic'&&in_array($label,$basic,true)))$lines[]='- '.$label.' · '.$value;
        }
        $lines[] = $quote($ticket['title']."\n\n".$ticket['message']);
        if (isset($include['expected'])&&$ticket['expected']) $lines[] = "Résultat attendu\n".$quote($ticket['expected']);
        $lines[] = '';
    }
    return implode("\n", $lines);
}

function feedback_owner_action(string $action, string $method): never {
    if ($method === 'GET') {
        if ($action === 'capture') {
            $number = filter_var($_GET['number'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
            $stored = $number ? query('SELECT screenshot FROM feedback_tickets WHERE number=?',[$number])->fetchColumn() : false;
            $capture = is_string($stored) ? base64_decode($stored,true) : false;
            if (!is_string($capture) || $capture === '') fail('Capture introuvable.',404);
            header('Content-Type: image/jpeg');
            header('Content-Security-Policy: sandbox; default-src \'none\'');
            header('Content-Length: '.strlen($capture));
            if (isset($_GET['download'])) header('Content-Disposition: attachment; filename="feuillet-ticket-'.$number.'.jpg"');
            echo $capture;
            exit;
        }
        [$where,$args] = feedback_filter($_GET);
        if ($action === 'matching') {
            $matches = query('SELECT number FROM feedback_tickets'.$where.' ORDER BY number DESC LIMIT 5001',$args)->fetchAll(PDO::FETCH_COLUMN);
            if (count($matches) > 5000) fail('Affine les filtres pour sélectionner au plus 5 000 demandes.',413);
            json_out(['numbers'=>array_map('intval',$matches)]);
        }
        if ($action === 'list') {
            $total = (int)query('SELECT COUNT(*) FROM feedback_tickets'.$where,$args)->fetchColumn();
            $page = max(1,min(max(1,(int)ceil($total/40)),(int)str_limit($_GET['p']??'1',8)));
            $offset = ($page-1)*40;
            $rows = query('SELECT number,kind,state,title,message,expected,page_url,diagnostics,received_at,screenshot IS NOT NULL AS capture FROM feedback_tickets'.$where." ORDER BY number DESC LIMIT 40 OFFSET $offset",$args)->fetchAll();
            json_out(['tickets'=>array_map('feedback_ticket_row',$rows),'total'=>$total,'page'=>$page]);
        }
    }
    if ($method !== 'POST' || !in_array($action, ['copy','state'],true)) fail('Action indisponible.',405);
    $input = json_in();
    $ids = feedback_ids($input['numbers']??null);
    if ($action === 'state') {
        $state = $input['state']??'';
        if (!is_string($state) || !isset(FEEDBACK_STATES[$state])) fail('État invalide.');
        $pdo = db();
        $pdo->beginTransaction();
        try {
            foreach (array_chunk($ids,200) as $group) {
                $slots = implode(',',array_fill(0,count($group),'?'));
                query("UPDATE feedback_tickets SET state=? WHERE number IN ($slots)",[$state,...$group]);
            }
            $pdo->commit();
        } catch (Throwable $error) { $pdo->rollBack(); throw $error; }
        json_out(['ok'=>true]);
    }
    if (count($ids) > 100) fail('Le lot de copie est trop grand.',413);
    $rows = [];
    foreach (array_chunk($ids,100) as $group) {
        $slots = implode(',',array_fill(0,count($group),'?'));
        $result = query("SELECT number,kind,state,title,message,expected,page_url,diagnostics,received_at,screenshot IS NOT NULL AS capture FROM feedback_tickets WHERE number IN ($slots)",$group)->fetchAll();
        foreach ($result as $row) $rows[] = feedback_ticket_row($row);
    }
    usort($rows,fn($a,$b)=>$b['number'] <=> $a['number']);
    json_out(['text'=>feedback_markdown($rows,feedback_copy_options($input['options']??null)),'count'=>count($rows)]);
}
