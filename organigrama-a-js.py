"""
organigrama-a-js.py — Convierte el organigrama (Excel) en js/organigrama.js, que
usan las preguntas P1 y P2 del relevamiento de capacitación.

Uso:   python herramientas/organigrama-a-js.py ORGANIGRAMA.xlsx js/organigrama.js
Requiere: pip install openpyxl

El Excel es una lista en la columna A, en orden jerárquico: cada Secretaría,
seguida de sus áreas y de sus Subsecretarías (con sus áreas). El nivel de cada
unidad se deduce de su nombre (Dirección Gral., Subdirección Gral., Departamento,
División, Área, Sección…).

P1 = Secretarías y Subsecretarías (más Intendencia y otros organismos).
P2 = sus áreas hasta el nivel de División (como pide el borrador 4).
Se excluyen las Secciones y las bancas del Concejo (concejales, bloques, vocales).
"""
import json
import re
import sys
import unicodedata

import openpyxl

ORIGEN, DESTINO = sys.argv[1], sys.argv[2]

# ---- Normalización de nombres -------------------------------------------------
ACRONIMOS = {'APS', 'CGM', 'EMCO', 'RRHH', 'DDHH', 'REMEPAC', 'SS', 'N°1', 'N°2', 'N°3', 'ADM.'}
MINUSCULAS = {'de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'para', 'con', 'por', 'o', 'u'}
TILDES = {
    'SECRETARIA': 'SECRETARÍA', 'SUBSECRETARIA': 'SUBSECRETARÍA', 'SUBECRETARIA': 'SUBSECRETARÍA',
    'DIRECCION': 'DIRECCIÓN', 'SUBDIRECCION': 'SUBDIRECCIÓN', 'DIVISION': 'DIVISIÓN', 'SECCION': 'SECCIÓN',
    'COORDINACION': 'COORDINACIÓN', 'GESTION': 'GESTIÓN', 'PROMOCION': 'PROMOCIÓN', 'PREVENCION': 'PREVENCIÓN',
    'AREA': 'ÁREA', 'GENERO': 'GÉNERO', 'POLITICAS': 'POLÍTICAS', 'INCLUSION': 'INCLUSIÓN',
    'FORMACION': 'FORMACIÓN', 'COMUNICACION': 'COMUNICACIÓN', 'ESTADISTICAS': 'ESTADÍSTICAS',
    'ESTADISTICA': 'ESTADÍSTICA', 'EVALUACION': 'EVALUACIÓN', 'ILUMINACION': 'ILUMINACIÓN',
    'SEMAFOROS': 'SEMÁFOROS', 'PUBLICOS': 'PÚBLICOS', 'PUBLICO': 'PÚBLICO', 'ESPECTACULOS': 'ESPECTÁCULOS',
    'TECNICA': 'TÉCNICA', 'TECNICO': 'TÉCNICO', 'LOGISTICA': 'LOGÍSTICA', 'CREDITOS': 'CRÉDITOS',
    'JURIDICA': 'JURÍDICA', 'JURIDICO': 'JURÍDICO', 'ZOONOTICAS': 'ZOONÓTICAS', 'BROMATOLOGIA': 'BROMATOLOGÍA',
    'HEROES': 'HÉROES', 'GARCIA': 'GARCÍA', 'VIA': 'VÍA', 'MINORIA': 'MINORÍA', 'ANALISIS': 'ANÁLISIS',
    'AUDITORIAS': 'AUDITORÍAS', 'AUDITORIA': 'AUDITORÍA', 'INFORMATICA': 'INFORMÁTICA', 'INFORMATICO': 'INFORMÁTICO',
    'EPIMEDIOLOGIA': 'EPIDEMIOLOGÍA', 'PROTECCCIÓN': 'PROTECCIÓN', 'AMINISTRATIVA': 'ADMINISTRATIVA',
    'FISCALIAS': 'FISCALÍAS', 'TRANSITO': 'TRÁNSITO', 'CIVICA': 'CÍVICA', 'TELEFONICA': 'TELEFÓNICA',
    'LINEA': 'LÍNEA', 'DESAGUES': 'DESAGÜES', 'JOVEN': 'JOVEN', 'JÓVEN': 'JOVEN', 'MEDICOS': 'MÉDICOS',
    'ECONOMICO': 'ECONÓMICO', 'ECONOMICA': 'ECONÓMICA', 'POLITICA': 'POLÍTICA', 'PUBLICA': 'PÚBLICA',
    'DPTO.': 'DEPARTAMENTO', 'GRAL': 'GRAL.', 'GRAL.,': 'GRAL.',
}


def normalizar(texto):
    t = re.sub(r'\s+', ' ', str(texto)).strip()
    t = t.replace(' ,', ',')
    palabras = []
    for i, p in enumerate(t.split(' ')):
        clave = p.upper()
        coma = ''
        if clave.endswith(',') and clave != 'GRAL.,':
            clave, coma = clave[:-1], ','
        clave = TILDES.get(clave, clave)
        if clave in ACRONIMOS:
            palabras.append(clave.replace('ADM.', 'Adm.') + coma)
            continue
        partes = re.split(r'([/\-(])', clave)
        out = []
        for s in partes:
            if not s or s in '/-(':
                out.append(s)
                continue
            s2 = TILDES.get(s, s)
            if s2.rstrip(')') in ACRONIMOS:
                out.append(s2)
                continue
            low = s2.lower()
            out.append(low if (i > 0 and low in MINUSCULAS) else low[:1].upper() + low[1:])
        palabras.append(''.join(out) + coma)
    t = ' '.join(palabras)
    t = re.sub(r'\bGral\b(?!\.)', 'Gral.', t)
    t = t.replace('Gral..', 'Gral.')
    return t


def sin_tildes(t):
    return ''.join(c for c in unicodedata.normalize('NFD', t.upper()) if unicodedata.category(c) != 'Mn')


# ---- Clasificación ------------------------------------------------------------
def tipo(nombre):
    n = sin_tildes(nombre)
    if n == 'INTENDENCIA': return 'cabecera', 'Intendencia'
    if re.match(r'^(SECRETARIA|SUBSECRETARIA|SUBECRETARIA)\b', n) and 'JUZGADO' not in n and n != 'SECRETARIA':
        return ('subsecretaria' if n.startswith('SUB') else 'secretaria'), None
    if n in ('TRIBUNAL ADMINISTRATIVO MUNICIPAL', 'DEFENSORIA DEL PUEBLO', 'CONCEJO DELIBERANTE',
             'TRIBUNAL DE CUENTAS', 'TRIBUNAL DE FALTAS'):
        return 'organismo', None
    return 'area', None


def nivel(nombre):
    n = sin_tildes(nombre)
    reglas = [
        (r'^SUBDIRECCION (GRAL|GENERAL)', 'Subdirección General', 2),
        (r'^DIRECCION (GRAL|GENERAL)', 'Dirección General', 1),
        (r'^DIRECCION\b', 'Dirección', 1),
        (r'^COORDINACION', 'Coordinación', 0.5),
        (r'^(DEPARTAMENTO|DPTO)', 'Departamento', 3),
        (r'^DIVISION', 'División', 4),
        (r'^AREA', 'Área', 2.5),
        (r'^SECCION', 'Sección', 5),
        (r'^(JUZGADO|FISCALIA|DEFENSORIA|JUNTA|PRESIDENCIA|SECRETARIA)', 'Otra unidad', 1.5),
    ]
    for patron, etiqueta, rango in reglas:
        if re.match(patron, n):
            return etiqueta, rango
    return 'Otra unidad', 2


EXCLUIR = re.compile(r'^(CONCEJALES|BLOQUE |VOCALES)')

# ---- Lectura ------------------------------------------------------------------
wb = openpyxl.load_workbook(ORIGEN, read_only=True, data_only=True)
ws = wb.worksheets[0]
filas = [normalizar(r[0]) for r in ws.iter_rows(min_col=1, max_col=1, values_only=True) if r[0] and str(r[0]).strip()]

grupos = []          # [{grupo, unidades:[{nombre, secretaria, nivel, areas:[[nombre, nivel, padre]]}]}]
unidad = None
secretaria_actual = None
historial = []       # (nombre, rango) de la unidad actual, para buscar de quién depende cada área

for nombre in filas:
    clase, _ = tipo(nombre)
    if clase in ('secretaria', 'cabecera', 'organismo'):
        grupo = {'grupo': nombre if clase == 'secretaria' else ('Intendencia' if clase == 'cabecera' else 'Otros organismos municipales'), 'unidades': []}
        if clase == 'organismo' and grupos and grupos[-1]['grupo'] == 'Otros organismos municipales':
            grupo = grupos[-1]
        else:
            grupos.append(grupo)
        secretaria_actual = nombre if clase == 'secretaria' else None
        unidad = {'nombre': nombre, 'secretaria': nombre if clase != 'subsecretaria' else secretaria_actual,
                  'nivel': {'secretaria': 'Secretaría', 'cabecera': 'Intendencia', 'organismo': 'Organismo'}[clase], 'areas': []}
        grupo['unidades'].append(unidad)
        historial = []
        continue
    if clase == 'subsecretaria':
        unidad = {'nombre': nombre, 'secretaria': secretaria_actual, 'nivel': 'Subsecretaría', 'areas': []}
        grupos[-1]['unidades'].append(unidad)
        historial = []
        continue
    etiqueta, rango = nivel(nombre)
    # Cadena de dependencias: hacia arriba, cada vez a un nivel superior
    cadena, tope = [], rango
    for n, r in reversed(historial):
        if r < tope:
            cadena.append(n)
            tope = r
    historial.append((nombre, rango))
    if etiqueta == 'Sección' or EXCLUIR.match(sin_tildes(nombre)):
        continue
    unidad['areas'].append([nombre, etiqueta, cadena])

# Nombres repetidos dentro de una misma unidad: se aclara de quién dependen,
# subiendo por la cadena hasta que cada una quede distinta
for g in grupos:
    for u in g['unidades']:
        por_nombre = {}
        for a in u['areas']:
            por_nombre.setdefault(a[0], []).append(a)
        for nombre, repetidas in por_nombre.items():
            if len(repetidas) < 2:
                continue
            # Desde el nivel más alto de la cadena hacia abajo: la primera que las distingue
            cadenas = [list(reversed(a[2])) or [u['nombre']] for a in repetidas]
            for k in range(max(len(c) for c in cadenas)):
                etiquetas = [c[k] if k < len(c) else c[-1] for c in cadenas]
                if len(set(etiquetas)) == len(etiquetas):
                    for a, e in zip(repetidas, etiquetas):
                        a[0] = nombre + ' (' + e + ')'
                    break
            else:
                for n_, a in enumerate(repetidas, 1):
                    a[0] = nombre + ' (' + str(n_) + ')'
        # La propia Secretaría/Subsecretaría/organismo va primera (para quien la conduce)
        u['areas'] = [[u['nombre'], u['nivel']]] + [[a[0], a[1]] for a in u['areas']]

total = sum(len(u['areas']) for g in grupos for u in g['unidades'])
js = ('/* organigrama.js — GENERADO con herramientas/organigrama-a-js.py a partir del\n'
      '   organigrama en Excel. No editar a mano: regenerar si cambia el organigrama.\n'
      '   P1 = unidades (Secretarías, Subsecretarías y organismos) · P2 = sus áreas. */\n'
      'window.ORGANIGRAMA = ' + json.dumps(grupos, ensure_ascii=False, indent=1) + ';\n')
open(DESTINO, 'w', encoding='utf-8').write(js)
print('Unidades P1:', sum(len(g['unidades']) for g in grupos), '· Áreas P2:', total)
