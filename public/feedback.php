<?php
declare(strict_types=1);
require_once __DIR__.'/update-guard.php';
require_once __DIR__.'/../app/bootstrap.php';
require_once __DIR__.'/../app/feedback.php';
require_once __DIR__.'/../app/render.php';
headers_secure();
header('X-Robots-Tag: noindex');

$action = str_limit($_GET['action'] ?? '',24);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
try {
    if (!installed() || !feedback_receiver()) fail('Boîte de réception indisponible.',404);
    need_owner();
    if ($method === 'POST') csrf();
    $token = $_SESSION['csrf'];
    session_write_close();
    if ($action !== '') feedback_owner_action($action,$method);
    if ($method !== 'GET') fail('Méthode non autorisée.',405);
} catch (AppError $error) {
    if ($action !== '') json_out(['error'=>$error->getMessage(),'code'=>$error->errorCode],$error->status);
    http_response_code($error->status);
    echo '<!doctype html><html lang="fr"><meta charset="utf-8"><title>Demandes Feuillet</title><p>'.h($error->getMessage()).'</p><a href="index.php?edit=1">Retour à Feuillet</a></html>';
    exit;
} catch (Throwable $error) {
    error_log('Feuillet feedback inbox: '.get_class($error));
    json_out(['error'=>'Les demandes sont temporairement indisponibles.'],500);
}
$appearance = global_appearance();
?>
<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Demandes · Feuillet</title>
<link rel="icon" href="favicon.svg"><link rel="stylesheet" href="typefaces.css"><link rel="stylesheet" href="feedback.css?v=<?=FEUILLET_VERSION?>">
<script defer src="theme-colors.js"></script><script defer src="theme.js"></script><script defer src="feedback-inbox.js?v=<?=FEUILLET_VERSION?>"></script></head>
<body class="feedback-workspace" data-base-mode="<?=h($appearance['mode'])?>" style="<?=h(appearance_css($appearance))?>">
<main class="feedback-inbox" data-feedback-inbox data-token="<?=h($token)?>">
    <a class="feedback-home" href="index.php?dashboard=1">← Retour à Feuillet</a>
    <header class="feedback-heading"><h1>Demandes</h1><p>Les retours envoyés depuis Feuillet, quelle que soit l’installation.</p></header>
    <form class="feedback-filters">
        <label>Rechercher<input name="q" type="search" placeholder="Titre, texte ou #ticket" maxlength="120"></label>
        <label>Type<select name="kind"><option value="">Tous les types</option><?php foreach(FEEDBACK_TYPES as $key=>$label):?><option value="<?=h($key)?>"><?=h($label)?></option><?php endforeach;?></select></label>
        <label>État<select name="state"><option value="">Tous les états</option><?php foreach(FEEDBACK_STATES as $key=>$label):?><option value="<?=h($key)?>"><?=h($label)?></option><?php endforeach;?></select></label>
        <button type="submit" class="feedback-button">Rechercher</button>
    </form>
    <section class="feedback-selection" aria-label="Actions sur les demandes">
        <p data-result aria-live="polite"></p>
        <div class="feedback-actions">
            <button type="button" class="feedback-button" data-select>Tout sélectionner dans ce filtre</button>
            <button type="button" class="feedback-button" data-clear disabled>Vider la sélection</button>
            <label class="feedback-state-action"><span class="feedback-visually-hidden">État de la sélection</span><select data-bulk disabled>
                <option value="">Changer l’état…</option><?php foreach(FEEDBACK_STATES as $key=>$label):?><option value="<?=h($key)?>"><?=h($label)?></option><?php endforeach;?>
            </select></label>
            <button type="button" class="feedback-button feedback-primary" data-copy disabled>Copier la sélection</button>
        </div>
    </section>
    <p class="feedback-notice" role="status" data-notice></p>
    <div class="feedback-tickets" data-tickets aria-busy="true"><p>Chargement des demandes…</p></div>
    <nav class="feedback-pagination" aria-label="Pages de résultats" hidden><button type="button" class="feedback-button" data-prev>Précédent</button><span data-page></span><button type="button" class="feedback-button" data-next>Suivant</button></nav>
    <dialog class="feedback-dialog feedback-copy-dialog" aria-label="Copier les demandes">
        <form method="dialog" class="feedback-dialog-panel"><header><h2>Copier les demandes</h2><button class="feedback-close" aria-label="Fermer">×</button></header>
        <fieldset class="feedback-copy-fields"><legend>Champs à copier</legend>
        <?php foreach(FEEDBACK_COPY_FIELDS as $key=>$label): ?>
            <label><input type="checkbox" name="fields" value="<?=h($key)?>" checked><?=h($label)?></label>
        <?php endforeach; ?>
        </fieldset>
        <div class="feedback-copy-modes">
        <?php foreach(['bug'=>'Rapports de bug','other'=>'Évolutions et orthographe'] as $key=>$label): ?>
        <label><?=h($label)?><select name="<?=h($key)?>">
            <option value="none" <?=$key==='other'?'selected':''?>>Sans informations techniques</option>
            <option value="basic">Version, navigateur et système</option>
            <option value="all" <?=$key==='bug'?'selected':''?>>Toutes les informations techniques</option>
        </select></label>
        <?php endforeach; ?>
        </div>
        <label>Aperçu Markdown<textarea rows="9" readonly data-copy-text></textarea></label>
        <p role="status" class="feedback-notice" data-copy-status></p>
        <footer><button type="button" class="feedback-button feedback-primary" data-copy-confirm>Copier le texte</button></footer>
        </form>
    </dialog>
    <noscript><p>Active JavaScript pour ouvrir les demandes.</p></noscript>
</main></body></html>
