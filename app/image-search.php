<?php
declare(strict_types=1);
/** Openverse is queried anonymously; downloads are re-resolved server-side and DNS pinned. */
function image_public_ip(string $ip): bool {
    if(!filter_var($ip,FILTER_VALIDATE_IP,FILTER_FLAG_NO_PRIV_RANGE|FILTER_FLAG_NO_RES_RANGE))return false;
    $packed=inet_pton($ip);$v6=strlen($packed)===16;
    if($v6 && (ord($packed[0])&0xe0)!==0x20)return false;
    $ranges=$v6?['2001::/23','2001:db8::/32','2002::/16','3fff::/20']:['0.0.0.0/8','100.64.0.0/10','192.0.0.0/24','192.0.2.0/24','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3'];
    foreach($ranges as $range){[$network,$bits]=explode('/',$range);$other=inet_pton($network);$whole=intdiv((int)$bits,8);$rest=(int)$bits%8;if(substr($packed,0,$whole)===substr($other,0,$whole)&&(!$rest||((ord($packed[$whole])^ord($other[$whole]))&(0xff<<(8-$rest)))===0))return false;}
    return true;
}
function image_remote_address(string $url): array {
    if(strlen($url)>8000 || preg_match('/[\x00-\x20\x7f<>"\\\\]/',$url))fail('Adresse distante refusée.');
    $p=parse_url($url);$host=strtolower($p['host']??'');
    if(($p['scheme']??'')!=='https'||!$host||isset($p['user'])||isset($p['pass'])||isset($p['port'])||filter_var(trim($host,'[]'),FILTER_VALIDATE_IP)||!preg_match('/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/D',$host))fail('Adresse d’image refusée.');
    $records=dns_get_record($host,DNS_A|DNS_AAAA);$ips=[];
    foreach($records?:[] as $r){$ip=$r['ip']??$r['ipv6']??null;if(!$ip)continue;if(!image_public_ip($ip))fail('Adresse d’image refusée.');$ips[]=$ip;}
    if(!$ips)fail('Serveur d’image introuvable.',502);
    return [$host,$ips[0]];
}
function image_remote_fetch(string $url,int $maximum=2097152,int $timeout=15): string {
    if(!extension_loaded('curl'))fail('L’extension PHP cURL est nécessaire à la recherche d’images.',503);
    for($hop=0;$hop<4;$hop++){
        [$host,$ip]=image_remote_address($url);$data='';$location='';$c=curl_init($url);
        curl_setopt_array($c,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>$timeout,CURLOPT_PROXY=>'',CURLOPT_RESOLVE=>[$host.':443:'.(str_contains($ip,':')?'['.$ip.']':$ip)],CURLOPT_USERAGENT=>'Feuillet/'.FEUILLET_VERSION.' (https://github.com/monsieur-de-paz/feuillet)',CURLOPT_HEADERFUNCTION=>function($c,$line)use(&$location){if(str_starts_with(strtolower($line),'location:'))$location=trim(substr($line,9));return strlen($line);},CURLOPT_WRITEFUNCTION=>function($c,$chunk)use(&$data,$maximum){if(strlen($data)+strlen($chunk)>$maximum)return 0;$data.=$chunk;return strlen($chunk);}]);
        $ok=curl_exec($c);$status=curl_getinfo($c,CURLINFO_RESPONSE_CODE);unset($c);
        if($ok===false)fail('La source d’image est temporairement indisponible.',502,'image_source_unavailable');
        if(in_array($status,[301,302,303,307,308],true)&&$location){
            if(str_starts_with($location,'/'))$location='https://'.$host.$location;
            $url=$location;continue;
        }
        if($status!==200)fail('La source d’image est temporairement indisponible.',502,'image_source_unavailable');return $data;
    }
    fail('Trop de redirections de la source d’image.',502);
}
function openverse_api(string $path): array {
    $data=image_remote_fetch('https://api.openverse.org/v1/images/'.$path,2097152,6);
    try{$json=json_decode($data,true,80,JSON_THROW_ON_ERROR);}catch(Throwable){fail('Réponse Openverse invalide.',502);}return $json;
}
function openverse_image(array $r): ?array {
    if(!preg_match('/^[a-f0-9-]{36}$/D',$r['id']??'')||!in_array($r['license']??'',['by','by-sa','cc0','pdm'],true)||!empty($r['mature']))return null;
    $url=safe_url($r['url']??'');$thumb=safe_url($r['thumbnail']??'');if(!str_starts_with($url,'https://')||!str_starts_with($thumb,'https://'))return null;
    $tags=[];foreach(array_slice($r['tags']??[],0,40) as $tag)if(is_string($tag['name']??null))$tags[]=$tag['name'];
    return ['_text'=>implode(' ',$tags),'provider'=>'openverse','id'=>$r['id'],'title'=>str_limit($r['title']??'Image',240),'url'=>$url,'thumb'=>$thumb,'source_url'=>safe_url($r['foreign_landing_url']??''),'author'=>str_limit($r['creator']??'',2000),'license'=>strtoupper($r['license']).' '.str_limit($r['license_version']??'',20),'license_url'=>safe_url($r['license_url']??''),'source_name'=>'Openverse · '.str_limit($r['source']??$r['provider']??'',80)];
}
function nasa_images(array $parameters): array {
    $raw=image_remote_fetch('https://images-api.nasa.gov/search?'.http_build_query($parameters+['media_type'=>'image','page_size'=>18]),2097152,6);
    try{$json=json_decode($raw,true,80,JSON_THROW_ON_ERROR);}catch(Throwable){fail('Réponse NASA invalide.',502);}
    return nasa_image_results($json);
}
function nasa_image_results(array $json): array {
    $results=[];foreach($json['collection']['items']??[] as $item){$data=$item['data'][0]??[];$id=$data['nasa_id']??'';$url=$item['links'][0]['href']??'';
        if(!is_string($id)||!preg_match('/^[a-zA-Z0-9_.-]{1,200}$/D',$id)||parse_url($url,PHP_URL_SCHEME)!=='https'||parse_url($url,PHP_URL_HOST)!=='images-assets.nasa.gov')continue;
        $results[]=['_text'=>str_limit($data['description']??'',700).' '.implode(' ',array_filter($data['keywords']??[],'is_string')),'provider'=>'nasa','id'=>$id,'title'=>str_limit($data['title']??$id,240),'url'=>$url,'thumb'=>$url,'source_url'=>'https://images.nasa.gov/details/'.$id,'author'=>str_limit($data['photographer']??$data['secondary_creator']??('NASA / '.($data['center']??'')),2000),'license'=>'Conditions NASA','license_url'=>'https://www.nasa.gov/nasa-brand-center/images-and-media/','source_name'=>'NASA Images'];
    }return $results;
}
/** A word index is shared by query expansion and result ranking. */
function image_search_words(string $text): array {
    $text=strtr(mb_strtolower($text,'UTF-8'),[
        'à'=>'a','á'=>'a','â'=>'a','ä'=>'a','ã'=>'a','å'=>'a','æ'=>'ae','ç'=>'c',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','ì'=>'i','í'=>'i','î'=>'i','ï'=>'i','ñ'=>'n',
        'ò'=>'o','ó'=>'o','ô'=>'o','ö'=>'o','ø'=>'o','œ'=>'oe','ù'=>'u','ú'=>'u','û'=>'u','ü'=>'u','ý'=>'y','ÿ'=>'y',
    ]);
    return preg_split('/[^\pL\pN]+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
}
function image_search_terms(string $text): array {
    $stop=['le','la','les','de','du','des','d','l','un','une','et','a','au','aux','en','sur','avec','the','of','and','in','image','photo','illustration','file','jpg','jpeg','png','svg','webp'];
    return array_values(array_unique(array_diff(image_search_words($text),$stop)));
}
function image_search_translation(string $query): string {
    $phrases=[
        'bras robotise'=>'robotic arm','bras robotises'=>'robotic arms','robot industriel'=>'industrial robot',
        'renard roux'=>'red fox','pont suspendu'=>'suspension bridge','panneau solaire'=>'solar panel',
        'panneaux solaires'=>'solar panels','imprimante 3d'=>'3d printer','impression 3d'=>'3d printing',
        'circuit electrique'=>'electric circuit','chaine energie'=>'energy chain','eolienne en mer'=>'offshore wind turbine',
        'systeme solaire'=>'solar system','voie lactee'=>'milky way','carte micro bit'=>'micro bit',
        'carte electronique'=>'circuit board','objets connectes'=>'internet of things','levee du soleil'=>'sunrise',
        'lever du soleil'=>'sunrise','coucher du soleil'=>'sunset','tour eiffel'=>'eiffel tower',
        'machine vapeur'=>'steam engine','centrale hydroelectrique'=>'hydroelectric power plant',
    ];
    $words=[
        'robotique'=>'robotics','robotise'=>'robotic','robotises'=>'robotic','bras'=>'arm','engrenage'=>'gear','engrenages'=>'gears',
        'moteur'=>'motor','capteur'=>'sensor','capteurs'=>'sensors','imprimante'=>'printer','voiture'=>'car','automobile'=>'car',
        'velo'=>'bicycle','avion'=>'airplane','bateau'=>'boat','pont'=>'bridge','maison'=>'house','ecole'=>'school','eolienne'=>'wind turbine',
        'photovoltaique'=>'photovoltaic','ordinateur'=>'computer','reseau'=>'network','ecran'=>'screen',
        'batterie'=>'battery','vis'=>'screw','tournevis'=>'screwdriver','marteau'=>'hammer','pince'=>'pliers','ampoule'=>'light bulb',
        'lune'=>'moon','soleil'=>'sun','etoile'=>'star','planete'=>'planet','nebuleuse'=>'nebula','fusee'=>'rocket','satellite'=>'satellite',
        'lancement'=>'launch','astronaute'=>'astronaut','spatial'=>'space','spatiale'=>'space','espace'=>'space','galaxie'=>'galaxy',
        'terre'=>'earth','monde'=>'world','rongeur'=>'rodent','renard'=>'fox','chat'=>'cat','chien'=>'dog','cheval'=>'horse',
        'oiseau'=>'bird','poisson'=>'fish','abeille'=>'bee','papillon'=>'butterfly','herisson'=>'hedgehog','loup'=>'wolf','lynx'=>'lynx',
        'montagne'=>'mountain','montagnes'=>'mountains','foret'=>'forest','arbre'=>'tree','riviere'=>'river','fleuve'=>'river','lac'=>'lake',
        'mer'=>'sea','ocean'=>'ocean','paysage'=>'landscape','ville'=>'city','plage'=>'beach','ciel'=>'sky','nuage'=>'cloud','neige'=>'snow',
        'pluie'=>'rain','chute'=>'waterfall','cascade'=>'waterfall','fleur'=>'flower','fleurs'=>'flowers','plante'=>'plant','champ'=>'field',
        'rouge'=>'red','bleu'=>'blue','verte'=>'green','vert'=>'green','noir'=>'black','blanc'=>'white',
        'electricite'=>'electricity','energie'=>'energy','eclairage'=>'lighting','schema'=>'diagram','dessin'=>'drawing',
    ];
    $normalized=implode(' ',image_search_terms($query));
    if(isset($phrases[$normalized]))return $phrases[$normalized];
    $out=[];$changed=false;
    foreach(explode(' ',$normalized) as $word){
        $translated=$words[$word]??$words[rtrim($word,'s')]??$word;
        $changed=$changed||$translated!==$word;
        $out[]=$translated;
    }
    return $changed?implode(' ',$out):'';
}
function image_search_url(string $base,array $parameters): string {
    return $base.'?'.http_build_query($parameters,'','&',PHP_QUERY_RFC3986);
}
/** Search goes only to fixed HTTPS API endpoints. Image downloads still use the pinned, redirect-aware importer. */
function image_search_parallel(array $requests): array {
    if(!extension_loaded('curl'))return [];
    $multi=curl_multi_init();
    $handles=[];
    try{
        foreach($requests as $key=>$url){
            $handle=curl_init($url);$body='';
            curl_setopt_array($handle,[
                CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,
                CURLOPT_CONNECTTIMEOUT_MS=>2000,CURLOPT_TIMEOUT_MS=>4450,
                CURLOPT_USERAGENT=>'Feuillet/'.FEUILLET_VERSION.' (https://github.com/monsieur-de-paz/feuillet)',
                CURLOPT_HTTPHEADER=>['Accept: application/json'],
                CURLOPT_WRITEFUNCTION=>static function($handle,string $chunk)use($key,&$handles){
                    if(strlen($handles[$key]['body'])+strlen($chunk)>2097152)return 0;
                    $handles[$key]['body'].=$chunk;
                    return strlen($chunk);
                },
            ]);
            $handles[$key]=['handle'=>$handle,'body'=>$body];
            curl_multi_add_handle($multi,$handle);
        }
        do{
            $status=curl_multi_exec($multi,$running);
            if($status===CURLM_OK&&$running&&curl_multi_select($multi,0.20)===-1)usleep(10000);
        }while($status===CURLM_OK&&$running);
        $json=[];
        foreach($handles as $key=>$response){
            $handle=$response['handle'];
            if(curl_errno($handle)||curl_getinfo($handle,CURLINFO_RESPONSE_CODE)!==200)continue;
            $data=json_decode($response['body'],true,80);
            if(is_array($data)&&!isset($data['error']))$json[$key]=$data;
        }
        return $json;
    }finally{
        foreach($handles as $response)curl_multi_remove_handle($multi,$response['handle']);
        curl_multi_close($multi);
    }
}
function image_search_is_space(string $query): bool {
    $words=image_search_terms($query);
    return (bool)array_intersect($words,['nasa','apollo','artemis','astronaute','astronaut','astronomie','lune','moon','mars','nebula','nebuleuse','galaxy','galaxie','jupiter','saturne','space','spatial','spatiale','fusee','rocket','iss','orbite','telescope'])||
        in_array(implode(' ',$words),['systeme solaire','solar system','voie lactee','milky way','espace'],true);
}
/** Compare whole words and short plural/stem variants. Acronyms stay exact. */
function image_search_has_word(string $term,array $words): bool {
    if(in_array($term,$words,true))return true;
    if(strlen($term)<4)return false;
    $base=preg_replace('/(?:s|x)$/','',$term);
    if(strlen($base)<4)return false;
    foreach($words as $word){
        if(preg_replace('/(?:s|x)$/','',$word)===$base)return true;
        if(strlen($base)>=5&&str_starts_with($word,$base)&&strlen($word)<=strlen($base)+3)return true;
    }
    return false;
}
function image_search_score(array $image,array $variants,int $index,bool $topic=false): float {
    $title=image_search_terms($image['label']??$image['title']);
    $extra=image_search_terms($image['_text']??'');
    $rank=max(0,9-$index/3);
    $best=$topic?17.0:0.0;
    foreach($variants as $variantIndex=>$terms){
        if(!$terms)continue;
        $visible=0;$metadata=0;
        foreach($terms as $term){
            if(image_search_has_word($term,$title))$visible++;
            elseif(image_search_has_word($term,$extra))$metadata++;
        }
        $coverage=($visible+$metadata)/count($terms);
        if(!$coverage||count($terms)>1&&$coverage<0.60)continue;
        $phrase=implode(' ',$terms);
        $label=implode(' ',$title);
        $score=28*$coverage+30*$visible/count($terms)+8*$metadata/count($terms);
        if($label===$phrase)$score+=42;
        elseif($visible===count($terms)&&count($title)===count($terms))$score+=33;
        elseif(count($terms)>1&&str_contains(' '.$label.' ',' '.$phrase.' '))$score+=21;
        if(count($terms)>1&&$coverage>=1.0)$score+=12;
        $best=max($best,$score-($variantIndex>1?24:0));
    }
    return $best?$best+$rank:0.0;
}
function image_search_key(array $image): string {
    foreach([$image['source_url']??'',$image['url']??''] as $url){
        $parts=parse_url($url);$host=strtolower($parts['host']??'');
        if($host==='commons.wikimedia.org'){
            $path=rawurldecode($parts['path']??'');
            if(str_contains($path,'/wiki/File:'))return 'wiki:'.mb_strtolower(str_replace('_',' ',substr($path,strpos($path,'/wiki/File:')+11)));
        }
        if(in_array($host,['upload.wikimedia.org','thumb.wikimedia.org'],true)){
            $segments=explode('/',trim(rawurldecode($parts['path']??''),'/'));
            $name=$segments[count($segments)-(in_array('thumb',$segments,true)?2:1)]??'';
            if($name!=='')return 'wiki:'.mb_strtolower(str_replace('_',' ',$name));
        }
    }
    $source=$image['source_url']?:$image['url'];
    return preg_replace('/[?#].*$/','',$source)?:$source;
}
function image_search_rank(array $groups,array $variants): array {
    $ranked=[];
    foreach($groups as $source=>$group)foreach($group as $index=>$image){
        $score=image_search_score($image,$variants,$index,$source==='topics');
        if($score===0.0)continue;
        $key=image_search_key($image);
        $previous=$ranked[$key]??null;
        if(!$previous||$score>$previous['score']){
            // A Wikimedia result resolves imports by file title even if Openverse found the same photo.
            $image=$previous&&$previous['image']['provider']==='commons'&&$image['provider']==='openverse'
                ? $previous['image'] : $image;
            $ranked[$key]=['image'=>$image,'score'=>$score];
        }elseif($image['provider']==='commons'&&$previous['image']['provider']==='openverse'){
            $ranked[$key]['image']=$image;
        }
    }
    uasort($ranked,fn($a,$b)=>$b['score']<=>$a['score']);
    return array_values(array_map(static function(array $row){
        $image=$row['image'];
        unset($image['_text']);
        return $image;
    },array_slice($ranked,0,48)));
}
function image_search(string $query): array {
    $empty=['images'=>[],'results'=>[],'warnings'=>[]];
    $terms=image_search_terms($query);
    if(!$terms)return $empty;
    $directory=storage().'/temporary';
    $cache=$directory.'/image-search-'.hash('sha256','v6|'.mb_strtolower($query)).'.json';
    if(is_file($cache)&&filemtime($cache)>time()-7200){
        $hit=json_decode((string)file_get_contents($cache),true);
        if(is_array($hit)&&filemtime($cache)>time()-(!empty($hit['images'])&&empty($hit['warnings'])?1800:90))return $hit;
    }
    $english=image_search_translation($query);
    $openverse='https://api.openverse.org/v1/images/';
    $commons='https://commons.wikimedia.org/w/api.php';
    $common=['action'=>'query','format'=>'json','formatversion'=>2,'uselang'=>'fr'];
    $imageProps=['prop'=>'imageinfo','iiprop'=>'url|extmetadata|mime','iiextmetadatafilter'=>'ObjectName|ImageDescription|Categories|Artist|LicenseShortName|LicenseUrl','iiextmetadatalanguage'=>'fr','iiurlwidth'=>480];
    $commonsQuery=fn($q)=>image_search_url($commons,$common+$imageProps+['generator'=>'search','gsrsearch'=>$q.' -filetype:document -filetype:video -filetype:audio','gsrnamespace'=>6,'gsrlimit'=>24]);
    $openverseQuery=fn($q)=>image_search_url($openverse,['q'=>$q,'page_size'=>20,'license'=>'by,by-sa,cc0,pdm','mature'=>'false']);
    $requests=[
        'openverse'=>$openverseQuery($english?:$query),
        'commons'=>$commonsQuery($query),
        'wikipedia'=>image_search_url('https://fr.wikipedia.org/w/api.php',$common+[
            'generator'=>'search','gsrsearch'=>$query,'gsrnamespace'=>0,'gsrlimit'=>7,
            'prop'=>'pageimages|langlinks','piprop'=>'name','pilicense'=>'free','pilimit'=>7,'lllang'=>'en','lllimit'=>7,
        ]),
    ];
    if(image_search_is_space($query))
        $requests['nasa']=image_search_url('https://images-api.nasa.gov/search',['q'=>$english?:$query,'media_type'=>'image','page_size'=>18]);
    $initial=image_search_parallel($requests);
    $topics=[];$topicEnglish='';
    foreach($initial['wikipedia']['query']['pages']??[] as $page){
        $title=(string)($page['title']??'');
        $words=image_search_terms($title);
        $matches=0;
        foreach($terms as $term)if(image_search_has_word($term,$words))$matches++;
        if($matches < (count($terms)===1?1:(int)ceil(count($terms)*0.66)))continue;
        $file=(string)($page['pageimage']??'');
        if($file!==''&&!str_contains($file,'|')&&!str_contains($file,'#'))$topics['File:'.str_replace('_',' ',$file)]=$title;
        if(!$topicEnglish&&$matches===count($terms)){
            $label=str_limit($page['langlinks'][0]['title']??'',100);
            if($label&&count(image_search_terms($label))<=count($terms)+2)$topicEnglish=$label;
        }
    }
    $variants=[$terms];
    $extra=[];
    if($topics)$extra['topics']=image_search_url($commons,$common+$imageProps+['titles'=>implode('|',array_keys($topics))]);
    $candidate=$english?:$topicEnglish;
    if($candidate&&image_search_terms($candidate)!==$terms){
        $variants[]=image_search_terms($candidate);
        if($candidate!==($english?:$query)&&isset($initial['openverse']))
            $extra['openverse_alt']=$openverseQuery($candidate);
        $extra['commons_alt']=$commonsQuery($candidate);
    }
    if(in_array(implode(' ',$terms),['bras robotise','bras robotises','robotic arm'],true)){
        $variants[]=['industrial','robot'];
        $extra['commons_related']=$commonsQuery('industrial robot');
    }
    $response=$initial+image_search_parallel($extra);
    $groups=[];$warnings=[];
    foreach([
        'openverse'=>'Openverse','commons'=>'Wikimedia Commons','nasa'=>'NASA Images',
        'openverse_alt'=>null,'commons_alt'=>null,'commons_related'=>null,'topics'=>null,
    ] as $source=>$name){
        if(!isset($response[$source])){
            if($name&&isset($requests[$source]))$warnings[]=$name;
            continue;
        }
        if(str_starts_with($source,'openverse')){
            $groups[$source]=array_values(array_filter(array_map('openverse_image',$response[$source]['results']??[])));
        }elseif($source==='nasa'){
            $groups[$source]=nasa_image_results($response[$source]);
        }else{
            $pages=$response[$source]['query']['pages']??[];
            usort($pages,fn($a,$b)=>($a['index']??0)<=>($b['index']??0));
            $groups[$source]=array_map(function(array $image)use($topics,$source){
                if($source==='topics')$image['_text']=($topics[$image['title']]??'').' '.($image['_text']??'');
                return $image+['provider'=>'commons','source_name'=>'Wikimedia Commons'];
            },commons_images($pages));
        }
    }
    if(!$groups)fail('Les sources d’images sont indisponibles pour le moment.',502,'image_source_unavailable');
    $images=image_search_rank($groups,$variants);
    $out=['images'=>$images,'results'=>$images,'warnings'=>$warnings];
    if(!is_dir($directory))@mkdir($directory,0700,true);
    if(is_dir($directory)){
        // Replace cache entries atomically. Occasionally clear search entries beyond their maximum TTL.
        $tmp=tempnam($directory,'search-');
        if($tmp!==false){
            if(file_put_contents($tmp,encoded($out))!==false)rename($tmp,$cache);
            if(is_file($tmp))unlink($tmp);
        }
        if(random_int(1,20)===1)foreach(glob($directory.'/image-search-*.json')?:[] as $old)
            if(@filemtime($old)<time()-7200)@unlink($old);
    }
    return $out;
}
function image_import(array $in): array {
    if(($in['provider']??'commons')==='nasa'){
        $id=$in['id']??'';if(!is_string($id)||!preg_match('/^[a-zA-Z0-9_.-]{1,200}$/D',$id))fail('Sélectionne une image dans les résultats NASA.');
        $images=nasa_images(['nasa_id'=>$id]);if(!$images)fail('Image introuvable.',404);$image=$images[0];$bytes=image_remote_fetch($image['url'],min(upload_limit(),10485760));$title=$image['title'];
    }elseif(($in['provider']??'commons')==='openverse'){
        $id=$in['id']??'';if(!is_string($id)||!preg_match('/^[a-f0-9-]{36}$/D',$id))fail('Sélectionne une image dans les résultats.');
        $image=openverse_image(openverse_api(rawurlencode($id).'/'));if(!$image)fail('Image ou licence indisponible.',404);$bytes=image_remote_fetch($image['url'],min(upload_limit(),10485760));$title=$image['title'];
    }else{
        $title=str_limit($in['title']??'',240);if(!str_starts_with($title,'File:')||str_contains($title,'|'))fail('Sélectionne une image dans les résultats Wikimedia.');
        $images=commons_images(commons_api(['titles'=>$title,'prop'=>'imageinfo','iiprop'=>'url|extmetadata','iiurlwidth'=>1600]));if(!$images)fail('Image introuvable.',404);$image=$images[0];$image['source_name']='Wikimedia Commons';$bytes=commons_fetch($image['url'],min(upload_limit(),10485760));$title=substr($title,5);
    }
    $dir=storage().'/temporary';if(!is_dir($dir))mkdir($dir,0700,true);$path=tempnam($dir,'image-');
    try{file_put_contents($path,$bytes);$mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);$ext=match($mime){'image/svg+xml'=>'svg','image/jpeg'=>'jpg','image/png'=>'png','image/gif'=>'gif','image/webp'=>'webp','image/avif'=>'avif',default=>''};if(!$ext)fail('Format d’image refusé.');$name=(pathinfo($title,PATHINFO_FILENAME)?:'Image').'.'.$ext;return persist_file(['name'=>$name,'tmp_name'=>$path,'error'=>UPLOAD_ERR_OK],false,['source_url'=>safe_url($image['source_url']),'author'=>$image['author'],'license'=>$image['license'],'license_url'=>safe_url($image['license_url']),'source_name'=>$image['source_name']]);}finally{if(is_file($path))unlink($path);}
}
