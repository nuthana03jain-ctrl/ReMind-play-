from pathlib import Path
from base64 import b64encode
import sys
import json,re
root=Path('remind/play')
def read(f):return (root/f).read_text()
photos={p.stem:'data:image/webp;base64,'+b64encode(p.read_bytes()).decode() for p in (root/'photos').glob('*.webp')}
css=read('style.css').replace('photos/lake.webp',photos.pop('lake'))
photos={k:v for k,v in photos.items() if k[0].isupper()}
js='const photos='+json.dumps(photos)+'\n'+read('catalogue.js')+'\n'+read('app.js').split('\n',1)[1]
js=re.sub(r'photos/\$\{(\w+)\}.webp',r'${photos[\1]}',js)
html=read('index.html').replace('<link rel="stylesheet" href="style.css?v=remind-home">','<style>'+css+'</style>').replace('src="app.js?v=remind-home">','>'+js)
out=Path(sys.argv[1])
html=html.replace("logo.svg","data:image/svg+xml;base64,"+b64encode((root/"logo.svg").read_bytes()).decode())
out.write_text(html)
