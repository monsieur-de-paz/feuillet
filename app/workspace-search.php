<?php
declare(strict_types=1);

function workspace_maps(array $node): Generator {
    if (($node['type'] ?? '') === 'mindMap' && is_array($node['attrs']['map']['nodes'] ?? null)) {
        yield $node['attrs']['map'];
    }
    foreach ($node['content'] ?? [] as $child) {
        if (is_array($child)) yield from workspace_maps($child);
    }
}

function workspace_map_item(): array {
    $page = get_page(str_limit($_GET['id'] ?? '',36));
    $version=str_limit($_GET['version'] ?? '',12);
    if ($version!=='' && $version!==(string)$page['version']) fail('Cette page a changé. Relance la recherche de cartes.',409,'conflict');
    $index = filter_var($_GET['index'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>0]]);
    $current=0;
    foreach (workspace_maps($page['content']) as $map) {
        if ($current++ === $index) return ['map'=>$map,'page_title'=>$page['title']];
    }
    fail('Carte mentale introuvable.',404);
}

function workspace_map_preview(array $nodes): array {
    $preview=[];
    foreach (array_slice($nodes,0,18) as $node) {
        $preview[]=['id'=>$node['id'],'parent'=>$node['parent']??'','x'=>$node['x']??0,'y'=>$node['y']??0];
    }
    return $preview;
}

function workspace_search_fold(string $value): string {
    $value=mb_strtolower($value,'UTF-8');
    if (class_exists(Normalizer::class)) $value=Normalizer::normalize($value,Normalizer::FORM_D) ?: $value;
    $value=strtr($value,[
        'à'=>'a','â'=>'a','ä'=>'a','á'=>'a','ã'=>'a','å'=>'a','æ'=>'ae','ç'=>'c',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ñ'=>'n',
        'ò'=>'o','ó'=>'o','ô'=>'o','ö'=>'o','õ'=>'o','œ'=>'oe','ù'=>'u','ú'=>'u','û'=>'u','ü'=>'u','ÿ'=>'y',
    ]);
    return preg_replace('/\p{Mn}+/u','',$value) ?? $value;
}

function workspace_video_poster(string $url): ?string {
    $source=video_embed_source($url);
    if (!$source) return null;
    if ($source['label']==='YouTube' && preg_match('~^https://www.youtube-nocookie.com/embed/([A-Za-z0-9_-]{11})(?:\?|$)~D',$source['src'],$match)) {
        return 'https://i.ytimg.com/vi/'.$match[1].'/mqdefault.jpg';
    }
    return null;
}

function workspace_search(string $queryText, string $type): array {
    $types=['page','image','video','audio','file','link','database','row','map'];
    if ($type!=='' && !in_array($type,$types,true)) fail('Type de recherche inconnu.');
    $terms=preg_split('/\s+/u',workspace_search_fold($queryText),-1,PREG_SPLIT_NO_EMPTY) ?: [];
    $query=implode(' ',$terms);
    $score=static function(string $title,string $detail) use ($terms,$query): int {
        if (!$terms) return 1;
        $name=workspace_search_fold($title);
        if ($name===$query) return 5;
        if (str_starts_with($name,$query)) return 4;
        if (str_contains($name,$query)) return 3;
        $all=$name.' '.workspace_search_fold($detail);
        foreach ($terms as $term) if (!str_contains($all,$term)) return 0;
        return 2;
    };
    $results=[];
    $wants=static fn(string $kind): bool => $type==='' || $type===$kind || ($type==='database' && $kind==='row');
    $add=static function(string $kind,string $id,string $title,string $detail,array $extra=[],string $body='') use (&$results,$wants,$score): void {
        if (!$wants($kind) || !($value=$score($title,$detail.' '.$body))) return;
        $key=$kind.'|'.$id;
        $results[$kind][$key]=['id'=>$id,'type'=>$kind,'title'=>$title,'detail'=>$detail,'rank'=>$value]+$extra;
        if (count($results[$kind])>=100) {
            uasort($results[$kind],static fn($a,$b)=>$b['rank']<=>$a['rank']);
            $results[$kind]=array_slice($results[$kind],0,50,true);
        }
    };
    $fileNames=[];$posters=[];
    if ($type==='' || in_array($type,['image','audio','video','file','row','database'],true)) {
        foreach (query('SELECT id,name,mime,description FROM files ORDER BY created_at DESC,id') as $file) {
            $fileNames[$file['id']]=$file['name'];
            $kind=explode('/',$file['mime'],2)[0];
            if (!in_array($kind,['image','audio','video'],true)) $kind='file';
            $description=$file['description']??'';
            $add($kind,$file['id'],$file['name'],$description!==''?str_limit($description,170):$file['mime'],['file_id'=>$file['id'],'mime'=>$file['mime']],$description);
        }
    }
    if ($type==='' || in_array($type,['page','link','video','map'],true)) {
        $pages=page_rows();
        foreach ($pages as $page) {
            if ($page['deleted_at'] || !ancestors_active($page,$pages)) continue;
            $doc=json_decode($page['content'],true);
            if (!is_array($doc)) continue;
            $add('page',$page['id'],$page['title'] ?: 'Sans titre','Page',[],
                $wants('page') && $terms ? $page['description'].' '.$page['tags'].' '.document_text($doc) : '');
            if ($wants('map')) {
                $index=0;
                foreach (workspace_maps($doc) as $map) {
                    $title=$map['title'] ?: 'Carte mentale';
                    $body='';
                    foreach ($map['nodes'] as $idea) $body.=' '.($idea['text']??'').' '.($idea['note']??'').' '.($idea['content']??'');
                    $add('map',$page['id'].':'.$index,$title,$page['title'],['page_id'=>$page['id'],'index'=>$index,'page_version'=>(int)$page['version'],'idea_count'=>count($map['nodes']),'preview'=>workspace_map_preview($map['nodes'])],$body);
                    $index++;
                }
            }
            if (!$wants('video') && !$wants('link')) continue;
            $addLink=static function(string $kind,mixed $raw,mixed $label) use ($add,$page): void {
                $url=safe_url($raw);
                if (!preg_match('~^https?://~i',$url)) return;
                $extra=['url'=>$url,'page_id'=>$page['id']];
                if ($kind==='video' && ($poster=workspace_video_poster($url))) $extra['poster_url']=$poster;
                $add($kind,hash('sha256',$page['id'].'|'.$url),str_limit($label,300) ?: $url,$page['title'],$extra,$url);
            };
            $addLink('link',$page['source_url'],$page['source_name']);
            $walk=static function(array $node) use (&$walk,$addLink,&$posters): void {
                $attrs=$node['attrs']??[];
                $kind=$node['type']??'';
                if ($kind==='fileBlock' && !empty($attrs['fileId']) && !empty($attrs['posterId'])) {
                    $posters[$attrs['fileId']] ??= $attrs['posterId'];
                }
                if (in_array($kind,['bookmark','buttonLink','webVideo'],true)) {
                    $addLink($kind==='webVideo'?'video':'link',$attrs['href']??$attrs['url']??'', $attrs['title']??$attrs['label']??'');
                }
                foreach ($node['marks']??[] as $mark) {
                    if (($mark['type']??'')==='link') $addLink('link',$mark['attrs']['href']??'', $node['text']??'');
                }
                if ($kind==='mindMap') foreach ($attrs['map']['nodes']??[] as $idea) {
                    $addLink('link',$idea['url']??'',$idea['text']??'');
                    foreach ($idea['media']??[] as $medium) {
                        if (in_array($medium['kind']??'',['link','video'],true)) $addLink($medium['kind'],$medium['url']??'',$medium['title']??'');
                    }
                }
                foreach ($node['content']??[] as $child) if (is_array($child)) $walk($child);
            };
            $walk($doc);
            if ($page['visibility']==='public' && $page['published']) {
                $snapshot=json_decode($page['published'],true);
                if (is_array($snapshot['content']??null) && $snapshot['content']!==$doc) $walk($snapshot['content']);
            }
        }
    }
    if ($wants('database') || $wants('row')) {
        $properties=[];
        foreach (query('SELECT id,db_id,name,type FROM collection_properties') as $property) $properties[$property['db_id']][$property['id']]=$property;
        foreach (query('SELECT id,name FROM collections ORDER BY updated_at DESC,id') as $table) {
            $columns=$properties[$table['id']]??[];
            $add('database',$table['id'],$table['name'],'Base de données',[],implode(' ',array_column($columns,'name')));
        }
        $relationLabels=[];$derived=[];$hasRelations=false;$titleIds=[];$computed=[];
        foreach ($properties as $dbId=>$columns) foreach ($columns as $column) {
            if ($column['type']==='title') $titleIds[$dbId]=$column['id'];
            if (in_array($column['type'],['formula','rollup'],true)) $computed[$dbId]=true;
            if ($column['type']==='relation') $hasRelations=true;
        }
        if ($terms && $hasRelations) {
            foreach (query('SELECT id,db_id,values_json FROM collection_rows') as $row) {
                $values=json_decode($row['values_json'],true) ?: [];
                $relationLabels[$row['id']]=str_limit($values[$titleIds[$row['db_id']]??'']??'',160);
            }
        }
        foreach (query('SELECT r.id,r.db_id,r.values_json,r.created_at,c.name FROM collection_rows r JOIN collections c ON c.id=r.db_id ORDER BY r.updated_at DESC,r.id') as $row) {
            $values=json_decode($row['values_json'],true) ?: [];
            $dbId=$row['db_id'];
            if ($terms && isset($computed[$dbId])) {
                if (!isset($derived[$dbId])) $derived[$dbId]=array_column(database_compute_rows($dbId),'derived','id');
                $values=array_replace($values,$derived[$dbId][$row['id']]??[]);
            }
            $title='';$body=$row['created_at'].' '.database_created_display($row['created_at']);$matchText='';
            foreach ($values as $key=>$value) {
                $column=$properties[$row['db_id']][$key]??null;
                if (!$column || $value===null || $value===[]) continue;
                if ($column['type']==='relation') $value=array_map(static fn($id)=>$relationLabels[$id]??'',array_filter((array)$value,'is_string'));
                if ($column['type']==='files') $value=array_map(static fn($id)=>$fileNames[$id]??'',array_filter((array)$value,'is_string'));
                if (is_array($value)) $value=implode(', ',array_filter($value,'is_scalar'));
                if (is_bool($value)) $value=$value?'Oui Coché':'Non';
                if (!is_scalar($value)) continue;
                $text=(string)$value;
                if ($column['type']==='title') $title=$text;
                if ($matchText==='' && $terms && $score($text,'')>0) $matchText=$column['name'].' · '.str_limit($text,100);
                $body.=' '.$column['name'].' '.$text;
            }
            $add('row',$row['id'],$title ?: 'Ligne sans titre',$row['name'].($matchText?' · '.$matchText:''),['database_id'=>$row['db_id']],$body);
        }
    }
    foreach ($results['video']??[] as $key=>$video) {
        if (isset($video['file_id'],$posters[$video['file_id']])) $results['video'][$key]['poster_id']=$posters[$video['file_id']];
    }
    $list=[];
    foreach ($results as $items) {
        uasort($items,static fn($a,$b)=>$b['rank']<=>$a['rank']);
        array_push($list,...array_values(array_slice($items,0,$type===''?10:50)));
    }
    usort($list,static fn($a,$b)=>$b['rank']<=>$a['rank']);
    return ['results'=>array_map(static function($item){unset($item['rank']);return $item;},$list)];
}
