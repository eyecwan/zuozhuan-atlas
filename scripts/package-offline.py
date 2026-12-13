from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


root = Path(__file__).resolve().parents[1]
site = root / 'dist'
files = ('index.html', 'people.html', 'atlas-data.js', 'overview.js',
         'people.js', 'overview.css', 'people.css', 'site.css')
archive = site / 'downloads' / 'zuozhuan-atlas.zip'
archive.parent.mkdir(parents=True, exist_ok=True)

with ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=9) as output:
    for name in files:
        output.write(site / name, name)
    for name in ('README.md', 'LICENSE', 'DATA-LICENSE.md'):
        output.write(root / name, name)

print(archive)
