<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/calendar.php';
headers_secure();
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
try{
    if(!installed())fail('Calendrier introuvable.',404);
    if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true))fail('Méthode non autorisée.',405);
    $token=$_GET['token']??null;
    $download=isset($_GET['download']);
    $publicOnly=false;
    if($download){
        need_admin();
        session_write_close();
    }else{
        $subscription=calendar_subscription();
        if(!is_string($token)||!preg_match('/\A[a-f0-9]{64}\z/',$token)||!$subscription||!hash_equals($subscription['token'],$token))fail('Calendrier introuvable.',404);
        $publicOnly=$subscription['scope']==='public';
    }
    $content=calendar_ical(calendar_events($publicOnly),notebook_settings()['title'],!$publicOnly);
    header('Cache-Control: private, no-store');
    header('Content-Type: text/calendar; charset=utf-8');
    header('Content-Disposition: '.($download?'attachment':'inline').'; filename="feuillet.ics"');
    if(($_SERVER['REQUEST_METHOD']??'GET')!=='HEAD')echo $content;
}catch(AppError $e){http_response_code($e->status);header('Content-Type: text/plain; charset=utf-8');echo $e->getMessage();}
catch(Throwable $e){error_log('Feuillet calendrier: '.$e->getMessage());http_response_code(500);echo 'Calendrier indisponible.';}
