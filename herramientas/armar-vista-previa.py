"""
armar-vista-previa.py — Arma una copia AUTOCONTENIDA de una encuesta (estilos,
scripts, fuente e imágenes dentro del archivo), para mirarla o compartirla sin
servidor: se abre con doble clic o en un visor de archivos.

    python herramientas/armar-vista-previa.py relevamiento-capacitacion.html
    python herramientas/armar-vista-previa.py ejemplo-clima-laboral.html vista-previa/ejemplo.html

(desde la carpeta raíz del proyecto; no requiere instalar nada)
Por defecto la guarda en vista-previa/<nombre>-vista-previa.html.
Es solo para mirar: la encuesta real es la página con sus carpetas css/ js/ assets/.
"""
import base64
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) < 2:
    sys.exit(__doc__)
PAGINA = sys.argv[1]
SALIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
    RAIZ, 'vista-previa', os.path.splitext(os.path.basename(PAGINA))[0] + '-vista-previa.html')


def leer(ruta):
    with open(os.path.join(RAIZ, ruta), encoding='utf-8') as f:
        return f.read()


def b64(ruta):
    with open(os.path.join(RAIZ, ruta), 'rb') as f:
        return base64.b64encode(f.read()).decode()


s = leer(PAGINA)
fuentes = leer('css/fuentes.css').replace(
    "url('../assets/fonts/google-sans-latin-variable.woff2')",
    'url(data:font/woff2;base64,' + b64('assets/fonts/google-sans-latin-variable.woff2') + ')')
s = s.replace('<link rel="stylesheet" href="css/fuentes.css">', '<style>\n' + fuentes + '\n</style>')
for nombre in ['tokens', 'tokens-encuesta', 'encuesta']:
    s = s.replace('<link rel="stylesheet" href="css/%s.css">' % nombre, '<style>\n' + leer('css/%s.css' % nombre) + '\n</style>')
for js in re.findall(r'<script src="(js/[^"]+)"></script>', s):
    s = s.replace('<script src="%s"></script>' % js, '<script>\n' + leer(js).replace('</script', '<\\/script') + '\n</script>')

TIPOS = {'webp': 'image/webp', 'png': 'image/png', 'svg': 'image/svg+xml'}
s = re.sub(r'src="(assets/img/[^"]+)"',
           lambda m: 'src="data:' + TIPOS[m.group(1).rsplit('.', 1)[1]] + ';base64,' + b64(m.group(1)) + '"', s)
# El PDF del decreto no puede ir dentro del archivo: se quita ese botón
s = re.sub(r'\s*<a class="boton boton--secundario" data-enlace-pdf.*?</a>', '', s, flags=re.S)

quedan = re.findall(r'(?:href|src)="(?:css|js|assets)/[^"]*"', s)
if quedan:
    sys.exit('Quedaron referencias sin incluir: %s' % quedan)

os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
with open(SALIDA, 'w', encoding='utf-8') as f:
    f.write(s)
print('Listo: %s (%d KB)' % (SALIDA, len(s) // 1024))
