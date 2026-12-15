<?php
declare(strict_types=1);

function show_file_drop(string $csrf): never {
    $appearance=global_appearance();
    $version=h(FEUILLET_VERSION);
    ?><!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dépôt de fichiers — Feuillet</title>
<link rel="manifest" href="file-drop.webmanifest">
<link rel="icon" href="favicon.svg"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="theme-color" content="#303030">
<link rel="stylesheet" href="utilities.css?v=<?=$version?>">
<link rel="stylesheet" href="interface.css?v=<?=$version?>">
<link rel="stylesheet" href="atelier.css?v=<?=$version?>">
<link rel="stylesheet" href="file-drop.css?v=<?=$version?>">
<link rel="stylesheet" href="theme-toggle.css?v=<?=$version?>">
<link rel="stylesheet" href="pwa.css?v=<?=$version?>">
<link rel="stylesheet" href="typefaces.css?v=<?=$version?>">
</head>
<body class="file-drop-page" data-feuillet-tool="files" data-base-mode="<?=h($appearance['mode'])?>" style="<?=h(appearance_css($appearance))?>">
<header class="drop-topbar">
    <a class="reader-brand" href="index.php?dashboard=1"><?=render_reader_brand()?></a>
    <div class="drop-topbar-actions">
        <button type="button" class="small-button" data-file-drop-install aria-label="Installer le dépôt">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><use href="icons.svg#download"/></svg>
            <span>Installer le dépôt</span>
        </button>
        <?=render_reader_theme_toggle()?>
    </div>
</header>
<div id="file-drop-root" data-csrf="<?=h($csrf)?>" data-max-size="<?=h(upload_limit())?>">
    <main class="utility-workspace drop-workspace" aria-busy="true"><h1>Dépôt de fichiers</h1></main>
</div>
<noscript><p>Active JavaScript pour déposer ou partager un fichier.</p></noscript>
<?=render_powered_by()?>
<script src="theme-colors.js?v=<?=$version?>"></script><script src="theme.js?v=<?=$version?>"></script>
<script type="module" src="assets/file-drop.js?v=<?=$version?>"></script>
<script src="pwa.js?v=<?=$version?>" defer></script>
</body></html><?php
    exit;
}
