<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/feedback.php';

headers_secure();
header('X-Robots-Tag: noindex');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Cross-Origin-Resource-Policy: cross-origin');

try {
    if (!feedback_receiver() || !installed()) fail('La boîte de réception est indisponible.',503);
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'OPTIONS') { http_response_code(204); exit; }
    if ($method !== 'POST') fail('Méthode non autorisée.',405);
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > FEEDBACK_IMAGE_MAX + 65536) fail('Le rapport est trop volumineux.',413);
    json_out(feedback_submit($_POST,$_FILES),201);
} catch (AppError $error) {
    json_out(['error'=>$error->getMessage(),'code'=>$error->errorCode],$error->status);
} catch (Throwable $error) {
    error_log('Feuillet feedback: '.get_class($error));
    json_out(['error'=>'Le retour n’a pas pu être transmis. Réessaie dans un instant.'],500);
}
