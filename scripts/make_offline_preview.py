"""Inline the production build and small PNG placeholders into a single playable HTML."""
from pathlib import Path
import base64,json,re,sys
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
index=(dist/'index.html').read_text()
css_match=re.search(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>',index)
js_match=re.search(r'<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*></script>',index)
assert css_match and js_match,'Build first'
css=(dist/css_match.group(1)).read_text()
js=(dist/js_match.group(1)).read_text().replace('</script','<\\/script')
assets={p.stem:'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'public/assets/original').glob('*.png')}
index=index[:css_match.start()]+'<style>'+css+'</style>'+index[css_match.end():]
index=re.sub(r'<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*></script>',lambda _: '<script>window.__RAMEN_ASSET_DATA__='+json.dumps(assets,separators=(',',':'))+';</script><script type="module">'+js+'</script>',index)
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'ramen-works-preview.html'
out.write_text(index,encoding='utf-8')
print(out,out.stat().st_size)
