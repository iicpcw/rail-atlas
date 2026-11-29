from pathlib import Path
import re, zipfile, hashlib

root = Path(__file__).resolve().parents[1]
out = root / 'release-assets'
out.mkdir(exist_ok=True)
bundle = re.search(r'app\.[a-f0-9]+\.bundle\.js', (root / 'dist/index.html').read_text(encoding='utf-8')).group()
dist = [p for p in (root / 'dist').rglob('*') if p.is_file() and ('.bundle.js' not in p.name or p.name == bundle)]
launcher = [root / n for n in ['launch.py', 'start.cmd', 'README.md', 'RELEASE-1.0.md']]
source = dist + launcher + [p for folder in ['scripts', 'tests', '.github'] for p in (root / folder).rglob('*') if p.is_file()]
source += [root / n for n in ['AGENTS.md', '.gitignore', 'test-generation.cjs']]
data = [p for folder in ['rail-networks', 'stations', 'stations-japan'] for p in (root / 'dist/data' / folder).rglob('*') if p.is_file()]
for name, files in [('rail-atlas-1.0', dist + launcher), ('rail-atlas-1.0-source', source), ('rail-atlas-1.0-rail-data', data)]:
    destination = out / (name + '.zip')
    with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED) as archive:
        for p in files:
            archive.write(p, p.relative_to(root))
    print(destination.name, destination.stat().st_size, hashlib.sha256(destination.read_bytes()).hexdigest())
