from pathlib import Path
import re, zipfile, hashlib, sys

root = Path(__file__).resolve().parents[1]
version = sys.argv[1] if len(sys.argv) > 1 else '1.0'
if not re.fullmatch(r'[0-9]+\.[0-9]+(?:\.[0-9]+)?', version):
    raise SystemExit('Invalid release version')
notes = 'RELEASE-' + version + '.md'
out = root / 'release-assets'
out.mkdir(exist_ok=True)
bundle = re.search(r'app\.[a-f0-9]+\.bundle\.js', (root / 'dist/index.html').read_text(encoding='utf-8')).group()
dist = [p for p in (root / 'dist').rglob('*') if p.is_file() and ('.bundle.js' not in p.name or p.name == bundle)]
launcher = [root / n for n in ['launch.py', 'start.cmd', 'README.md', notes]]
source = dist + launcher + [p for folder in ['scripts', 'tests', '.github'] for p in (root / folder).rglob('*') if p.is_file()]
source += [root / n for n in ['AGENTS.md', '.gitignore', 'test-generation.cjs']]
data = [p for folder in ['rail-networks', 'stations', 'stations-japan'] for p in (root / 'dist/data' / folder).rglob('*') if p.is_file()]
for name, files in [('rail-atlas-'+version, dist + launcher), ('rail-atlas-'+version+'-source', source), ('rail-atlas-'+version+'-rail-data', data)]:
    destination = out / (name + '.zip')
    with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED) as archive:
        for p in files:
            archive.write(p, p.relative_to(root))
    print(destination.name, destination.stat().st_size, hashlib.sha256(destination.read_bytes()).hexdigest())
