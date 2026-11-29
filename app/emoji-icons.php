<?php
declare(strict_types=1);

function emoji_svg_path(string $value): string {
    if($value===''||strlen($value)>128)return '';
    static $codes=null,$version='';
    if($codes===null){
        $file=FEUILLET_ROOT.'/public/emoji/catalog.json';
        $manifest=is_readable($file)?json_decode((string)file_get_contents($file),true):[];
        $codes=array_fill_keys($manifest['codes']??[],true);
        $version=$manifest['version']??'';
    }
    $characters=preg_split('//u',$value,-1,PREG_SPLIT_NO_EMPTY);
    if(!$characters)return '';
    $code=implode('-',array_map(fn($char)=>dechex(mb_ord($char,'UTF-8')),$characters));
    if(!isset($codes[$code]))$code=preg_replace('/-fe0f(?=-|$)/','',$code);
    if(!isset($codes[$code]))return '';
    $group=dechex(hexdec(explode('-',$code,2)[0])>>4);
    return 'emoji/'.$group.'.svg?v='.$version.'#e'.$code;
}
