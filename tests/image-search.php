<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/bootstrap.php';

function expect(bool $condition,string $message): void {
    if(!$condition)throw new RuntimeException($message);
}
expect(image_search_terms('Un renard roux à Toulouse')===['renard','roux','toulouse'],'French tokenization');
expect(image_search_terms('東京')===['東京'],'Keep non-Latin query terms');
expect(image_search_translation('Photo de bras robotisés')==='robotic arms','French technical translation');
expect(!image_search_is_space('espace de travail')&&image_search_is_space('système solaire'),'Only send space topics to NASA');

$asset=['url'=>'https://example.test/robot.jpg','thumb'=>'https://example.test/thumb.jpg','source_url'=>'https://example.test/robot','provider'=>'openverse'];
$exact=array_merge($asset,['title'=>'A robotics assembly robot','label'=>'Bras robotisé']);
$broad=array_merge($asset,['title'=>'Vacation in Toulouse','source_url'=>'https://example.test/unrelated']);
$duplicate=array_merge($exact,[
    'title'=>'File:Robot.jpg',
    'url'=>'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Robot.jpg/480px-Robot.jpg',
    'thumb'=>'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Robot.jpg/480px-Robot.jpg',
    'source_url'=>'https://commons.wikimedia.org/wiki/File:Robot.jpg',
    'provider'=>'commons',
]);
$also=array_merge($asset,['url'=>'https://upload.wikimedia.org/wikipedia/commons/a/a0/Robot.jpg','title'=>'Robotic arm']);
$results=image_search_rank(['openverse'=>[$broad,$also,$exact],'commons'=>[$duplicate]], [['bras','robotise'],['robotic','arm']]);
expect(count($results)===2,'Discard unrelated items and merge duplicate Commons photos');
expect($results[0]['provider']==='commons','Prefer the resolvable duplicate with Commons attribution');
expect(!isset($results[0]['_text']),'Keep indexing metadata private to the ranking step');
echo "Image search ranking, translation, source selection and duplicates passed.\n";
