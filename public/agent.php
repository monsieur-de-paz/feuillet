<?php
declare(strict_types=1);

require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
headers_secure();
header('X-Robots-Tag: noindex');

function agent_tools(bool $canEdit): array {
    $id=['type'=>'string','description'=>'Identifiant renvoyé par feuillet_list_pages.'];
    $tool=static function(string $name,string $description,array $properties,array $required,bool $readOnly): array {
        return ['name'=>$name,'description'=>$description,
            'inputSchema'=>['type'=>'object','properties'=>(object)$properties,'required'=>$required,'additionalProperties'=>false],
            'annotations'=>['readOnlyHint'=>$readOnly,'destructiveHint'=>!$readOnly,'idempotentHint'=>$readOnly,'openWorldHint'=>false]];
    };
    $tools=[
        $tool('feuillet_list_pages','Lister les pages autorisées ou rechercher par titre.', ['query'=>['type'=>'string']],[],true),
        $tool('feuillet_read_page','Lire le titre, la description et les blocs textuels du brouillon autorisé.', ['id'=>$id],['id'],true),
    ];
    if ($canEdit) $tools[]=$tool('feuillet_edit_page','Modifier le brouillon autorisé. Transmettre la version lue, puis au moins un champ à modifier. Les blocs modifiables sont indiqués à la lecture. Cette opération ne publie pas la page.', [
        'id'=>$id,'version'=>['type'=>'integer'],'title'=>['type'=>'string'],'description'=>['type'=>'string'],
        'append'=>['type'=>'string','description'=>'Texte à ajouter en fin de page'],
        'replace'=>['type'=>'object','properties'=>['index'=>['type'=>'integer'],'text'=>['type'=>'string']],'required'=>['index','text'],'additionalProperties'=>false],
    ],['id','version'],false);
    return $tools;
}

function agent_call(array $account,string $name,array $args): array {
    $fields=match ($name) {
        'feuillet_list_pages'=>['query'],
        'feuillet_read_page'=>['id'],
        'feuillet_edit_page'=>['id','version','title','description','append','replace'],
        default=>fail('Outil inconnu.',404,'unknown_tool'),
    };
    if (array_diff(array_keys($args),$fields)) fail('Une option demandée est inconnue.');
    $id=str_limit($args['id'] ?? '',36);
    return match ($name) {
        'feuillet_list_pages'=>['pages'=>access_pages($account,str_limit($args['query'] ?? '',120))],
        'feuillet_read_page'=>access_view_page($account,access_page_row($account,$id)),
        'feuillet_edit_page'=>access_update_page($account,$id,$args),
    };
}

function agent_rpc_error(mixed $id,int $code,string $message,int $status=200): never {
    json_out(['jsonrpc'=>'2.0','id'=>$id,'error'=>['code'=>$code,'message'=>$message]],$status);
}
try {
    if (!installed()) fail('Installation nécessaire.',503);
    if (!empty($_SERVER['HTTP_ORIGIN'])) fail('Cette interface accepte les clients serveur.',403);
    $local = PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR']??'', ['127.0.0.1','::1'],true);
    if (!$local && (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS']==='off')) fail('Une connexion HTTPS est nécessaire.',403);
    $account=access_agent_account();
    limit_rate('access-agent-'.$account['id'],120,60);
    if (($_SERVER['REQUEST_METHOD'] ?? '')!=='POST') {
        header('Allow: POST');
        fail('Flux SSE indisponible sur ce point d’accès.',405);
    }
    $message=json_in();
    $method=$message['method'] ?? null;
    $params=$message['params'] ?? [];
    $id=$message['id'] ?? null;
    if (($message['jsonrpc'] ?? '')!=='2.0' || !is_string($method) || !is_array($params) ||
        (array_key_exists('id',$message) && !is_string($id) && !is_int($id))) agent_rpc_error(null,-32600,'Requête JSON-RPC invalide.',400);
    $versions=['2025-11-25','2025-06-18','2025-03-26'];
    $protocol=$_SERVER['HTTP_MCP_PROTOCOL_VERSION'] ?? '2025-03-26';
    if ($method!=='initialize' && !in_array($protocol,$versions,true)) agent_rpc_error($id,-32600,'Version MCP incompatible.',400);
    if ($id===null) {
        if (!str_starts_with($method,'notifications/')) agent_rpc_error(null,-32600,'Identifiant de requête manquant.',400);
        http_response_code(202);
        exit;
    }
    if ($method==='initialize') {
        $requested=$params['protocolVersion'] ?? '';
        $result=['protocolVersion'=>in_array($requested,$versions,true)?$requested:$versions[0],
            'capabilities'=>['tools'=>(object)[]],'serverInfo'=>['name'=>'Feuillet','version'=>FEUILLET_VERSION],
            'instructions'=>'Agir uniquement dans les pages et avec les droits attribués à ce compte. Les écritures restent en brouillon.'];
    } elseif ($method==='ping') $result=(object)[];
    elseif ($method==='tools/list') $result=['tools'=>agent_tools(in_array('edit',access_permissions($account),true))];
    elseif ($method==='tools/call') {
        $name=$params['name'] ?? '';
        $args=$params['arguments'] ?? [];
        if (!is_string($name) || !is_array($args)) agent_rpc_error($id,-32602,'Arguments invalides.');
        try {
            $data=agent_call($account,$name,$args);
            $result=['structuredContent'=>$data,'content'=>[['type'=>'text','text'=>encoded($data)]]];
        } catch (AppError $error) {
            if ($error->errorCode==='unknown_tool') agent_rpc_error($id,-32602,$error->getMessage());
            $result=['isError'=>true,'content'=>[['type'=>'text','text'=>$error->getMessage()]]];
        }
    } else agent_rpc_error($id,-32601,'Méthode inconnue.');
    json_out(['jsonrpc'=>'2.0','id'=>$id,'result'=>$result]);
} catch (AppError $error) { json_out(['error'=>$error->getMessage(),'code'=>$error->errorCode],$error->status); }
catch (Throwable $error) {
    error_log('Feuillet MCP: '.$error->getMessage());
    json_out(['error'=>'Le serveur n’a pas pu traiter cette demande.'],500);
}
