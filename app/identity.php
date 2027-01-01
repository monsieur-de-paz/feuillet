<?php
declare(strict_types=1);

use lbuchs\WebAuthn\WebAuthn;

function identity_handle(): string {
    // A password reset also invalidates all previously enrolled keys.
    return hash_hmac('sha256','owner:'.cfg()['password_hash'],cfg()['secret']);
}

function identity_settings(): array {
    $keys = query('SELECT id,label,created_at,last_used,origin FROM owner_passkeys WHERE owner_handle=? ORDER BY created_at DESC',
        [identity_handle()])->fetchAll();
    return ['login'=>owner_login(),'keys'=>$keys];
}

function identity_binary(mixed $value, int $limit=4096): string {
    if (!is_string($value) || strlen($value)>$limit || !preg_match('/^[a-zA-Z0-9_-]+$/D',$value)) fail('Réponse de la clé illisible.');
    $bytes = base64_decode(strtr($value,'-_','+/'),true);
    if ($bytes===false) fail('Réponse de la clé illisible.');
    return $bytes;
}

function identity_dispatch(string $action, string $method): never {
    if (!in_array($action,['identity_sign_options','identity_sign'],true)) need_owner();
    if ($action==='identity_settings' && $method==='GET') json_out(identity_settings());
    if ($method!=='POST') fail('Méthode non autorisée.',405);
    csrf();
    $input = json_in();
    if (in_array($action,['identity_rename','identity_register_options','identity_remove'],true)) {
        limit_rate('identity-confirm',10,900);
        if (!is_string($input['password']??null) || strlen($input['password'])>128 || !password_verify($input['password'],cfg()['password_hash'])) fail('Mot de passe incorrect.',401);
    }
    if ($action==='identity_rename') {
        $login = strtolower(str_limit($input['login']??'',49));
        if (!preg_match('/^[a-z0-9][a-z0-9._-]{2,47}$/D',$login)) fail('Utilise 3 à 48 caractères, lettres, chiffres, point, tiret ou tiret bas.');
        owner_login();
        try {
            query("UPDATE access_accounts SET login=? WHERE id='owner' AND kind='owner'",[$login]);
        } catch (PDOException $error) {
            if ($error->getCode()==='23000') fail('Cet identifiant est déjà pris.',409);
            throw $error;
        }
        json_out(identity_settings());
    }
    if ($action==='identity_remove') {
        query('DELETE FROM owner_passkeys WHERE id=? AND owner_handle=?',[str_limit($input['id']??'',36),identity_handle()]);
        json_out(identity_settings());
    }
    if (!in_array($action,['identity_sign_options','identity_sign','identity_register_options','identity_register'],true)) fail('Action inconnue.',404);
    $host = strtolower($_SERVER['HTTP_HOST']??'');
    $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off';
    if (!preg_match('/^([a-z0-9.-]{1,253})(?::[0-9]{1,5})?$/D',$host,$parts) || (!$secure && $parts[1]!=='localhost')) {
        fail('Les clés d’accès nécessitent HTTPS ou localhost.',403);
    }
    $origin = ($secure?'https://':'http://').$host;
    if (($_SERVER['HTTP_ORIGIN']??'')!==$origin) fail('Origine de connexion incorrecte.',403);
    if (!extension_loaded('openssl')) fail('Active OpenSSL sur le serveur pour utiliser les clés d’accès.',503);
    require_once __DIR__.'/webauthn/WebAuthn.php';
    $web = new WebAuthn('Feuillet',$parts[1],['none'],true);
    $register = str_starts_with($action,'identity_register');
    $handle = identity_handle();
    if (str_ends_with($action,'_options')) {
        limit_rate('identity-options',40,300);
        if ($register) {
            $ids = query('SELECT credential_id FROM owner_passkeys WHERE owner_handle=? AND origin=?',[$handle,$origin])->fetchAll(PDO::FETCH_COLUMN);
            if (count($ids)>=20) fail('Supprime une ancienne clé avant d’en ajouter une autre.');
            $options = $web->getCreateArgs(hex2bin($handle),owner_login(),'Feuillet · '.owner_login(),90,true,true,null,array_map('base64_decode',$ids));
            unset($options->publicKey->extensions);
        } else {
            if (($input['automatic'] ?? false) === true) {
                if (empty($input['id'])) json_out(['available'=>false]);
                $remembered = hash('sha256',identity_binary($input['id'],2048));
                if (!query('SELECT 1 FROM owner_passkeys WHERE credential_hash=? AND owner_handle=? AND origin=?',
                    [$remembered,$handle,$origin])->fetchColumn()) json_out(['available'=>false]);
            }
            // Discoverable credentials. Never expose the owner's login or list of keys.
            $options = $web->getGetArgs(timeout:90,requireUserVerification:true);
        }
        $_SESSION['identity_challenge'] = ['register'=>$register,'expires'=>time()+120,'origin'=>$origin,
            'remembered'=>$remembered??null,'handle'=>$handle,'value'=>$web->getChallenge()->getBinaryString()];
        json_out(['publicKey'=>$options->publicKey]);
    }

    $pending = $_SESSION['identity_challenge']??null;
    unset($_SESSION['identity_challenge']);
    if (!$pending || $pending['register']!==$register || $pending['origin']!==$origin || $pending['handle']!==$handle || $pending['expires']<time()) {
        fail('Demande expirée. Relance la vérification.',401);
    }
    $client = identity_binary($input['clientDataJSON']??null,16384);
    $data = json_decode($client,true);
    if (($data['origin']??null)!==$origin || ($data['crossOrigin']??false)!==false) fail('Origine de la clé invalide.',403);
    $id = identity_binary($input['id']??null,2048);
    $hash = hash('sha256',$id);
    if ($register) {
        $attestation = identity_binary($input['attestationObject']??null,65536);
        try {
            $key = $web->processCreate($client,$attestation,$pending['value'],true,true);
        } catch (Throwable) { fail('La création de cette clé n’a pas pu être vérifiée.'); }
        if (!hash_equals($key->credentialId,$id)) fail('Clé incohérente.');
        try {
            query('INSERT INTO owner_passkeys (id,credential_hash,credential_id,public_key,owner_handle,origin,label,counter,created_at,version)
                VALUES (?,?,?,?,?,?,?,?,?,1)',[uuid(),$hash,base64_encode($id),$key->credentialPublicKey,$handle,$origin,
                str_limit($input['label']??'',80)?:'Clé d’accès',$key->signatureCounter??0,now()]);
        } catch (PDOException $error) {
            if ($error->getCode()==='23000') fail('Cette clé est déjà enregistrée.',409);
            throw $error;
        }
        json_out(identity_settings());
    }

    $key = query('SELECT * FROM owner_passkeys WHERE credential_hash=? AND owner_handle=? AND origin=?',[$hash,$handle,$origin])->fetch();
    // With allowCredentials the authenticator may omit userHandle. The challenge
    // must then be bound to the exact credential already checked for this owner.
    $expected = $pending['remembered'] ?? null;
    if (!$key || ($expected !== null && !hash_equals($expected,$hash)) ||
        (($expected === null || isset($input['userHandle'])) &&
         !hash_equals(hex2bin($handle),identity_binary($input['userHandle']??null)))) fail('Clé inconnue ou révoquée.',401);
    $authData = identity_binary($input['authenticatorData']??null,16384);
    $signature = identity_binary($input['signature']??null);
    try {
        $web->processGet($client,$authData,$signature,$key['public_key'],$pending['value'],(int)$key['counter'],true,true);
    } catch (Throwable) { fail('Impossible de vérifier cette clé d’accès.',401); }
    $changed = query('UPDATE owner_passkeys SET last_used=?,counter=?,version=version+1 WHERE id=? AND version=?',
        [now(),$web->getSignatureCounter()??0,$key['id'],$key['version']]);
    if ($changed->rowCount()!==1) fail('La clé a changé. Réessaie.',409);
    owner_session();
}
