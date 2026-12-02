from pathlib import Path
from datetime import datetime
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'public/build/manifest.json').read_text(encoding='utf-8'))
for entry in manifest.values():
    for relative in [entry.get('file'), *entry.get('css', []), *entry.get('assets', [])]:
        if relative and not (root / 'public/build' / relative).is_file():
            raise RuntimeError(f'Missing compiled asset: {relative}')
panels = list((root / 'public/build/assets').glob('RepairTicketPanel-*.js'))
if not any('fecha_listo_historial' in f.read_text(encoding='utf-8') for f in panels):
    raise RuntimeError('Compiled history summary is out of date')

files = [
    'app/Http/Controllers/Repairs/WorkbenchController.php',
    'app/Models/RepairOrder.php',
    'app/Services/RepairService.php',
    'routes/web.php',
    'resources/js/components/RepairTicketPanel.tsx',
    'resources/js/pages/Repairs/DeliveredPage.tsx',
    'resources/js/types.ts',
]
payload = {'laravel_app/' + f: (root / f).read_bytes() for f in files}
for source in (root / 'public/build').rglob('*'):
    if source.is_file():
        payload['build/' + source.relative_to(root / 'public/build').as_posix()] = source.read_bytes()
guide = '''PARCHE HOSTINGER - HISTORIAL RESUMIDO

1. Extraer este ZIP directamente dentro de public_html y reemplazar archivos.
2. Deben combinarse las carpetas build/ y laravel_app/ con las existentes.
3. No borrar las carpetas existentes ni los recursos anteriores de build/.
4. Recargar el navegador con Ctrl+F5.

Requiere la instalacion existente con laravel_app dentro de public_html.
Incluye el historial resumido, fechas, desglose de pagos y correcciones de entrega.
No incluye .env, base de datos, uploads ni vendor. No requiere ejecutar SQL.
Conservar el .env y todos los datos actuales del servidor.
'''
payload['LEER_PARCHE_HISTORIAL.txt'] = guide.encode('utf-8')
target = root / 'dist' / ('parche_hostinger_historial_' + datetime.now().strftime('%Y%m%d_%H%M%S') + '.zip')
with ZipFile(target, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name, content in payload.items():
        archive.writestr(name, content)
with ZipFile(target) as archive:
    assert archive.testzip() is None
    for name, content in payload.items():
        assert hashlib.sha256(archive.read(name)).digest() == hashlib.sha256(content).digest(), name
print(json.dumps({'path': str(target), 'files': len(payload), 'size_mb': round(target.stat().st_size / 1048576, 2)}))
