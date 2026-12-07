<?php
declare(strict_types=1);
require_once __DIR__.'/emoji-icons.php';

function page_favicon(?array $page): string {
    if(!empty($page['icon_id']))return 'media.php?id='.rawurlencode($page['icon_id']).'&thumb=96';
    $icon=$page['icon']??'';
    return in_array($icon,['','📄','lucide:file-text','f.','feuillet'],true)
        ? 'favicon.svg' : 'page-icon.php?icon='.rawurlencode($icon).'&v='.FEUILLET_VERSION;
}

function favicon_symbol(string $path,string $id): ?string {
    if(!is_file($path))return null;
    $document=new DOMDocument();
    if(!$document->load($path,LIBXML_NONET))return null;
    $xpath=new DOMXPath($document);
    $symbol=$xpath->query('//*[@id="'.$id.'"]')->item(0);
    if(!$symbol instanceof DOMElement||$symbol->localName!=='symbol')return null;
    $body='';
    foreach($symbol->childNodes as $child)$body.=$document->saveXML($child);
    return $body;
}

function favicon_svg(string $value): ?string {
    $root=FEUILLET_ROOT.'/public/';
    if(preg_match('/\Alucide:([a-z0-9-]{1,60})(?::(#[a-fA-F0-9]{6}))?\z/',$value,$match)){
        $symbol=favicon_symbol($root.'icons.svg',$match[1]);
        if(!$symbol)return null;
        $color=isset($match[2])&&strtolower($match[2])!=='#37352f'?$match[2]:'#283c33';
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="8" fill="#fafcfb" stroke="#cad6cf"/>'
            .'<svg x="4" y="4" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="'.$color.'" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">'.$symbol.'</svg></svg>';
    }
    $asset=emoji_svg_path($value);
    if(!$asset||!preg_match('~\A(emoji/[a-f0-9]+\.svg)\?[^#]+#(e[a-f0-9-]+)\z~',$asset,$match))return null;
    $symbol=favicon_symbol($root.$match[1],$match[2]);
    return $symbol?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">'.$symbol.'</svg>':null;
}
