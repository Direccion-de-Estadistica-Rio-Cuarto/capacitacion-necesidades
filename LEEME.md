# Plantilla de encuestas · Sistema de diseño Río Cuarto

Formulario de recolección de datos que usa **los mismos tokens, tipografía y componentes que los tableros**. Así, lo que se ve al responder una encuesta es igual a lo que se ve después al leer los resultados.

```
plantilla-encuestas/
├── index.html                ← Relevamiento de necesidades de capacitación (Modelo A): es lo que abre el sitio
├── relevamiento-capacitacion.html ← solo redirige a index.html (dirección anterior)
├── ejemplo-clima-laboral.html ← encuesta de ejemplo completa (copiala y editala)
├── sistema-de-diseno.html    ← guía visual del sistema; funciona sola, en cualquier carpeta
├── css/fuentes.css           ← Google Sans (igual que los tableros)
├── css/tokens.css            ← colores y medidas: MISMO archivo que los tableros, no se toca
├── css/tokens-encuesta.css   ← lo que suman las encuestas (fondos de estado, foco)
├── css/encuesta.css          ← header y componentes de formulario
├── js/tema.js                ← modo claro/oscuro (mismo archivo que los tableros)
├── js/encuesta.js            ← pasos, validación, condicionales, borrador y envío
├── assets/fonts/google-sans-latin-variable.woff2
├── assets/img/logo-gobierno.webp        ← escudo del header
├── assets/img/escudo-secretaria.png     ← escudos del footer
├── assets/img/escudo-datos.png
└── assets/img/ods/ods-rueda.png
```

Las páginas necesitan las carpetas `css`, `js` y `assets` al lado. `sistema-de-diseno.html`
trae todo incluido (fuente, escudo, estilos): si cambiás algún CSS, hay que regenerarla.

## Tipografía y header
- **Google Sans en todo**, también en botones, campos, opciones y códigos. Se carga desde
  `assets/fonts/`, no de internet.
- **Header igual al de Datos Río Cuarto**, sin el botón de iniciar sesión: escudo, Secretaría,
  Dirección y botón de tema. No achiques el nombre de la Secretaría (1.17rem / 700): es el
  mínimo de contraste para el blanco sobre el celeste.
- **Footer igual al del portal**: escudos de la Secretaría y de Datos Río Cuarto, botones
  Río Cuarto IA y Río Cuarto ODS (en una encuesta llevan al portal), Elaboración, Fuente y
  enlaces a Privacidad, Condiciones y Sistema de diseño.
- `css/tokens.css`, `css/fuentes.css` y `js/tema.js` son copias exactas de los del portal.
  Si cambian allá, copialos acá.

## Cómo armar una encuesta nueva
**La primera pregunta de toda encuesta es siempre el género**, y la agrega el script sola
(`p00_genero`). Es selección única y obligatoria, con las opciones Mujer, Varón, Otra identidad
y Prefiero no responder. «Otra identidad» despliega, de forma optativa, las categorías del
Censo 2022 (`p00_genero_detalle`). No la escribas en el HTML.

En el HTML va **solo lo propio de cada pregunta**. `js/encuesta.js` completa el resto: número,
asterisco, línea de tipo ("Selección única · obligatoria"), **NS/NC y «Otro» en todas las
preguntas**, las escalas y las justificaciones.

| Necesito… | Cómo |
|---|---|
| Una página o bloque | `<section class="seccion">` (desde la segunda, con `hidden`) |
| Que sea obligatoria | `data-requerida` en el `.pregunta` |
| Selección única o múltiple | `<fieldset class="pregunta">` + `.opciones` con `<label class="opcion">` |
| Máximo o mínimo de casillas | `data-max="2"` / `data-min="1"` |
| **Likert con caras** | `<fieldset class="pregunta" data-tipo="likert" data-escala="conformidad" data-nombre="p04_ambiente">` + `<legend>`. Escalas: `conformidad`, `acuerdo`, `satisfaccion`, `calidad`, `frecuencia` |
| **NPS** (satisfacción ciudadana) | `data-tipo="nps"` + `data-nombre` + `<legend>` |
| **eNPS** (clima laboral) | `data-tipo="enps"` + `data-nombre` + `<legend>`. Con `data-desde="1"` va de 1 a 10 |
| Justificación si es desfavorable | Automática y obligatoria: Likert 2 y 1, NPS y eNPS de 0 a 6. Se cambia con `data-desfavorables="5\|4"` o `data-justificacion="…"` |
| Matriz | `.pregunta.matriz-pregunta` con `data-nombre` + `table.matriz` (el script suma la columna NS/NC y la fila «Otro») |
| Condicional a mano | `data-mostrar-si="p07=no"` (también `a=x\|y`, `a!=x`, `a`, `a=x && b=y`) |
| No agregar NS/NC ni «Otro» | `data-sin-extras` (usar con criterio) |

**Paneles de apertura**: los chips (código del formulario, anonimato), el botón del protocolo
(`data-abrir-modal="protocolo"` abre el `<dialog id="protocolo">`) y el aviso Propósito van en
`<div class="portada" data-portada>`. Solo se ven al abrir la encuesta.

**Modos**: el botón `data-accion="modo"` alterna entre *paso a paso* (una sección por vez) y
*formulario completo* (todo de principio a fin). La elección queda guardada en el navegador.

**Nombres y valores**: `pNN_concepto` (son las columnas del dataset). NS/NC = `ns_nc` siempre.
«Otro» = `otro` + texto en `<nombre>_otro`. Justificación = `<nombre>_porque`.
Likert 5 (más favorable) a 1 (menos favorable).

## Qué hace el JS al enviar
- Valida todo lo visible. En paso a paso valida cada sección antes de avanzar.
- Lo que está oculto por una condicional (o una justificación que ya no corresponde) no se envía.
- **Sello temporal redondeado a la hora** (`2026-11-19T14:00:00.000Z`).
- **Sanitiza los textos libres**: los correos quedan como `[correo omitido]` y los DNI o CUIL
  como `[documento omitido]`.
- Envía el JSON por POST a `data-endpoint`. Sin endpoint, solo lo muestra en la consola del navegador (para probar).
- Guarda un borrador en el dispositivo mientras se responde.

Del protocolo quedan del lado del servidor y del tablero: **no guardar IP ni metadatos** en el
servidor que recibe el `data-endpoint`, y aplicar la **regla de los 5 casos** al publicar.

## Accesibilidad (mismos criterios que los tableros)
Tiene "Saltar al contenido", `label`/`legend` en todas las preguntas (nunca solo `placeholder`), errores con ícono y texto (no dependen solo del color) unidos al campo por `aria-describedby`, foco visible, `role="progressbar"`, objetivos táctiles de 44 px y respeto de `prefers-reduced-motion`.

## Versión impresa
Al imprimir (Ctrl+P) aparecen todas las secciones juntas, sin header ni botones, como cuestionario en papel para relevamiento en campo.

## Norma de calidad (Decreto N° 1681/2023)
Entre los paneles de apertura, el chip verde «Sistema de Gestión de Calidad · Decreto N° 1681/2023»
(`.chip--norma`) abre el modal `#decreto-1681`. El modal tiene el texto legal completo transcrito,
el escudo de la ciudad (`assets/img/escudo-ciudad.png`), los firmantes y un enlace al PDF original
(`assets/docs/decreto-1681-2023.pdf`). Las firmas digitalizadas están en `assets/img/firma-antonetti.png` y
`assets/img/firma-llamosas.png`.

## Relevamiento de necesidades de capacitación (Modelo A)
`index.html` + `js/relevamiento-capacitacion.js`, según el borrador 4. Es la página que abre el sitio
(en GitHub Pages, la dirección principal). `relevamiento-capacitacion.html` solo redirige ahí.

- **Header**: dice «Secretaría de Gobierno · Dirección General de Recursos Humanos» (en lugar del
  de la Dirección de Estadística), y no lleva zócalo.
- **Año**: se cambia solo en `<meta name="anio" content="2027">`. Se usa en el título, las
  opciones de semestre y la urgencia «Alta (primer semestre 2027)».
- **Listado de áreas (P1 y P2)**: sale del organigrama oficial, en `js/organigrama.js`. Si el
  organigrama cambia, regeneralo desde el Excel (requiere `pip install openpyxl`):
  `python herramientas/organigrama-a-js.py ORGANIGRAMA.xlsx js/organigrama.js`.
  P1 agrupa cada Secretaría con sus Subsecretarías (más Intendencia y otros organismos); P2 lista
  sus áreas hasta División (sin Secciones). Se guardan el nivel del área (`p02_nivel`) y la
  Secretaría de la que depende (`p01_secretaria_cabecera`).
- **Catálogo (P4 y P6)**: en `CATALOGO`, el mismo script. Es el Anexo del borrador 4: G + E1.1, sin «Otro».
- **Agenda de reuniones (14.1)**: es la agenda de citas de Google Calendar de la Dirección, embebida
  (el `<iframe>` de la 14.1 en `index.html`; para cambiarla, reemplazá la URL en `data-src` y en el
  enlace de abajo). Se carga recién cuando la persona responde «Sí» en la 14. La reserva queda en
  Google: el formulario solo registra si la persona marcó «Ya reservé mi turno» (`p14_1_reservado`).
  Si el calendario aparece como «contenido bloqueado», la página de reservas no es pública (Google
  Workspace puede limitarla a cuentas del municipio): hay que hacerla pública en la configuración de la
  agenda de citas, o pedirlo al administrador. Mientras tanto, el botón «Abrir la agenda en otra
  pestaña» permite reservar igual.
- **Identificado**: `data-anonima="no"` en el `<form>`. Se guarda la hora exacta y no se
  enmascaran los contactos.
- **Sin NS/NC ni «Otro» automáticos**: `data-sin-extras` en el `<form>`, porque el borrador
  define las opciones exactas. «Otro/a» va solo en P2, 8.2 y P10.
- **Sin pregunta de género**: `data-sin-genero` en el `<form>`. Así la numeración coincide con el
  borrador 4 (la Secretaría es la pregunta 1). Las demás encuestas la siguen teniendo.
- **Constancia en PDF**: se genera en el navegador, sin bibliotecas externas. Trae los datos de la
  constancia y, debajo, **todas las preguntas que la persona vio con lo que respondió**, en palabras
  (no en códigos), agrupadas por bloque; pasa de página sola y numera las páginas.
- **Planilla de Google Sheets**: ver `apps-script/recibir-respuestas.gs` y pegar la URL `/exec`
  en `data-endpoint`.

## Atributos agregados a la plantilla
`data-subpregunta` (numera 4.1, 4.2…), `data-requerida-todos`, `data-max-lineas`,
`data-tipo-texto`, `data-tipo="contacto"` (nombre + celular de 10 dígitos + mail, validados;
el celular se guarda como 549 + 10 dígitos), contador «Elegiste X de N» con bloqueo al llegar
al máximo en toda pregunta con `data-max`, y `data-anonima="no"`.

## Herramientas (carpeta `herramientas/`)
Se corren desde la carpeta raíz del proyecto, con Python 3. Solo la del organigrama
necesita instalar algo (`pip install openpyxl`).

| Para… | Comando |
|---|---|
| Regenerar la guía visual `sistema-de-diseno.html` después de cambiar un CSS/JS o la guía | `python herramientas/armar-sistema-de-diseno.py` |
| Armar una vista previa de una encuesta en un solo archivo (sin servidor) | `python herramientas/armar-vista-previa.py index.html` |
| Cargar un organigrama nuevo en P1 y P2 del relevamiento | `python herramientas/organigrama-a-js.py ORGANIGRAMA.xlsx js/organigrama.js` |

- La guía visual se edita en `herramientas/fuentes/sistema-de-diseno.html` (versión con enlaces);
  `sistema-de-diseno.html`, en la raíz, es la versión armada que funciona sola.
- Las vistas previas quedan en `vista-previa/`. Son solo para mirar: la encuesta real es la página
  con sus carpetas `css/`, `js/` y `assets/`.
- `herramientas/organigrama-revision.csv`: una fila por área, para revisar con RRHH cómo quedó el
  organigrama cargado.

## Para verla en la computadora
Abrí la carpeta en VS Code y usá **Live Server** (clic derecho sobre el `.html` → *Open with Live
Server*), o desde la carpeta: `python -m http.server 5500` y abrí `http://localhost:5500/`.
