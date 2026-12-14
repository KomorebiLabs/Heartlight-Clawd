"""One-time importer from the four original folders. Only needed to refresh assets."""
from pathlib import Path
from shutil import copyfile
from hashlib import sha256
import re, json
from PIL import Image

root = Path(__file__).resolve().parents[1]
desk = root.parent / 'clawd-on-desk-main'
buddy = root.parent / 'clawd-buddy-dev'
stickers = root.parent / 'clawd-stickers-main'
life = stickers / 'dev-life'
library = root.parent / 'clawd-400'
theme = life / 'theme/clawd-dev-life'
read = lambda path: path.read_text(encoding='utf-8')

def copy(source, name):
    target = root / name
    target.parent.mkdir(exist_ok=True, parents=True)
    copyfile(source, target)

for source, name in [
    (desk/'LICENSE', 'desk-AGPL.txt'), (desk/'assets/LICENSE','desk-art.txt'),
    (desk/'NOTICE.md','desk-NOTICE.md'), (stickers/'LICENSE','stickers-MIT.txt'),
    (stickers/'LICENSE-ART','stickers-art.txt'), (stickers/'NOTICE.md','stickers-NOTICE.md'),
    (theme/'LICENSE','stickers-theme.txt'), (library/'LICENSE.txt','clawd-400.txt'),
    (buddy/'.claude-plugin/plugin.json','buddy.json')
]:
    copy(source, 'notices/'+name)

copy(buddy/'hooks/clawd-scene.js','vendor/scene.mjs')
# Keep only the shared simulation and the pixel grid, no terminal client or SVG game.
game = read(buddy/'hooks/clawd-game.js')
game = game[game.index('const H ='):game.index('// A grid\'s pixels as SVG')]
game = game[:game.index('const QUADS')] + game[game.index('function blankGrid'):]
(root/'vendor/game.mjs').write_text('// Extracted from zhanbodev/clawd-buddy 1.4.0 hooks/clawd-game.js\n'+game, encoding='utf-8')
drag = read(desk/'src/drag-position.js').split('function computeFinalDragBounds')[0]
(root/'vendor/drag.cjs').write_text('// Extracted from clawd-on-desk 1.7.0, AGPL-3.0-only.\n'+drag+'module.exports = {createDragSnapshot, computeAnchoredDragBounds};\n', encoding='utf-8')

for name in ['icons/32x32.png','icon.ico','icons/256x256.png']:
    copy(desk/'assets'/name,'assets/'+Path(name).name)
for hat in ['party-hat','cowboy-hat','santa-hat','top-hat','wizard-hat','halo','pumpkin-hat']:
    copy(desk/'assets/accessories'/(hat+'.svg'),'assets/'+hat+'.svg')
for name in ['idle.svg','roam.svg','drag.svg','wake.apng','dizzy.apng','yawn.apng']:
    copy(theme/'assets'/name,'assets/'+name)
(root/'src/idle.mjs').write_text('export default '+json.dumps(read(theme/'assets/idle.svg'))+'\n', encoding='utf-8')

art = {}
catalog = []
def asset(path, key):
    digest = sha256(path.read_bytes()).digest()
    if digest not in art:
        name = 'assets/motion/'+key+'.gif'
        copy(path,name)
        art[digest] = name
    return art[digest]

for entry in json.loads(read(library/'manifest.json')):
    key = entry['slug']
    catalog.append(dict(id=key,title=entry['name']['zh'],group=entry['theme']['zh'],
                        file=asset(library/entry['file'],key), ms=sum(entry['durations_ms'])))
for title,slug in re.findall(r'\*\*(.*?)\*\*<br>[^\n]+?src="gif/(\w+)\.gif"',read(life/'README.zh-CN.md')):
    key = 'code_'+slug
    file = asset(life/'gif'/(slug+'.gif'),key)
    dark = asset(life/'gif-dark'/(slug+'.gif'),key+'_dark')
    with Image.open(root/file) as gif:
        duration = 0
        for index in range(gif.n_frames):
            gif.seek(index)
            duration += gif.info['duration']
    catalog.append(dict(id=key,title=title,group='克码人生',file=file,dark=dark,ms=duration))
assert len(set(e['id'] for e in catalog)) == 440
(root/'assets/catalog.json').write_text(json.dumps(catalog, ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
print('Actions:',len(catalog),'unique files:',len(art))
