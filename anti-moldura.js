// não abre dentro de outra página (fora do HTML: a CSP não aceita script embutido — varredura de 21/11/2026)
if(window.top!==window.self){document.documentElement.innerHTML='';throw new Error('monitor não abre dentro de outra página');}
