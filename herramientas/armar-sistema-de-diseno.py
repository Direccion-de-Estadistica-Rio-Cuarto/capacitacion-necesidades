"""
armar-sistema-de-diseno.py — Genera sistema-de-diseno.html (la guía visual) en una
versión AUTOCONTENIDA: estilos, scripts, fuente Google Sans e imágenes van dentro
del archivo, así funciona solo, en cualquier carpeta.

La guía se edita en herramientas/fuentes/sistema-de-diseno.html (versión con
enlaces a css/ y js/). Después de cambiar esa guía o cualquier CSS/JS, regenerala:

    python herramientas/armar-sistema-de-diseno.py

(desde la carpeta raíz del proyecto; no requiere instalar nada)
"""
import base64
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'herramientas', 'fuentes', 'sistema-de-diseno.html')
SALIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(RAIZ, 'sistema-de-diseno.html')


def leer(ruta):
    with open(os.path.join(RAIZ, ruta), encoding='utf-8') as f:
        return f.read()


def b64(ruta):
    with open(os.path.join(RAIZ, ruta), 'rb') as f:
        return base64.b64encode(f.read()).decode()


def bloque(nombre, texto):
    return '<style>\n/* === %s (incluido) === */\n%s\n</style>' % (nombre, texto)


with open(FUENTE, encoding='utf-8') as f:
    s = f.read()

fuentes = leer('css/fuentes.css').replace(
    "url('../assets/fonts/google-sans-latin-variable.woff2')",
    'url(data:font/woff2;base64,' + b64('assets/fonts/google-sans-latin-variable.woff2') + ')')
s = s.replace('<link rel="stylesheet" href="css/fuentes.css">', bloque('css/fuentes.css', fuentes))
for nombre in ['tokens', 'tokens-encuesta', 'encuesta']:
    s = s.replace('<link rel="stylesheet" href="css/%s.css">' % nombre, bloque('css/%s.css' % nombre, leer('css/%s.css' % nombre)))
for js in ['js/tema.js', 'js/encuesta.js']:
    s = s.replace('<script src="%s"></script>' % js, '<script>\n' + leer(js) + '\n</script>')

TIPOS = {'webp': 'image/webp', 'png': 'image/png', 'svg': 'image/svg+xml'}
s = re.sub(r'src="(assets/img/[^"]+)"',
           lambda m: 'src="data:' + TIPOS[m.group(1).rsplit('.', 1)[1]] + ';base64,' + b64(m.group(1)) + '"', s)

quedan = re.findall(r'(?:href|src)="(?:css|js|assets)/[^"]*"', s)
if quedan:
    sys.exit('Quedaron referencias sin incluir: %s' % quedan)

with open(SALIDA, 'w', encoding='utf-8') as f:
    f.write(s)
print('Listo: %s (%d KB)' % (SALIDA, len(s) // 1024))
