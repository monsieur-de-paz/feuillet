<?php
declare(strict_types=1);

function source_code_language(string $name): string {
    return match(strtolower(pathinfo($name,PATHINFO_EXTENSION))){
        'tex','latex','ltx'=>'latex',
        'md','markdown','mdown','mkd'=>'markdown',
        default=>'',
    };
}

/** Source files are displayed literally. No HTML, Markdown or TeX is executed. */
function source_code_read(string $path): ?string {
    $text=file_get_contents($path,false,null,0,262144);
    if($text===false||str_contains($text,"\0"))return null;
    return mb_scrub($text,'UTF-8');
}

function source_code_html(string $text,string $language): string {
    $pattern=$language==='latex'
        ? '~(?<comment>(?<!\\\\)%[^\r\n]*)|(?<command>\\\\(?:[a-zA-Z@]+\*?|.))|(?<math>\${1,2})|(?<punctuation>[{}\[\]&_^])~u'
        : '~(?<comment>^[ \t]*>[^\r\n]*)|(?<heading>^[ \t]{0,3}#{1,6}(?:[ \t]+[^\r\n]*|$))|(?<command>^[ \t]*(?:\x60{3,}|\~{3,})[^\r\n]*|\x60[^\x60\r\n]+\x60)|(?<link>!?\[[^\]\r\n]*\]\([^)\r\n]*\))|(?<emphasis>\*\*[^*\r\n]+\*\*|__[^_\r\n]+__|\*[^*\r\n]+\*|_[^_\r\n]+_)|(?<punctuation>^[ \t]*(?:[-+*]|\d+[.)])[ \t]+)~mu';
    $escape=static fn($value)=>htmlspecialchars($value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    $html='';$offset=0;$count=0;
    while($count++<16000&&preg_match($pattern,$text,$match,PREG_OFFSET_CAPTURE|PREG_UNMATCHED_AS_NULL,$offset)===1){
        [$token,$start]=$match[0];
        $html.=$escape(substr($text,$offset,$start-$offset));
        $class='';
        foreach($match as $name=>$item)if(is_string($name)&&$item[0]!==null){$class=$name;break;}
        $html.='<span class="code-'.$class.'">'.$escape($token).'</span>';
        $offset=$start+strlen($token);
    }
    return $html.$escape(substr($text,$offset));
}
