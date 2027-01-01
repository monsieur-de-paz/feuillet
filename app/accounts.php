<?php
declare(strict_types=1);

function access_accounts_schema(PDO $pdo): void {
    $suffix = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS access_accounts (
        id VARCHAR(36) PRIMARY KEY, login VARCHAR(48) NOT NULL UNIQUE, name VARCHAR(120) NOT NULL,
        kind VARCHAR(8) NOT NULL, credential VARCHAR(255) NOT NULL, session_key VARCHAR(36) NOT NULL,
        enabled INTEGER NOT NULL, permissions TEXT NOT NULL, version INTEGER NOT NULL, created_at VARCHAR(32) NOT NULL
    )$suffix");
    $pdo->exec("CREATE TABLE IF NOT EXISTS owner_passkeys (
        id VARCHAR(36) PRIMARY KEY, credential_hash CHAR(64) NOT NULL UNIQUE,
        credential_id TEXT NOT NULL, public_key TEXT NOT NULL, owner_handle CHAR(64) NOT NULL,
        origin VARCHAR(300) NOT NULL, label VARCHAR(80) NOT NULL, counter BIGINT NOT NULL,
        created_at VARCHAR(32) NOT NULL, last_used VARCHAR(32), version INTEGER NOT NULL
    )$suffix");
}

// Reserve the login in the same unique namespace as delegated accounts.
// The owner's password stays exclusively in config.php.
function owner_login(): string {
    $sql = "SELECT login FROM access_accounts WHERE id='owner' AND kind='owner'";
    $existing = query($sql)->fetchColumn();
    if ($existing !== false) return $existing;
    foreach (['admin', 'admin-'.bin2hex(random_bytes(5))] as $login) {
        try {
            query("INSERT INTO access_accounts (id,login,name,kind,credential,session_key,enabled,permissions,version,created_at)
                VALUES ('owner',?,'Administrateur','owner','','',0,'[]',1,?)", [$login,now()]);
            return $login;
        } catch (PDOException $error) {
            if ($error->getCode() !== '23000') throw $error;
            $existing = query($sql)->fetchColumn();
            if ($existing !== false) return $existing;
        }
    }
    fail('Impossible de réserver un identifiant.',409);
}

function owner_session(): never {
    session_regenerate_id(true);
    $_SESSION=['admin'=>true,'last_seen'=>time(),'csrf'=>bin2hex(random_bytes(32))];
    json_out(['authenticated'=>true,'owner'=>true,'csrf'=>$_SESSION['csrf'],'name'=>notebook_settings()['title'],'pedagogy_enabled'=>pedagogy_enabled()]);
}

function access_page_index(): array {
    return array_column(query('SELECT id,parent_id,title,space_id,deleted_at FROM pages ORDER BY title,id')->fetchAll(), null, 'id');
}

function access_permissions(array $account): array {
    return json_decode($account['permissions'], true) ?: [];
}

function access_admin_change(string $action, array $input): array {
    need_owner();
    csrf();
    if ($action === 'create') {
        owner_login();
        $login = strtolower(str_limit($input['login'] ?? '', 49));
        $name = str_limit($input['name'] ?? '', 120);
        $kind = $input['kind'] ?? '';
        if (!preg_match('/^[a-z0-9][a-z0-9._-]{2,47}$/D', $login) || !$name || !in_array($kind, ['human','agent','browser'], true)) {
            fail('Indique un nom, un type de compte et un identifiant valide (3 à 48 caractères).');
        }
        $account = ['id'=>uuid(), 'kind'=>$kind];
        $credential = access_new_credential($account);
        try {
            query('INSERT INTO access_accounts (id,login,name,kind,credential,session_key,enabled,permissions,version,created_at) VALUES (?,?,?,?,?,?,1,?,1,?)',
                [$account['id'],$login,$name,$kind,$credential['hash'],uuid(),encoded([]),now()]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') fail('Cet identifiant est déjà utilisé.',409);
            throw $error;
        }
        return ['id'=>$account['id'],'secret'=>$credential['secret']];
    }
    $id = str_limit($input['account'] ?? '', 36);
    $account = query("SELECT * FROM access_accounts WHERE id=? AND kind<>'owner'", [$id])->fetch();
    if (!$account) fail('Compte introuvable.',404);
    $version = filter_var($input['version'] ?? null, FILTER_VALIDATE_INT);
    $secret = null;
    if ($action === 'permissions') {
        if ($account['kind']==='browser') fail('Ce compte a accès à tout le contenu.');
        $grants = $input['permissions'] ?? [];
        // The form sends only selected pages as a list of JSON records.
        if (!is_array($grants) || count($grants) > 250) fail('Sélectionne au maximum 250 pages.');
        $index = access_page_index();
        $permissions = [];
        foreach ($grants as $grant) {
            if (!is_array($grant) || !is_string($grant['id'] ?? null) || !in_array($grant['level'] ?? null, ['read','edit'], true)) fail('Droit de page invalide.');
            $idPage = $grant['id'];
            if (isset($index[$idPage]) && !$index[$idPage]['deleted_at'] && ancestors_active($index[$idPage], $index)) $permissions[$idPage] = $grant['level'];
        }
        $change = query('UPDATE access_accounts SET permissions=?, version=version+1 WHERE id=? AND version=?', [encoded($permissions),$id,$version]);
    } elseif ($action === 'revoke') {
        $change = query('UPDATE access_accounts SET enabled=0, credential=?, session_key=?, version=version+1 WHERE id=? AND version=?', ['',uuid(),$id,$version]);
    } elseif ($action === 'rotate') {
        $credential = access_new_credential($account);
        $change = query('UPDATE access_accounts SET enabled=1, credential=?, session_key=?, version=version+1 WHERE id=? AND version=?', [$credential['hash'],uuid(),$id,$version]);
        $secret = $credential['secret'];
    } else fail('Action inconnue.');
    if ($change->rowCount() !== 1) fail('Ce compte a changé. Recharge les réglages.',409,'conflict');
    return ['id'=>$id,'secret'=>$secret];
}

function access_new_credential(array $account): array {
    $random = bin2hex(random_bytes(24));
    if ($account['kind'] === 'agent') {
        $secret = 'feuillet_'.$account['id'].'.'.$random;
        return ['secret'=>$secret,'hash'=>hash_hmac('sha256',$secret,cfg()['secret'])];
    }
    return ['secret'=>$random,'hash'=>password_hash($random,PASSWORD_DEFAULT)];
}

function access_browser_login(string $login, string $password): void {
    limit_rate('access-login', 12, 900);
    $account = query("SELECT * FROM access_accounts WHERE login=? AND kind IN ('human','browser') AND enabled=1", [strtolower($login)])->fetch();
    $hash = $account['credential'] ?? '$2y$10$56nrTUgVmdO0Z1b6VxuCQO11OUQ81s0sZU5IeSlE7SwJ3/Cj.TXhC';
    if (strlen($password)>128 || !password_verify($password,$hash) || !$account) fail('Identifiant ou mot de passe incorrect.',401);
    if ($account['kind']==='browser' && !access_secure_browser_request()) fail('Une connexion HTTPS est nécessaire.',403);
    session_regenerate_id(true);
    $_SESSION = ['access_id'=>$account['id'],'access_key'=>$account['session_key'],'access_seen'=>time(),'csrf'=>bin2hex(random_bytes(32))];
}

function access_secure_browser_request(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off')
        || (PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'],true));
}

function access_browser_admin(): bool {
    if (empty($_SESSION['access_id']) || !access_secure_browser_request()) return false;
    return (access_session_account()['kind'] ?? '')==='browser';
}

function access_session_account(): ?array {
    static $checked = [];
    if (empty($_SESSION['access_id'])) return null;
    $key = $_SESSION['access_key'] ?? '';
    if (isset($checked[$key])) return $checked[$key];
    $row = query("SELECT * FROM access_accounts WHERE id=? AND kind IN ('human','browser') AND enabled=1", [$_SESSION['access_id']])->fetch();
    if (!$row || ($row['session_key'] !== ($_SESSION['access_key'] ?? '')) || ($_SESSION['access_seen'] ?? 0)<time()-43200) {
        unset($_SESSION['access_id'],$_SESSION['access_key'],$_SESSION['access_seen']);
        return null;
    }
    $_SESSION['access_seen'] = time();
    return $checked[$key] = $row;
}

function access_agent_account(): array {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer (feuillet_([a-f0-9-]{36})\.[a-f0-9]{48})$/iD', $header, $match)) {
        $account = query("SELECT * FROM access_accounts WHERE id=? AND kind='agent' AND enabled=1", [$match[2]])->fetch();
        if ($account && hash_equals($account['credential'],hash_hmac('sha256',$match[1],cfg()['secret']))) return $account;
    }
    limit_rate('access-agent-auth',60,60);
    header('WWW-Authenticate: Bearer realm="Feuillet"');
    fail('Jeton agent invalide ou révoqué.',401,'invalid_token');
}

function access_pages(array $account, string $search = ''): array {
    $permissions = access_permissions($account);
    $index = access_page_index();
    $pages = [];
    foreach ($permissions as $id=>$permission) {
        $row = $index[$id] ?? null;
        if (!$row || $row['deleted_at'] || !ancestors_active($row,$index)) continue;
        if ($search !== '' && mb_stripos($row['title'],$search)===false) continue;
        $pages[] = ['id'=>$id,'title'=>$row['title'],'permission'=>$permission];
    }
    usort($pages,fn($a,$b)=>strnatcasecmp($a['title'],$b['title']));
    return $pages;
}

function access_page_row(array $account, string $id, bool $write=false): array {
    $permission = access_permissions($account)[$id] ?? null;
    if (!$permission) fail('Page introuvable.',404,'not_found');
    $row = query('SELECT * FROM pages WHERE id=? AND deleted_at IS NULL', [$id])->fetch();
    if (!$row || !ancestors_active($row, access_page_index())) fail('Page introuvable.',404,'not_found');
    if ($write && $permission !== 'edit') fail('Cette page est accessible en lecture seule.',403,'read_only');
    return $row;
}

function access_text(array $node): string {
    if (($node['type'] ?? '') === 'text') return $node['text'] ?? '';
    if (($node['type'] ?? '') === 'hardBreak') return "\n";
    $content = $node['content'] ?? [];
    $inline = in_array($node['type'] ?? '', ['paragraph','heading','codeBlock'], true);
    return implode($inline?'':"\n",array_map('access_text',$content));
}

function access_editable_block(array $block): bool {
    if (!in_array($block['type'] ?? '', ['paragraph','heading'], true)) return false;
    foreach ($block['content'] ?? [] as $node) {
        if (!in_array($node['type'] ?? '', ['text','hardBreak'], true) || !empty($node['marks'])) return false;
    }
    return true;
}

function access_view_page(array $account, array $row): array {
    $content = json_decode($row['content'],true);
    $permission = access_permissions($account)[$row['id']];
    $blocks = [];
    foreach ($content['content'] ?? [] as $index=>$block) {
        $text = access_text($block);
        $editable = $permission === 'edit' && access_editable_block($block);
        if ($text!=='' || $editable) $blocks[] = ['index'=>$index,'text'=>$text,'editable'=>$editable];
    }
    return ['id'=>$row['id'],'title'=>$row['title'],'description'=>$row['description'],'version'=>(int)$row['version'],'permission'=>$permission,'blocks'=>$blocks];
}

function access_text_nodes(string $text): array {
    $nodes = [];
    foreach (explode("\n", str_replace(["\r\n","\r"],"\n",$text)) as $i=>$line) {
        if ($i) $nodes[] = ['type'=>'hardBreak'];
        if ($line !== '') $nodes[] = ['type'=>'text','text'=>$line];
    }
    return $nodes;
}

function access_update_page(array $account, string $id, array $input): array {
    $row = access_page_row($account,$id,true);
    $expected = filter_var($input['version'] ?? null, FILTER_VALIDATE_INT);
    if ($expected !== (int)$row['version']) fail('La page a changé. Recharge-la avant de modifier.',409,'conflict');
    $title = $row['title'];
    $description = $row['description'];
    $doc = json_decode($row['content'],true,80,JSON_THROW_ON_ERROR);
    $doc['content'] ??= [];
    foreach (['title'=>255,'description'=>2000,'append'=>18000] as $key=>$limit) {
        if (!array_key_exists($key,$input)) continue;
        if (!is_string($input[$key]) || !mb_check_encoding($input[$key],'UTF-8') || mb_strlen($input[$key])>$limit) fail('Texte invalide ou trop long.');
        if ($key==='title') $title=trim($input[$key]) ?: 'Sans titre';
        elseif ($key==='description') $description=trim($input[$key]);
        elseif (trim($input[$key])!=='') $doc['content'][]=['type'=>'paragraph','content'=>access_text_nodes(trim($input[$key]))];
    }
    if (array_key_exists('replace',$input)) {
        $replace = $input['replace'];
        $index = $replace['index'] ?? null;
        $text = $replace['text'] ?? null;
        if (!is_array($replace) || !is_int($index) || !is_string($text) || !mb_check_encoding($text,'UTF-8') || mb_strlen($text)>18000 ||
            !isset($doc['content'][$index]) || !access_editable_block($doc['content'][$index])) fail('Ce bloc ne peut pas être remplacé.');
        $doc['content'][$index]['content'] = access_text_nodes($text);
    }
    $content=encoded($doc);
    if ($title===$row['title'] && $description===$row['description'] && $content===$row['content']) fail('Aucune modification demandée.');
    $nodes=0;
    $pending=[$doc];
    while ($pending) {
        if (++$nodes>12000) fail('Cette page contient trop de blocs.',413);
        $node=array_pop($pending);
        foreach ($node['content'] ?? [] as $child) $pending[]=$child;
    }
    if (strlen($content)>4*1024*1024) fail('Cette page est trop volumineuse.',413);
    $pdo=db();
    $pdo->beginTransaction();
    try {
        $q=query('UPDATE pages SET title=?,description=?,content=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL AND EXISTS (SELECT id FROM access_accounts WHERE id=? AND enabled=1 AND version=?)',
            [$title,$description,$content,now(),$id,$expected,$account['id'],$account['version']]);
        if ($q->rowCount()!==1) fail('La page ou tes droits ont changé. Recharge-la.',409,'conflict');
        $fresh = query('SELECT * FROM pages WHERE id=?',[$id])->fetch();
        $revision = row_page($fresh);
        $revision['updated_by_account'] = $account['login'];
        revision_save($revision);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    return access_view_page($account,$fresh);
}
