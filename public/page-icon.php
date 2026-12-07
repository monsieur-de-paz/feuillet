<?php
declare(strict_types=1);
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/page-favicon.php';
headers_secure();
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox");
header('Cache-Control: public, max-age=86400');
header('Content-Type: image/svg+xml; charset=utf-8');
echo favicon_svg(str_limit($_GET['icon']??'',64))??file_get_contents(__DIR__.'/favicon.svg');
