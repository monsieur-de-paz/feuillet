<?php
declare(strict_types=1);

const PROJECTION_SCREEN_PREFIX = 'projection-screen:';
const PROJECTION_FOLDER_PREFIX = 'projection-folder:';

function projection_screen_id(mixed $id): string {
    if(!is_string($id)||!preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$id))fail('Identifiant d’écran ou de widget invalide.');
    return $id;
}

function projection_screen_list(mixed $items,int $limit): array {
    if(!is_array($items)||!array_is_list($items)||count($items)>$limit)fail('Le contenu de cet écran dépasse les limites permises.');
    return $items;
}

function projection_screen_backdrop(mixed $value): array {
    $kind=is_array($value)?($value['kind']??null):null;
    if(!in_array($kind,['solid','linear','radial','conic','image','animated'],true))return [];
    $clean=['kind'=>$kind];
    $colors=$value['colors']??null;
    if(is_array($colors)&&array_is_list($colors)&&count($colors)>=2&&count($colors)<=3){
        $colors=array_filter($colors,static fn($color)=>is_string($color)&&preg_match('/\A#[a-fA-F0-9]{6}\z/',$color));
        if(count($colors)>=2)$clean['colors']=array_values(array_map('strtolower',$colors));
    }
    foreach(['angle'=>360,'x'=>100,'y'=>100,'shade'=>100,'grain'=>50,'pace'=>100] as $key=>$max){
        if(is_int($value[$key]??null))$clean[$key]=max(0,min($max,$value[$key]));
    }
    if(is_string($value['imageId']??null)&&preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/',$value['imageId']))$clean['imageId']=$value['imageId'];
    if(in_array($value['motion']??null,['reflets','bulles','aurore','ondes','constellation'],true))$clean['motion']=$value['motion'];
    return $clean;
}

function projection_screen_appearance(mixed $value,bool $tile=false): array {
    $value=is_array($value)?$value:[];
    $appearance=[];
    foreach($tile?['background']:['background','accent'] as $key){
        if(is_string($value[$key]??null)&&preg_match('/\A#[a-fA-F0-9]{6}\z/',$value[$key]))$appearance[$key]=strtolower($value[$key]);
    }
    $font=$value['font']??null;
    if(in_array($font,['sans','serif','mono','quicksand','fraunces','nunito','lexend','lora','source-serif'],true))$appearance['font']=$font;
    if($tile&&in_array($value['textSize']??null,['small','normal','large'],true))$appearance['textSize']=$value['textSize'];
    if(in_array($value['material']??null,['solid','glass'],true))$appearance['material']=$value['material'];
    foreach(['opaque'=>['opacity'=>100,'blur'=>32],'glass'=>['opacity'=>100,'blur'=>32,'bend'=>260,'dispersion'=>200,'shine'=>100]] as $material=>$limits){
        if(!is_array($value[$material]??null))continue;
        $settings=[];
        foreach($limits as $key=>$max){
            if(is_int($value[$material][$key]??null))$settings[$key]=max(0,min($max,$value[$material][$key]));
        }
        if($settings)$appearance[$material]=$settings;
    }
    if(!$tile&&($backdrop=projection_screen_backdrop($value['backdrop']??null)))$appearance['backdrop']=$backdrop;
    return $appearance;
}

function projection_screen_grid(mixed $grid,array $occupied): array {
    if(!is_array($grid))fail('Position de carte invalide.');
    $grid=array_intersect_key($grid,['x'=>true,'y'=>true,'w'=>true,'h'=>true]);
    foreach(['x','y','w','h'] as $key)if(!is_int($grid[$key]??null))fail('Position de carte invalide.');
    ['x'=>$x,'y'=>$y,'w'=>$w,'h'=>$h]=$grid;
    if($x<0||$y<0||$w<3||$w>12||$h<2||$h>8||$x>12-$w||$y>256-$h)fail('La carte dépasse la grille.');
    foreach($occupied as $tile){
        if($x<$tile['x']+$tile['w']&&$x+$w>$tile['x']&&$y<$tile['y']+$tile['h']&&$y+$h>$tile['y'])fail('Deux cartes se chevauchent.');
    }
    return $grid;
}

function projection_screen_widgets(mixed $input): array {
    $widgets=[];$occupied=[];
    foreach(projection_screen_list($input,16) as $widget){
        if(!is_array($widget))fail('Widget invalide.');
        $id=projection_screen_id($widget['id']??null);
        $kind=$widget['kind']??'';
        if(isset($widgets[$id])||!in_array($kind,['clock','text','table','image','agenda','sessions','video','embed','list'],true))fail('Widget invalide.');
        $clean=['id'=>$id,'kind'=>$kind,'title'=>str_limit($widget['title']??'',100),'wide'=>($widget['wide']??false)===true];
        if(isset($widget['grid'])){
            $grid=projection_screen_grid($widget['grid'],$occupied);
            $occupied[]=$grid;
            $clean['grid']=$grid;
            $clean['wide']=$grid['w']===12;
        }
        if($appearance=projection_screen_appearance($widget['appearance']??null,true))$clean['appearance']=$appearance;
        if($kind==='text')$clean['text']=mb_substr(is_string($widget['text']??null)?$widget['text']:'',0,4000);
        if($kind==='clock')$clean+=['seconds'=>($widget['seconds']??false)===true,'date'=>($widget['date']??true)===true];
        if($kind==='table'){
            $width=null;
            $clean['rows']=[];
            foreach(projection_screen_list($widget['rows']??[],10) as $row){
                $row=projection_screen_list($row,6);
                $width??=count($row);
                if(!$width||$width!==count($row))fail('Les lignes du tableau doivent avoir le même nombre de colonnes.');
                $clean['rows'][]=array_map(static fn($cell)=>str_limit($cell,160),$row);
            }
        }
        if($kind==='image'||$kind==='video'){
            $file=$widget['file']??'';
            if($file!=='')projection_screen_id($file);
            $clean['file']=$file;
        }
        if($kind==='image'){
            $shape=$widget['shape']??null;
            $size=is_int($widget['size']??null)?$widget['size']:100;
            $clean+=[
                'alt'=>str_limit($widget['alt']??'',160),
                'shape'=>in_array($shape,['original','circle','app','square'],true)?$shape:'original',
                'fit'=>($widget['fit']??null)==='cover'?'cover':'contain',
                'size'=>max(25,min(100,$size)),
            ];
        }
        if($kind==='video'){
            $online=$widget['online']??null;
            $video=null;
            if($online!==null){
                $video=is_array($online)?video_embed_source($online['url']??null):null;
                if(!$video)fail('Lien vidéo invalide.');
                $video['title']=str_limit($online['title']??'',300);
            }
            $clean+=[
                'source'=>($widget['source']??null)==='file'?'file':'online',
                'fileName'=>str_limit($widget['fileName']??'',240),
                'online'=>$video,
            ];
        }
        if($kind==='embed'){
            $code=$widget['code']??'';
            if(!is_string($code)||strlen($code)>32000)fail('Le code d’intégration doit faire au maximum 32 Ko.');
            $clean+=['code'=>$code,'auto'=>($widget['auto']??true)===true];
        }
        if($kind==='list'){
            $format=$widget['format']??'bullet';
            $clean['format']=in_array($format,['bullet','number','letter','check'],true)?$format:'bullet';
            $items=[];
            foreach(projection_screen_list($widget['items']??[],30) as $entry){
                if(!is_array($entry))fail('Entrée de liste invalide.');
                $entryId=projection_screen_id($entry['id']??null);
                if(isset($items[$entryId]))fail('Deux entrées de liste ont le même identifiant.');
                $items[$entryId]=['id'=>$entryId,'text'=>str_limit($entry['text']??'',240),'checked'=>($entry['checked']??false)===true];
            }
            $clean['items']=array_values($items);
        }
        if($kind==='sessions'){
            $class=$widget['classId']??'';
            if($class!=='')projection_screen_id($class);
            $clean['classId']=$class;
            foreach(['completed','remaining'] as $name){
                $count=$widget[$name]??0;
                if(!is_int($count)||$count<0||$count>999)fail('Le nombre de séances doit être compris entre 0 et 999.');
                $clean[$name]=$count;
            }
            foreach(['alignX','alignY'] as $axis){
                $align=$widget[$axis]??null;
                $clean[$axis]=in_array($align,['start','center','end'],true)?$align:'center';
            }
        }
        if($kind==='agenda'){
            $clean['events']=[];
            foreach(projection_screen_list($widget['events']??[],12) as $event){
                if(!is_array($event))fail('Événement invalide.');
                $date=str_limit($event['date']??'',10);
                $time=str_limit($event['time']??'',5);
                if($date!=='')pedagogy_date($date,'Date de l’événement invalide.');
                if($time!==''&&!preg_match('/\A(?:[01]\d|2[0-3]):[0-5]\d\z/',$time))fail('Heure de l’événement invalide.');
                $clean['events'][]=['date'=>$date,'time'=>$time,'label'=>str_limit($event['label']??'',160)];
            }
        }
        $widgets[$id]=$clean;
    }
    return array_values($widgets);
}

function projection_screen_counts(): array {
    if(!pedagogy_enabled())return [];
    $records=array_column(pedagogy_records(),null,'id');
    $counts=[];
    foreach($records as $class){
        if($class['is_progression'])continue;
        $sessions=$class['sessions'];
        foreach($records[$class['progression_id']]['sessions']??[] as $session){
            $sessions[]=array_replace($session,$class['progress'][$session['id']]??[]);
        }
        $remaining=count(array_filter($sessions,static fn($session)=>$session['status']!=='completed'));
        $counts[]=['id'=>$class['id'],'label'=>$class['label'],'school'=>$class['school'],'year'=>$class['school_year'],'remaining'=>$remaining,'completed'=>count($sessions)-$remaining,'total'=>count($sessions)];
    }
    return $counts;
}

function projection_folder_records(): array {
    $values=query("SELECT value FROM app_settings WHERE name LIKE 'projection-folder:%'")->fetchAll(PDO::FETCH_COLUMN);
    return array_map(static fn($raw)=>json_decode($raw,true,32,JSON_THROW_ON_ERROR),$values);
}

function projection_folder_data(array $input): array {
    $name=str_limit($input['name']??'',80);
    if($name==='')fail('Indique le nom du dossier.');
    $color=$input['color']??'#6ea7ef';
    if(!is_string($color)||!preg_match('/\A#[a-fA-F0-9]{6}\z/',$color))fail('Couleur de dossier invalide.');
    $icon=$input['icon']??'folder';
    if(!in_array($icon,['folder','book','class','flask','presentation','calendar','idea','briefcase','star','image','checklist','layers'],true))fail('Icône de dossier invalide.');
    return ['name'=>$name,'description'=>str_limit($input['description']??'',160),'color'=>strtolower($color),'icon'=>$icon];
}

function projection_folder_exists(string $id): bool {
    return query('SELECT 1 FROM app_settings WHERE name=?',[PROJECTION_FOLDER_PREFIX.$id])->fetchColumn()!==false;
}

function projection_folder_destination(mixed $id): ?string {
    if($id===null)return null;
    $id=projection_screen_id($id);
    if(!projection_folder_exists($id))fail('Dossier introuvable.',404,'not_found');
    return $id;
}

function projection_screen_resolve_folder(array $screen,?array $foldersById=null): array {
    $id=$screen['folderId']??null;
    // A deleted folder always returns its screens to the library, including during a concurrent move.
    if($id!==null&&!($foldersById===null?projection_folder_exists($id):isset($foldersById[$id])))unset($screen['folderId']);
    return $screen;
}

function projection_screen_records(?array $folders=null): array {
    $foldersById=array_column($folders??projection_folder_records(),null,'id');
    $values=query("SELECT value FROM app_settings WHERE name LIKE 'projection-screen:%'")->fetchAll(PDO::FETCH_COLUMN);
    $screens=array_map(static fn($raw)=>projection_screen_resolve_folder(json_decode($raw,true,32,JSON_THROW_ON_ERROR),$foldersById),$values);
    usort($screens,static fn($a,$b)=>strcmp($b['updated_at'],$a['updated_at'])?:strcmp($a['name'],$b['name']));
    return $screens;
}

function projection_screen_record(mixed $id): array {
    $key=PROJECTION_SCREEN_PREFIX.projection_screen_id($id);
    $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
    if($raw===false)fail('Écran introuvable.',404,'not_found');
    return [$key,$raw,json_decode($raw,true,32,JSON_THROW_ON_ERROR)];
}

function projection_screen_summary(array $screen): array {
    $preview=[];
    foreach($screen['widgets'] as $widget){
        $sample=match($widget['kind']){
            'text'=>$widget['text']??'',
            'list'=>$widget['items'][0]['text']??'',
            'agenda'=>$widget['events'][0]['label']??'',
            'video'=>$widget['online']['title']??$widget['fileName']??'',
            default=>'',
        };
        $tile=array_intersect_key($widget,array_flip(['id','kind','title','wide','grid','appearance']));
        $tile['sample']=str_limit($sample,90);
        if($widget['kind']==='image')$tile+=array_intersect_key($widget,array_flip(['file','shape','fit','size']));
        if($widget['kind']==='sessions'&&empty($widget['classId']))$tile+=array_intersect_key($widget,['completed'=>true,'remaining'=>true]);
        $preview[]=$tile;
    }
    return array_diff_key($screen,['widgets'=>true])+['widgetCount'=>count($screen['widgets']),'preview'=>$preview];
}

function projection_screen_data(array $input): array {
    $theme=$input['theme']??'nuit';
    if(!in_array($theme,['nuit','papier','lagon','prune','sable','graphite','petrole','foret','braise','saphir','nacre','sauge','lavande','argile','brume'],true))fail('Thème d’écran invalide.');
    $data=[
        'name'=>str_limit($input['name']??'',100)?:'Écran sans titre',
        'theme'=>$theme,
        'columns'=>($input['columns']??2)===1?1:2,
        'widgets'=>projection_screen_widgets($input['widgets']??[]),
    ];
    if(($input['fitProjection']??false)===true)$data['fitProjection']=true;
    if($appearance=projection_screen_appearance($input['appearance']??null))$data['appearance']=$appearance;
    return $data;
}

function projection_screen_insert(array $screen): void {
    $value=encoded($screen);
    if(strlen($value)>60*1024)fail('Cet écran est trop volumineux.',413);
    query('INSERT INTO app_settings(name,value) VALUES (?,?)',[PROJECTION_SCREEN_PREFIX.$screen['id'],$value]);
}

function projection_folder_restore(mixed $input): array {
    $map=[];
    foreach(projection_screen_list($input,1000) as $record){
        if(!is_array($record))fail('Dossier d’écran de sauvegarde invalide.');
        $old=projection_screen_id($record['id']??null);
        if(isset($map[$old]))fail('Dossier d’écran de sauvegarde en double.');
        $folder=projection_folder_data($record)+['id'=>uuid(),'revision'=>1];
        query('INSERT INTO app_settings(name,value) VALUES (?,?)',[PROJECTION_FOLDER_PREFIX.$folder['id'],encoded($folder)]);
        $map[$old]=$folder['id'];
    }
    return $map;
}

function projection_screen_restore(mixed $input,array $fileMap,array $classMap,array $folderMap): int {
    $restored=0;
    foreach(projection_screen_list($input,1000) as $record){
        if(!is_array($record))fail('Écran de sauvegarde invalide.');
        $screen=projection_screen_data($record)+['id'=>uuid(),'revision'=>1,'updated_at'=>now()];
        $oldFolder=$record['folderId']??null;
        if($oldFolder!==null&&isset($folderMap[projection_screen_id($oldFolder)]))$screen['folderId']=$folderMap[$oldFolder];
        if(isset($screen['appearance']['backdrop']['imageId'])){
            $backdropId=$screen['appearance']['backdrop']['imageId'];
            unset($screen['appearance']['backdrop']['imageId']);
            if(isset($fileMap[$backdropId]))$screen['appearance']['backdrop']['imageId']=$fileMap[$backdropId];
        }
        foreach($screen['widgets'] as &$widget){
            if(in_array($widget['kind'],['image','video'],true))$widget['file']=$fileMap[$widget['file']]??'';
            if($widget['kind']==='sessions')$widget['classId']=$classMap[$widget['classId']]??'';
        }
        unset($widget);
        projection_screen_insert($screen);
        $restored++;
    }
    return $restored;
}

function projection_folder_write(string $action,array $input): never {
    $existing=null;
    if(isset($input['id'])){
        $key=PROJECTION_FOLDER_PREFIX.projection_screen_id($input['id']);
        $raw=query('SELECT value FROM app_settings WHERE name=?',[$key])->fetchColumn();
        if($raw===false)fail('Dossier introuvable.',404,'not_found');
        $existing=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
        if(($input['revision']??null)!==$existing['revision'])fail('Ce dossier a changé dans un autre onglet.',409,'conflict');
    }
    if($action==='screen_folder_delete'){
        if(!$existing)fail('Dossier introuvable.',404);
        if(query('DELETE FROM app_settings WHERE name=? AND value=?',[$key,$raw])->rowCount()!==1)fail('Ce dossier a changé dans un autre onglet.',409,'conflict');
        json_out(['ok'=>true]);
    }
    $folder=projection_folder_data($input)+['id'=>$existing['id']??uuid(),'revision'=>($existing['revision']??0)+1];
    if($existing){
        if(query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[encoded($folder),$key,$raw])->rowCount()!==1)fail('Ce dossier a changé dans un autre onglet.',409,'conflict');
    }else{
        if((int)query("SELECT COUNT(*) FROM app_settings WHERE name LIKE 'projection-folder:%'")->fetchColumn()>=100)fail('La bibliothèque contient déjà 100 dossiers.');
        query('INSERT INTO app_settings(name,value) VALUES (?,?)',[PROJECTION_FOLDER_PREFIX.$folder['id'],encoded($folder)]);
    }
    json_out(['folder'=>$folder],$existing?200:201);
}

function projection_screen_update(array $screen,string $key,string $raw): void {
    $value=encoded($screen);
    if(strlen($value)>60*1024)fail('Cet écran est trop volumineux.',413);
    if(query('UPDATE app_settings SET value=? WHERE name=? AND value=?',[$value,$key,$raw])->rowCount()!==1)fail('Cet écran a changé dans un autre onglet.',409,'conflict');
}

function projection_screen_dispatch(string $action,string $method): never {
    need_admin();
    header('Cache-Control: private, no-store');
    $write=in_array($action,['screen_save','screen_delete','screen_move','screen_folder_save','screen_folder_delete'],true);
    if(!$write&&!in_array($action,['screen_list','screen_read','screen_counts'],true))fail('Action inconnue.',404);
    if($method!==($write?'POST':'GET'))fail('Méthode non autorisée.',405);
    if($write)csrf();
    session_write_close();
    if($action==='screen_counts')json_out(['classes'=>projection_screen_counts()]);
    if($action==='screen_list'){
        $folders=projection_folder_records();
        json_out(['screens'=>array_map('projection_screen_summary',projection_screen_records($folders)),'folders'=>$folders]);
    }
    if($action==='screen_read'){
        [,, $screen]=projection_screen_record($_GET['id']??null);
        json_out(['screen'=>projection_screen_resolve_folder($screen)]);
    }
    $in=json_in();
    if(str_starts_with($action,'screen_folder_'))projection_folder_write($action,$in);
    $existing=null;
    if(isset($in['id'])){
        [$key,$raw,$existing]=projection_screen_record($in['id']);
        if(($in['revision']??null)!==$existing['revision'])fail('Cet écran a changé dans un autre onglet.',409,'conflict');
    }
    if($action==='screen_delete'){
        if(!$existing)fail('Écran introuvable.',404);
        if(query('DELETE FROM app_settings WHERE name=? AND value=?',[$key,$raw])->rowCount()!==1)fail('Cet écran a changé dans un autre onglet.',409,'conflict');
        json_out(['ok'=>true]);
    }
    if($action==='screen_move'){
        if(!$existing)fail('Écran introuvable.',404);
        $destination=projection_folder_destination($in['folderId']??null);
        if($destination!==($existing['folderId']??null)){
            unset($existing['folderId']);
            if($destination!==null)$existing['folderId']=$destination;
            $existing['revision']++;
            projection_screen_update($existing,$key,$raw);
        }
        json_out(['screen'=>projection_screen_summary(projection_screen_resolve_folder($existing))]);
    }
    $screen=projection_screen_data($in)+[
        'id'=>$existing['id']??uuid(),
        'revision'=>($existing['revision']??0)+1,
        'updated_at'=>now(),
    ];
    if($existing){
        $screen=projection_screen_resolve_folder($screen+array_intersect_key($existing,['folderId'=>true]));
        projection_screen_update($screen,$key,$raw);
    }else{
        $destination=projection_folder_destination($in['folderId']??null);
        if($destination!==null)$screen['folderId']=$destination;
        if((int)query("SELECT COUNT(*) FROM app_settings WHERE name LIKE 'projection-screen:%'")->fetchColumn()>=100)fail('La bibliothèque contient déjà 100 écrans.');
        projection_screen_insert($screen);
    }
    json_out(['screen'=>projection_screen_resolve_folder($screen)],$existing?200:201);
}
