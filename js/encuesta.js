/* ==========================================================================
   encuesta.js — Lógica genérica de la plantilla. No hace falta tocarlo para
   armar una encuesta nueva: todo se declara en el HTML con atributos.

   PREGUNTAS (el script completa lo repetitivo):
     <fieldset class="pregunta" data-requerida> + .opciones   → única / múltiple
     <fieldset class="pregunta" data-tipo="likert" data-escala="conformidad"
               data-nombre="p08_ambiente" data-requerida>      → Likert con caras
     <fieldset class="pregunta" data-tipo="nps"  data-nombre="…">  → NPS ciudadano
     <fieldset class="pregunta" data-tipo="enps" data-nombre="…">  → eNPS clima laboral
     <div class="pregunta matriz-pregunta" data-nombre="…">         → matriz

   PRIMERA PREGUNTA SIEMPRE: género (p00_genero), la agrega el script sola.
   Excepción: data-sin-genero en el <form>.

   A TODAS las preguntas se les agrega automáticamente:
     · NS/NC (valor "ns_nc") y «Otro» con su campo de texto (<nombre>_otro)
       — en las abiertas (texto, número, fecha) solo NS/NC, porque «Otro» no aplica.
     · el número (en un form.encuesta), el asterisco y la línea de tipo
       ("Selección única · obligatoria").
   A las Likert, NPS y eNPS se les agrega una justificación OBLIGATORIA
   (<nombre>_porque) que aparece solo si la respuesta es desfavorable.

   OTROS ATRIBUTOS
     data-mostrar-si="p07=no"      → condicional (también a=x|y, a!=x, a, a=x && b=y)
     data-min / data-max            → mínimo / máximo de casillas
     data-desfavorables="1|2"       → qué valores piden justificación
     data-justificacion="Texto"     → enunciado propio de la justificación
     data-sin-extras                → no agregar NS/NC ni «Otro» (usar con criterio).
                                      Puesto en el <form>, vale para toda la encuesta.
     data-subpregunta               → se numera como la anterior + ".1", ".2"… (4.1)
     data-requerida-todos           → obligatorios TODOS los campos de la pregunta
     data-max-lineas="4"            → textarea: máximo de renglones con texto
     data-exclusiva (en una casilla) → al marcarla se desmarcan las demás («Ninguna»)
     data-tipo-texto="…"            → texto propio para la línea de tipo
     data-tipo="contacto"           → nombre y apellido + celular (10 dígitos) + mail,
                                      con formato validado; si es obligatoria: nombre
                                      y al menos un medio de contacto
   EN EL <form>
     data-anonima="no"              → encuesta identificada: no redondea la hora ni
                                      enmascara correos/documentos al enviar
   AÑO: <meta name="anio" content="2027"> en el <head> llena todo <span data-anio>
   y reemplaza {anio} en el título de la pestaña.
   EVENTOS para scripts propios de una encuesta: encuesta:restaurar (antes de
   cargar un borrador), encuesta:restaurado (después) y encuesta:enviada.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  var cont = 0;
  function nuevoId(p) { return (p || 'e') + '-' + (++cont); }
  function crear(html) { var t = doc.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function guardarLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function leerLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* ---------- Íconos ---------------------------------------------------- */
  var trazo = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var CARAS = {
    5: '<circle cx="12" cy="12" r="9.5"/><path d="M8 9.8q1-1.3 2 0M14 9.8q1-1.3 2 0"/><path d="M7.5 13.5h9q-1 4-4.5 4t-4.5-4z"/>',
    4: '<circle cx="12" cy="12" r="9.5"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/><path d="M8.5 14.5q3.5 3.2 7 0"/>',
    3: '<circle cx="12" cy="12" r="9.5"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/><path d="M9 15.5h6"/>',
    2: '<circle cx="12" cy="12" r="9.5"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/><path d="M8.5 16.8q3.5-3.2 7 0"/>',
    1: '<circle cx="12" cy="12" r="9.5"/><path d="M8 8.6l2 2m0-2l-2 2M14 8.6l2 2m0-2l-2 2"/><path d="M8 17q4-4 8 0"/>'
  };
  function cara(v) { return '<svg class="likert__cara" viewBox="0 0 24 24" ' + trazo + ' aria-hidden="true">' + CARAS[v] + '</svg>'; }
  var ICONO_ESCALA = '<svg class="icono" viewBox="0 0 24 24" ' + trazo + ' aria-hidden="true"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><path d="M15 4v4M9 10v4M17 16v4"/></svg>';
  var ICONO_ERROR = '<svg class="icono" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 17q.43 0 .71-.29T13 16t-.29-.71T12 15t-.71.29T11 16t.29.71T12 17m-1-4h2V7h-2zm1 9q-2.07 0-3.9-.79t-3.17-2.14T2.79 15.9T2 12t.79-3.9t2.14-3.17T8.1 2.79T12 2t3.9.79t3.17 2.14t2.14 3.17T22 12t-.79 3.9t-2.14 3.17t-3.17 2.14T12 22"/></svg>';

  /* ---------- Escalas Likert (valor 5 = más favorable … 1 = menos) ----- */
  var ESCALAS = {
    conformidad: { titulo: 'Escala de conformidad',
      opciones: ['Muy conforme', 'Conforme', 'Ni conforme ni disconforme', 'Poco conforme', 'Nada conforme'],
      porque: '¿Por qué no estás conforme? Contanos qué te llevó a esa respuesta y qué habría que mejorar.' },
    acuerdo: { titulo: 'Escala de acuerdo',
      opciones: ['Muy de acuerdo', 'De acuerdo', 'Ni de acuerdo ni en desacuerdo', 'En desacuerdo', 'Muy en desacuerdo'],
      porque: '¿Por qué no estás de acuerdo? Contanos qué te llevó a esa respuesta.' },
    satisfaccion: { titulo: 'Escala de satisfacción',
      opciones: ['Muy satisfecho/a', 'Satisfecho/a', 'Ni satisfecho/a ni insatisfecho/a', 'Insatisfecho/a', 'Muy insatisfecho/a'],
      porque: '¿Por qué no estás satisfecho/a? Contanos qué habría que mejorar.' },
    calidad: { titulo: 'Escala de calidad',
      opciones: ['Muy buena', 'Buena', 'Regular', 'Mala', 'Muy mala'],
      porque: '¿Por qué te pareció así? Contanos qué habría que mejorar.' },
    frecuencia: { titulo: 'Escala de frecuencia',
      opciones: ['Siempre', 'Casi siempre', 'A veces', 'Casi nunca', 'Nunca'],
      porque: '¿Por qué? Contanos qué pasa en esos casos.' }
  };

  var NPS = {
    nps:  { meta: 'Escala de recomendación (NPS)', porque: '¿Por qué elegiste ese puntaje? Contanos qué tendríamos que mejorar.' },
    enps: { meta: 'Escala de recomendación (eNPS)', porque: '¿Qué haría falta para que recomiendes trabajar en tu área?' }
  };

  /* ---------- Pregunta de género: OBLIGATORIA y PRIMERA en toda encuesta ---
     La agrega el script al comienzo de la primera sección de cada form.encuesta
     (si ya hay una con data-genero, la mueve al primer lugar). Mismas opciones
     y códigos en todas las encuestas, para poder cruzarlas. Las opciones de
     «Otra identidad» siguen las categorías del Censo 2022 (INDEC) y son
     optativas. «Prefiero no responder» cumple el papel de NS/NC y «Otra
     identidad» el de «Otro»: por eso esta pregunta no lleva los extras. */
  var GENERO = {
    nombre: 'p00_genero',
    opciones: [['mujer', 'Mujer'], ['varon', 'Varón'], ['otra_identidad', 'Otra identidad'], ['ns_nc', 'Prefiero no responder']],
    detalle: [['mujer_trans_travesti', 'Mujer trans / travesti'], ['varon_trans', 'Varón trans / masculinidad trans'],
              ['no_binario', 'No binario'], ['otra_ninguna', 'Otra identidad / ninguna de las anteriores']]
  };
  function generoHTML() {
    var n = GENERO.nombre;
    return '<fieldset class="pregunta pregunta--genero" data-genero data-requerida data-sin-extras>' +
      '<legend>¿Con qué género te identificás?</legend>' +
      '<div class="opciones opciones--2col">' + GENERO.opciones.map(function (o) {
        return '<label class="opcion' + (o[0] === 'ns_nc' ? ' opcion--nsnc' : '') + '"><input type="radio" name="' + n + '" value="' + o[0] + '"> ' + o[1] + '</label>';
      }).join('') + '</div>' +
      '<div class="genero-detalle" data-mostrar-si="' + n + '=otra_identidad" hidden>' +
        '<p class="genero-detalle__titulo">Si querés, especificá <span class="texto-suave">(opcional · categorías del Censo 2022)</span></p>' +
        '<div class="opciones opciones--2col">' + GENERO.detalle.map(function (o) {
          return '<label class="opcion"><input type="radio" name="' + n + '_detalle" value="' + o[0] + '"> ' + o[1] + '</label>';
        }).join('') + '</div>' +
      '</div>' +
    '</fieldset>';
  }
  function asegurarGenero(form) {
    var primera = form.querySelector('.seccion');
    // Excepción explícita: <form … data-sin-genero> (por ejemplo, un relevamiento identificado)
    if (!primera || form.hasAttribute('data-sin-genero')) return;
    var g = form.querySelector('[data-genero]') || crear(generoHTML());
    var enc = primera.querySelector(':scope > .seccion__encabezado');
    if (enc) enc.after(g); else primera.prepend(g);
  }

  /* ---------- Construcción de preguntas -------------------------------- */
  function nombreDe(p) {
    if (p.dataset.nombre) return p.dataset.nombre;
    var c = p.querySelector('input[name], select[name], textarea[name]');
    return (p.dataset.nombre = (c && c.name) || nuevoId('p'));
  }

  function opcionHTML(tipo, nombre, valor, texto, clase) {
    return '<label class="opcion ' + (clase || '') + '"><input type="' + tipo + '" name="' + nombre + '" value="' + valor + '"> ' + texto + '</label>';
  }
  function nsncHTML(tipo, nombre) {
    return opcionHTML(tipo, nombre, 'ns_nc', '<abbr title="No sabe / No contesta">NS/NC</abbr>', 'opcion--nsnc');
  }
  function otroHTML(tipo, nombre) {
    return '<label class="opcion opcion--otro"><input type="' + tipo + '" name="' + nombre + '" value="otro"> Otro' +
      '<input class="campo" type="text" name="' + nombre + '_otro" data-otro-texto aria-label="Especificá a qué te referís con «Otro»" placeholder="¿Cuál?" maxlength="200"></label>';
  }
  function extrasHTML(tipo, nombre) {
    return '<div class="opciones opciones--extras">' + nsncHTML(tipo, nombre) + otroHTML(tipo, nombre) + '</div>';
  }

  function agregarJustificacion(p, nombre, valores, texto) {
    if (p.hasAttribute('data-sin-justificacion')) return;
    var id = nuevoId('porque');
    var j = crear(
      '<div class="pregunta pregunta--justificacion" data-mostrar-si="' + nombre + '=' + valores + '" data-requerida data-sin-extras hidden>' +
        '<label class="pregunta__enunciado" for="' + id + '">' + (p.dataset.justificacion || texto) + '</label>' +
        '<p class="pregunta__ayuda">Aparece porque elegiste una respuesta desfavorable: es obligatoria. No incluyas nombres ni datos personales.</p>' +
        '<textarea class="campo" id="' + id + '" name="' + nombre + '_porque" maxlength="500"></textarea>' +
        '<div class="contador" aria-live="polite"></div>' +
      '</div>');
    p.after(j);
  }

  function construirLikert(p) {
    var esc = ESCALAS[p.dataset.escala] || ESCALAS.conformidad;
    var nombre = nombreDe(p);
    var html = '<div class="likert">' + esc.opciones.map(function (texto, i) {
      var v = 5 - i;
      return '<label class="likert__opcion likert__opcion--' + v + '"><input type="radio" name="' + nombre + '" value="' + v + '">' +
             cara(v) + '<span class="likert__texto">' + texto + '</span></label>';
    }).join('') + '</div>';
    p.insertAdjacentHTML('beforeend', html + (p.hasAttribute('data-sin-extras') ? '' : extrasHTML('radio', nombre)));
    agregarJustificacion(p, nombre, p.dataset.desfavorables || '1|2', esc.porque);
  }

  function construirNPS(p) {
    var conf = NPS[p.dataset.tipo];
    var nombre = nombreDe(p);
    var desde = p.dataset.desde ? +p.dataset.desde : 0;
    var grupo = function (v) { return v <= 6 ? 'detractor' : v <= 8 ? 'neutro' : 'promotor'; };
    var botones = '';
    for (var v = desde; v <= 10; v++) {
      var extremo = v === desde ? ' aria-label="' + v + ', nada probable"' : v === 10 ? ' aria-label="10, totalmente probable"' : '';
      botones += '<label class="nps__punto nps__punto--' + grupo(v) + '"><input type="radio" name="' + nombre + '" value="' + v + '"' + extremo + '><span>' + v + '</span></label>';
    }
    var detr = []; for (var d = desde; d <= 6; d++) detr.push(d);
    var html =
      '<div class="nps" style="--puntos:' + (11 - desde) + '">' + botones + '</div>' +
      '<div class="nps__leyenda">' +
        '<span class="nps__grupo--detractor"><i aria-hidden="true"></i>' + desde + ' = Nada probable (Detractores: ' + desde + ' a 6)</span>' +
        '<span class="nps__grupo--neutro"><i aria-hidden="true"></i>Neutros (7 a 8)</span>' +
        '<span class="nps__grupo--promotor"><i aria-hidden="true"></i>10 = Totalmente probable (Promotores: 9 a 10)</span>' +
      '</div>';
    p.insertAdjacentHTML('beforeend', html + (p.hasAttribute('data-sin-extras') ? '' : extrasHTML('radio', nombre)));
    agregarJustificacion(p, nombre, p.dataset.desfavorables || detr.join('|'), conf.porque);
  }

  /* ---------- Datos de contacto: nombre + celular/WhatsApp + mail ------- */
  function construirContacto(p) {
    var n = nombreDe(p), id = nuevoId('contacto');
    p.insertAdjacentHTML('beforeend',
      '<div class="contacto">' +
        '<div class="contacto__campo contacto__campo--ancho"><label for="' + id + '-n">Nombre y apellido</label>' +
          '<input class="campo" id="' + id + '-n" type="text" name="' + n + '_nombre" autocomplete="name" maxlength="120"></div>' +
        '<div class="contacto__campo"><label for="' + id + '-c">Celular / WhatsApp</label>' +
          '<input class="campo" id="' + id + '-c" type="tel" name="' + n + '_celular" data-celular inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="3584123456" aria-describedby="' + id + '-ca">' +
          '<p class="contacto__ayuda" id="' + id + '-ca">Código de área + número: 10 dígitos, sin 0 ni 15.</p></div>' +
        '<div class="contacto__campo"><label for="' + id + '-m">Mail</label>' +
          '<input class="campo" id="' + id + '-m" type="email" name="' + n + '_mail" autocomplete="email" maxlength="120" placeholder="nombre@dominio.com"></div>' +
      '</div>');
  }
  function celularValido(v) { var d = v.replace(/\D/g, ''); return /^[1-9]\d{9}$/.test(d) && d.indexOf('15') !== 0; }
  function mailValido(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); }

  function agregarExtras(p) {
    if (p.closest('[data-sin-extras]') || p.dataset.tipo) return;
    var nombre = nombreDe(p);

    // Matriz: columna NS/NC y fila «Otro»
    if (p.classList.contains('matriz-pregunta')) {
      var tabla = p.querySelector('table.matriz');
      if (!tabla.querySelector('input[value="ns_nc"]')) {
        tabla.querySelector('thead tr').insertAdjacentHTML('beforeend', '<th scope="col"><abbr title="No sabe / No contesta">NS/NC</abbr></th>');
        $$('tbody tr', tabla).forEach(function (tr) {
          var r = tr.querySelector('input[type="radio"]');
          tr.insertAdjacentHTML('beforeend', '<td><input type="radio" name="' + r.name + '" value="ns_nc" aria-label="' + tr.querySelector('th').textContent.trim() + ': NS/NC"></td>');
        });
      }
      if (!tabla.querySelector('.matriz__otro')) {
        var valores = $$('tbody tr:first-child input[type="radio"]', tabla).map(function (i) { return i.value; });
        var celdas = valores.map(function (v) {
          return '<td><input type="radio" name="' + nombre + '_otro_valor" value="' + v + '" aria-label="Otro aspecto: ' + (v === 'ns_nc' ? 'NS/NC' : v) + '"></td>';
        }).join('');
        tabla.querySelector('tbody').insertAdjacentHTML('beforeend',
          '<tr class="matriz__otro"><th scope="row"><input class="campo" type="text" name="' + nombre + '_otro" data-otro-matriz placeholder="Otro (especificá)" aria-label="Otro aspecto: especificá cuál" maxlength="120"></th>' + celdas + '</tr>');
      }
      return;
    }

    var opciones = p.querySelector('.opciones:not(.opciones--extras)');
    if (opciones) {
      var tipo = opciones.querySelector('input').type;
      if (!opciones.querySelector('input[value="ns_nc"]')) opciones.insertAdjacentHTML('beforeend', nsncHTML(tipo, nombre));
      if (!opciones.querySelector('.opcion--otro, input[value="otro"]')) opciones.insertAdjacentHTML('beforeend', otroHTML(tipo, nombre));
      return;
    }

    var select = p.querySelector('select');
    if (select) {
      if (!select.querySelector('option[value="ns_nc"]')) select.insertAdjacentHTML('beforeend', '<option value="ns_nc">NS/NC (no sabe / no contesta)</option>');
      if (!select.querySelector('option[value="otro"]')) select.insertAdjacentHTML('beforeend', '<option value="otro">Otro</option>');
      if (!p.querySelector('.otro-detalle')) {
        var id = nuevoId('otro');
        select.insertAdjacentHTML('afterend',
          '<div class="otro-detalle" hidden><label class="texto-chico" for="' + id + '">¿Cuál?</label>' +
          '<input class="campo" id="' + id + '" type="text" name="' + select.name + '_otro" data-otro-texto maxlength="200"></div>');
      }
      return;
    }

    // Abiertas (texto, número, fecha, correo): NS/NC deshabilita el campo
    var campo = p.querySelector('input:not([type="radio"]):not([type="checkbox"]), textarea');
    if (campo && !p.querySelector('.nsnc-abierta')) {
      var ancla = p.querySelector('.contador') || campo;
      ancla.insertAdjacentHTML('afterend',
        '<label class="nsnc-abierta"><input type="checkbox" name="' + campo.name + '" value="ns_nc"> ' +
        '<abbr title="No sabe / No contesta">NS/NC</abbr> · Prefiero no responder / no sé</label>');
    }
  }

  function tipoDe(p) {
    var t = p.dataset.tipo;
    if (p.dataset.tipoTexto) return p.dataset.tipoTexto;
    if (t === 'contacto') return 'Datos de contacto';
    if (t === 'likert') return 'Selección única';
    if (NPS[t]) return NPS[t].meta;
    if (p.classList.contains('matriz-pregunta')) return 'Matriz · una respuesta por fila';
    var i = p.querySelector('.opciones:not(.opciones--extras) input');
    if (i && i.type === 'checkbox') return 'Selección múltiple' + (p.dataset.max ? ' (hasta ' + p.dataset.max + ')' : '');
    if (i) return 'Selección única';
    if (p.querySelector('select')) return 'Lista desplegable';
    if (p.querySelector('textarea')) return 'Respuesta abierta';
    var c = p.querySelector('input');
    return ({ number: 'Número', date: 'Fecha', email: 'Correo electrónico' })[c && c.type] || 'Respuesta corta';
  }

  function completarEncabezado(p) {
    var enc = p.querySelector(':scope > legend, :scope > .pregunta__enunciado');
    if (!enc || enc.querySelector('.pregunta__texto')) return;
    var texto = doc.createElement('span');
    texto.className = 'pregunta__texto';
    Array.prototype.slice.call(enc.childNodes).forEach(function (n) {
      if (!(n.classList && n.classList.contains('pregunta__numero'))) texto.appendChild(n);
    });
    enc.appendChild(texto);
    var req = p.hasAttribute('data-requerida');
    if (req && !texto.querySelector('.requerido')) texto.insertAdjacentHTML('beforeend', '<span class="requerido" aria-hidden="true"> *</span>');
    if (!p.querySelector(':scope > .pregunta__meta')) {
      enc.insertAdjacentHTML('afterend', '<p class="pregunta__meta">' + tipoDe(p) + ' · ' + (req ? 'obligatoria' : 'opcional') + '</p>');
    }
  }

  function numerar(form) {
    var n = 0, sub = 0;
    $$('.pregunta', form).forEach(function (p) {
      if (p.hasAttribute('data-sin-numero')) return;
      var enc = p.querySelector(':scope > legend, :scope > .pregunta__enunciado');
      if (!enc) return;
      var esSub = p.classList.contains('pregunta--justificacion') || p.hasAttribute('data-subpregunta');
      var num = esSub ? n + '.' + (++sub) : (sub = 0, String(++n));
      if (esSub) p.classList.add('pregunta--sub');
      var badge = enc.querySelector('.pregunta__numero');
      if (!badge) enc.insertAdjacentHTML('afterbegin', '<span class="pregunta__numero">' + num + '</span>');
    });
  }

  function leyendasDeEscala(raiz) {
    $$('.pregunta[data-tipo="likert"]', raiz).forEach(function (p) {
      var clave = p.dataset.escala || 'conformidad', esc = ESCALAS[clave] || ESCALAS.conformidad;
      var cont = p.closest('.seccion, .demo') || p.parentNode;
      if (cont.querySelector('.aviso--escala[data-escala="' + clave + '"]')) return;
      p.insertAdjacentHTML('beforebegin',
        '<div class="aviso aviso--info aviso--escala" data-escala="' + clave + '" role="note">' + ICONO_ESCALA +
        '<p><strong>' + esc.titulo + ':</strong> ' + esc.opciones.join(' · ') + '.</p></div>');
    });
  }

  function ampliar(raiz) {
    $$('form.encuesta', raiz).forEach(asegurarGenero);
    $$('[data-insertar-genero]', raiz).forEach(function (el) { el.replaceWith(crear(generoHTML())); });
    $$('.pregunta[data-tipo="likert"]', raiz).forEach(construirLikert);
    $$('.pregunta[data-tipo="nps"], .pregunta[data-tipo="enps"]', raiz).forEach(construirNPS);
    $$('.pregunta[data-tipo="contacto"]', raiz).forEach(construirContacto);
    $$('.pregunta', raiz).forEach(agregarExtras);
    // Contador "Elegiste X de N" en las de selección múltiple con máximo
    $$('.pregunta[data-max]', raiz).forEach(function (p) {
      var ops = p.querySelector('.opciones');
      if (!ops || !ops.querySelector('input[type="checkbox"]') || p.querySelector('.contador-seleccion')) return;
      ops.insertAdjacentHTML('beforebegin', '<p class="contador-seleccion" aria-live="polite"></p>');
    });
    leyendasDeEscala(raiz);
    $$('form.encuesta', raiz).forEach(numerar);
    $$('.pregunta', raiz).forEach(function (p) {
      completarEncabezado(p);
      if (p.querySelector('.pregunta__numero')) p.classList.add('pregunta--numerada');
    });
  }

  /* ---------- Valores y lógica condicional ----------------------------- */
  function valores(nombre) {
    return $$('[name="' + nombre + '"]').filter(function (el) {
      if (el.disabled) return false;
      if (el.type === 'radio' || el.type === 'checkbox') return el.checked;
      return el.value.trim() !== '';
    }).map(function (el) { return el.value; });
  }

  // Formato: "nombre=valor" · "nombre=v1|v2" · "nombre!=valor" · "nombre" (respondida) · "a=x && b=y"
  function cumple(regla) {
    return regla.split('&&').every(function (parte) {
      var m = parte.trim().match(/^([\w-]+)\s*(!?=)?\s*(.*)$/);
      if (!m) return true;
      var v = valores(m[1]);
      if (!m[2]) return v.length > 0;
      var ops = m[3].split('|').map(function (s) { return s.trim(); });
      var hay = v.some(function (x) { return ops.indexOf(x) !== -1; });
      return m[2] === '=' ? hay : !hay;
    });
  }

  function aplicarCondiciones() {
    // 1) Condicionales: lo oculto no se valida ni se envía.
    //    (Las secciones solo se habilitan/deshabilitan; mostrarlas es tarea de la navegación.)
    $$('[data-mostrar-si]').forEach(function (el) {
      var visible = cumple(el.dataset.mostrarSi);
      if (!el.classList.contains('seccion')) el.hidden = !visible;
      $$('input, select, textarea', el).forEach(function (c) { c.disabled = !visible; });
    });
    // 2) «Otro» en opciones: el texto se despliega y habilita solo si está marcado
    $$('.opcion--otro').forEach(function (o) {
      var marca = o.querySelector('input[type="radio"], input[type="checkbox"]');
      var txt = o.querySelector('input[type="text"]');
      if (txt) txt.disabled = marca.disabled || !marca.checked;
    });
    // 3) «Otro» en listas desplegables
    $$('.otro-detalle').forEach(function (d) {
      var sel = d.previousElementSibling;
      var on = sel && !sel.disabled && sel.value === 'otro';
      d.hidden = !on;
      d.querySelector('input').disabled = !on;
    });
    // 4) NS/NC en abiertas: deshabilita el campo
    $$('.nsnc-abierta input').forEach(function (chk) {
      var p = chk.closest('.pregunta');
      $$('input:not([type="checkbox"]), textarea', p).forEach(function (c) {
        if (chk.disabled) return;
        c.disabled = chk.checked;
      });
    });
    // 5) Máximo de opciones: "Elegiste X de N" y bloqueo del resto al llegar al tope
    $$('.pregunta[data-max]').forEach(function (p) {
      var max = +p.dataset.max;
      var casillas = $$('.opciones input[type="checkbox"]:not([value="ns_nc"]):not([data-exclusiva])', p);  // NS/NC y «Ninguna» no cuentan ni se bloquean
      // Si está oculta por una condicional, el paso 1 ya la deshabilitó: no tocar
      if (!casillas.length || p.hidden || p.closest('[hidden]:not(.seccion)')) return;
      var n = casillas.filter(function (c) { return c.checked; }).length;
      casillas.forEach(function (c) {
        var bloquear = n >= max && !c.checked;
        if (bloquear) { c.disabled = true; c.dataset.bloqueada = ''; }
        else if (c.hasAttribute('data-bloqueada')) { c.disabled = false; c.removeAttribute('data-bloqueada'); }
        var op = c.closest('.opcion'); if (op) op.classList.toggle('opcion--bloqueada', bloquear);
      });
      var cont = p.querySelector('.contador-seleccion');
      if (cont) {
        cont.textContent = 'Elegiste ' + n + ' de ' + max;
        cont.classList.toggle('contador-seleccion--completo', n >= max);
      }
    });
  }

  // NS/NC (y toda opción con data-exclusiva, como «Ninguna») excluye al resto
  // de las opciones en las de selección múltiple
  function exclusividadNSNC(e) {
    var t = e.target;
    if (t.type !== 'checkbox' || !t.checked) return;
    var grupo = $$('input[type="checkbox"][name="' + t.name + '"]');
    if (grupo.length < 2) return;
    grupo.forEach(function (c) {
      var excluye = function (x) { return x.value === 'ns_nc' || x.hasAttribute('data-exclusiva'); };
      if (c !== t && (excluye(t) || excluye(c))) c.checked = false;
    });
  }

  /* ---------- Validación ---------------------------------------------- */
  function mostrarError(p, mensaje) {
    p.classList.add('pregunta--error');
    var err = p.querySelector(':scope > .pregunta__error');
    if (!err) {
      err = doc.createElement('p');
      err.className = 'pregunta__error';
      err.id = nuevoId('err');
      p.appendChild(err);
    }
    err.innerHTML = ICONO_ERROR + mensaje;
    $$('input, select, textarea', p).forEach(function (c) {
      c.setAttribute('aria-invalid', 'true');
      c.setAttribute('aria-describedby', err.id);
    });
  }

  function limpiarError(p) {
    p.classList.remove('pregunta--error');
    var err = p.querySelector(':scope > .pregunta__error');
    if (err) err.remove();
    $$('[aria-invalid]', p).forEach(function (c) { c.removeAttribute('aria-invalid'); c.removeAttribute('aria-describedby'); });
    $$('tr.pregunta--error', p).forEach(function (tr) { tr.classList.remove('pregunta--error'); });
  }

  var MSJ_OTRO = 'Especificá a qué te referís con «Otro».';

  function validarPregunta(p) {
    if (p.hidden || p.closest('[hidden]:not(.seccion)')) return true;
    limpiarError(p);
    var req = p.hasAttribute('data-requerida');

    if (p.classList.contains('matriz-pregunta')) {
      var faltan = 0;
      $$('tbody tr:not(.matriz__otro)', p).forEach(function (tr) {
        var ok = valores(tr.querySelector('input[type="radio"]').name).length > 0;
        if (!ok && req) { tr.classList.add('pregunta--error'); faltan++; }
      });
      if (faltan) { mostrarError(p, faltan === 1 ? 'Falta responder 1 fila.' : 'Faltan responder ' + faltan + ' filas.'); return false; }
      var fila = p.querySelector('.matriz__otro');
      if (fila) {
        var txt = fila.querySelector('input[type="text"]');
        var puntaje = valores(fila.querySelector('input[type="radio"]').name).length > 0;
        if (txt.value.trim() && !puntaje) { fila.classList.add('pregunta--error'); mostrarError(p, 'Calificá el aspecto que agregaste en «Otro».'); return false; }
        if (!txt.value.trim() && puntaje) { fila.classList.add('pregunta--error'); mostrarError(p, MSJ_OTRO); return false; }
      }
      return true;
    }

    if (p.dataset.tipo === 'contacto') {
      var n = nombreDe(p);
      var nom = p.querySelector('[name="' + n + '_nombre"]'), cel = p.querySelector('[name="' + n + '_celular"]'), mail = p.querySelector('[name="' + n + '_mail"]');
      var algo = nom.value.trim() || cel.value.trim() || mail.value.trim();
      if (req || algo) {
        if (!nom.value.trim()) { mostrarError(p, 'Completá el nombre y apellido.'); return false; }
        if (!cel.value.trim() && !mail.value.trim()) { mostrarError(p, 'Indicá al menos un medio de contacto: celular/WhatsApp o mail.'); return false; }
      }
      if (cel.value.trim() && !celularValido(cel.value)) { mostrarError(p, 'El celular debe tener 10 dígitos: código de área + número, sin 0 ni 15. Ejemplo: 3584123456.'); return false; }
      if (mail.value.trim() && !mailValido(mail.value)) { mostrarError(p, 'Revisá el formato del mail (ej.: nombre@dominio.com).'); return false; }
      return true;
    }

    var campos = $$('input, select, textarea', p).filter(function (c) { return !c.disabled && c.name; });
    var todos = $$('input[name], select[name], textarea[name]', p);
    if (!todos.length) return true;
    var nombre = todos[0].name;
    var v = valores(nombre);

    if (req && v.length === 0) { mostrarError(p, 'Esta pregunta es obligatoria.'); return false; }
    if (req && p.hasAttribute('data-requerida-todos')) {
      var vacios = campos.filter(function (c) { return c.type !== 'hidden' && c.type !== 'radio' && c.type !== 'checkbox' && !c.value.trim(); });
      if (vacios.length) { mostrarError(p, 'Completá todos los campos de esta pregunta.'); return false; }
    }
    var maxLineas = +p.dataset.maxLineas || 0;
    if (maxLineas) {
      var area = p.querySelector('textarea');
      var lineas = area && !area.disabled ? area.value.split('\n').filter(function (l) { return l.trim(); }).length : 0;
      if (lineas > maxLineas) { mostrarError(p, 'Escribí como máximo ' + maxLineas + ' renglones (uno por capacitación).'); return false; }
    }
    var cuenta = v.filter(function (x) { return x !== 'ns_nc'; }).length;
    var min = +p.dataset.min || 0, max = +p.dataset.max || 0;
    if (cuenta && min && cuenta < min) { mostrarError(p, 'Elegí al menos ' + min + ' opciones.'); return false; }
    if (max && cuenta > max) { mostrarError(p, 'Elegí como máximo ' + max + ' opciones.'); return false; }

    var otroVacio = campos.filter(function (c) { return c.hasAttribute('data-otro-texto') && !c.value.trim(); });
    if (otroVacio.length) { mostrarError(p, MSJ_OTRO); return false; }

    for (var i = 0; i < campos.length; i++) {
      if (!campos[i].checkValidity()) { mostrarError(p, campos[i].dataset.mensaje || campos[i].validationMessage); return false; }
    }
    return true;
  }

  /* ---------- Modal (protocolo de anonimato u otros) ------------------- */
  doc.addEventListener('click', function (e) {
    var abrir = e.target.closest('[data-abrir-modal]');
    if (abrir) {
      var d = doc.getElementById(abrir.dataset.abrirModal);
      if (d && d.showModal) { d.showModal(); }
      return;
    }
    if (e.target.closest('[data-cerrar-modal]')) { e.target.closest('dialog').close(); return; }
    // Clic fuera del recuadro (sobre el fondo) cierra
    if (e.target.tagName === 'DIALOG' && e.target.open) {
      var r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });

  /* ---------- Contadores ---------------------------------------------- */
  function actualizarContador(campo) {
    var c = campo.parentNode.querySelector('.contador');
    if (c && campo.maxLength > 0) c.textContent = campo.value.length + ' / ' + campo.maxLength;
  }

  /* ---------- Año: un solo lugar (<meta name="anio">) ------------------- */
  var metaAnio = doc.querySelector('meta[name="anio"]');
  if (metaAnio) {
    var ANIO = metaAnio.content;
    $$('[data-anio]').forEach(function (el) { el.textContent = ANIO; });
    doc.title = doc.title.replace(/\{anio\}/g, ANIO);
    $$('form.encuesta[data-encuesta]').forEach(function (f) { f.dataset.encuesta = f.dataset.encuesta.replace(/\{anio\}/g, ANIO); });
  }

  /* ==================================================================== */
  ampliar(doc);
  $$('.contador').forEach(function (c) {
    var campo = c.parentNode.querySelector('[maxlength]');
    if (campo) actualizarContador(campo);
  });
  aplicarCondiciones();

  var form = doc.querySelector('form.encuesta');

  // Fuera de un formulario (por ejemplo, la guía de diseño), alcanza con esto
  doc.addEventListener('change', function (e) { exclusividadNSNC(e); aplicarCondiciones(); });
  doc.addEventListener('input', function (e) {
    // Celular: solo números
    if (e.target.hasAttribute && e.target.hasAttribute('data-celular')) {
      var limpio = e.target.value.replace(/\D/g, '');
      if (limpio !== e.target.value) e.target.value = limpio;
    }
    if (e.target.maxLength > 0) actualizarContador(e.target);
    aplicarCondiciones();
    var p = e.target.closest('.pregunta');
    if (p && p.classList.contains('pregunta--error')) validarPregunta(p);
  });

  window.Encuesta = { ampliar: ampliar, validarPregunta: validarPregunta, aplicarCondiciones: aplicarCondiciones };
  if (!form) return;

  /* ==================== Lógica del formulario ======================== */
  var ID = form.dataset.encuesta || 'encuesta';
  var CLAVE_BORRADOR = 'borrador:' + ID;
  var CLAVE_MODO = 'encuesta-modo';
  var secciones = $$('.seccion', form);
  var final = doc.getElementById('final');
  var progreso = doc.querySelector('.progreso');
  var relleno = doc.querySelector('.progreso__relleno');
  var textoPaso = doc.querySelector('[data-paso]');
  var textoPct = doc.querySelector('[data-porcentaje]');
  var barra = doc.querySelector('.progreso__barra');
  var portada = doc.querySelector('[data-portada]');
  var avisoBorrador = doc.getElementById('aviso-borrador');
  var botonModo = doc.querySelector('[data-accion="modo"]');
  var actual = 0;
  var modo = leerLocal(CLAVE_MODO) === 'completo' ? 'completo' : 'pasos';
  var terminado = false;

  function seccionVisible(s) { return !s.hasAttribute('data-mostrar-si') || cumple(s.dataset.mostrarSi); }
  function visibles() { return secciones.filter(seccionVisible); }

  function siguienteIndice(dir) {
    for (var j = actual + dir; j >= 0 && j < secciones.length; j += dir) if (seccionVisible(secciones[j])) return j;
    return -1;
  }

  function preguntasVisibles() {
    return $$('.pregunta', form).filter(function (p) {
      var s = p.closest('.seccion');
      return !p.hidden && seccionVisible(s);
    });
  }

  function respondida(p) {
    var c = p.querySelector('input[name], select[name], textarea[name]');
    if (p.classList.contains('matriz-pregunta')) {
      return $$('tbody tr:not(.matriz__otro)', p).every(function (tr) { return valores(tr.querySelector('input').name).length; });
    }
    return c ? valores(c.name).length > 0 : false;
  }

  function actualizarProgreso() {
    var pct, etiqueta;
    if (modo === 'completo') {
      var ps = preguntasVisibles(), r = ps.filter(respondida).length;
      pct = ps.length ? Math.round((r / ps.length) * 100) : 0;
      etiqueta = r + ' de ' + ps.length + ' preguntas respondidas';
    } else {
      var vs = visibles(), pos = vs.indexOf(secciones[actual]) + 1;
      pct = Math.round(((pos - 1) / vs.length) * 100);
      etiqueta = 'Sección ' + pos + ' de ' + vs.length;
    }
    if (relleno) relleno.style.width = pct + '%';
    if (barra) barra.setAttribute('aria-valuenow', pct);
    if (textoPaso) textoPaso.textContent = etiqueta;
    if (textoPct) textoPct.textContent = pct + '% completado';
  }

  function mostrar(enfocar) {
    if (terminado) return;
    var completo = modo === 'completo';
    form.classList.toggle('encuesta--completa', completo);
    secciones.forEach(function (s, j) { s.hidden = completo ? !seccionVisible(s) : j !== actual; });
    var esUltima = completo || siguienteIndice(1) === -1;
    $$('[data-accion="anterior"]').forEach(function (b) { b.hidden = completo || siguienteIndice(-1) === -1; });
    $$('[data-accion="siguiente"]').forEach(function (b) { b.hidden = esUltima; });
    $$('[data-accion="enviar"]').forEach(function (b) { b.hidden = !esUltima; });
    // Los paneles de apertura solo se ven al abrir la encuesta
    // (en paso a paso: solo en la primera sección; en formulario completo: arriba de todo)
    if (portada) portada.hidden = !completo && secciones[actual] !== visibles()[0];
    if (botonModo) {
      botonModo.querySelector('[data-texto-modo]').textContent = completo ? 'Modo paso a paso' : 'Ver formulario completo';
      botonModo.querySelector('.icono-pasos').style.display = completo ? '' : 'none';
      botonModo.querySelector('.icono-completo').style.display = completo ? 'none' : '';
      botonModo.setAttribute('aria-pressed', String(completo));
    }
    actualizarProgreso();
    if (enfocar) {
      var h = secciones[actual].querySelector('h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      window.scrollTo({ top: (portada && !portada.hidden ? 0 : form.offsetTop - 90), behavior: 'smooth' });
    }
  }

  function irA(i, enfocar) { actual = i; mostrar(enfocar); }

  function validarSeccion(s) {
    var invalidas = $$('.pregunta', s).filter(function (p) { return !validarPregunta(p); });
    return invalidas;
  }

  function enfocarError(p) {
    var foco = p.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
    p.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (foco) foco.focus({ preventScroll: true });
  }

  form.addEventListener('click', function (e) {
    var b = e.target.closest('[data-accion]');
    if (!b) return;
    if (b.dataset.accion === 'siguiente') {
      var inv = validarSeccion(secciones[actual]);
      if (inv.length) { enfocarError(inv[0]); return; }
      irA(siguienteIndice(1), true);
    } else if (b.dataset.accion === 'anterior') {
      irA(siguienteIndice(-1), true);
    }
    guardarBorrador();
  });

  if (botonModo) botonModo.addEventListener('click', function () {
    modo = modo === 'completo' ? 'pasos' : 'completo';
    guardarLocal(CLAVE_MODO, modo);
    if (modo === 'pasos') actual = secciones.indexOf(visibles()[0]);
    mostrar(false);
  });

  /* ---------- Borrador local ------------------------------------------ */
  function serializar() {
    var datos = {};
    new FormData(form).forEach(function (valor, nombre) {
      if (datos[nombre] === undefined) datos[nombre] = valor;
      else datos[nombre] = [].concat(datos[nombre], valor);
    });
    return datos;
  }

  var indicador = doc.querySelector('.guardado');
  function guardarBorrador() {
    if (terminado) return;
    guardarLocal(CLAVE_BORRADOR, JSON.stringify({ datos: serializar(), seccion: actual }));
    if (indicador) indicador.textContent = 'Borrador guardado en este dispositivo · ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  }

  function restaurarBorrador() {
    var b;
    try { b = JSON.parse(leerLocal(CLAVE_BORRADOR)); } catch (e) {}
    if (!b || !b.datos) return;
    // Un script propio puede preparar campos dinámicos antes de cargar los valores
    doc.dispatchEvent(new CustomEvent('encuesta:restaurar', { detail: b.datos }));
    Object.keys(b.datos).forEach(function (nombre) {
      var vals = [].concat(b.datos[nombre]);
      var textos = 0;
      $$('[name="' + nombre + '"]', form).forEach(function (el) {
        if (el.type === 'radio' || el.type === 'checkbox') { el.checked = vals.indexOf(el.value) !== -1; return; }
        var v = vals[textos++];                       // varios campos con el mismo nombre: uno por valor
        if (v !== undefined && (el.tagName === 'SELECT' || v !== 'ns_nc')) el.value = v;
      });
    });
    aplicarCondiciones();
    doc.dispatchEvent(new CustomEvent('encuesta:restaurado', { detail: b.datos }));
    aplicarCondiciones();
    actual = Math.min(b.seccion || 0, secciones.length - 1);
    if (avisoBorrador) avisoBorrador.hidden = false;
  }

  function borrarBorrador() { try { localStorage.removeItem(CLAVE_BORRADOR); } catch (e) {} }

  var botonDescartar = doc.querySelector('[data-accion="descartar"]');
  if (botonDescartar) botonDescartar.addEventListener('click', function () {
    borrarBorrador(); form.reset(); aplicarCondiciones();
    $$('.pregunta--error', form).forEach(limpiarError);
    avisoBorrador.hidden = true; irA(0, true);
  });

  form.addEventListener('input', function () { mostrar(false); guardarBorrador(); });
  form.addEventListener('change', function () { mostrar(false); guardarBorrador(); });

  /* ---------- Registro legible de lo respondido ------------------------
     Recorre las secciones y preguntas que la persona vio (sin las ocultas
     por condicionales) y arma, para cada una, su número, su texto y la
     respuesta en palabras (no los códigos). Lo usan, por ejemplo, las
     constancias en PDF: llega en el evento encuesta:enviada como detail.registro. */
  function textoDe(el) {
    var c = el.cloneNode(true);
    $$('input, select, textarea, svg, .requerido, .pregunta__numero, .boton-quitar', c).forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, ' ').trim();
  }

  function respuestaDe(p) {
    var res = [];
    if (p.dataset.tipo === 'contacto') {
      var n = nombreDe(p), partes = [];
      [['nombre', ''], ['celular', 'Cel. '], ['mail', '']].forEach(function (k) {
        var e = p.querySelector('[name="' + n + '_' + k[0] + '"]');
        if (e && e.value.trim()) partes.push(k[1] + e.value.trim());
      });
      return partes.length ? [partes.join(' · ')] : [];
    }
    if (p.classList.contains('matriz-pregunta')) {
      $$('tbody tr', p).forEach(function (tr) {
        var marcado = tr.querySelector('input[type="radio"]:checked'), th = tr.querySelector('th');
        var fila = th.querySelector('input') ? th.querySelector('input').value.trim() : textoDe(th);
        if (marcado && fila) res.push(fila + ': ' + (marcado.value === 'ns_nc' ? 'NS/NC' : marcado.value));
      });
      return res;
    }
    // Tablas con desplegables por fila (por ejemplo, una fila por capacitación)
    var filas = $$('.tabla-capacitaciones__fila', p);
    if (filas.length) {
      filas.forEach(function (f) {
        var valores = $$('select', f).map(function (s) {
          var etiqueta = s.id ? (f.querySelector('label[for="' + s.id + '"]') || {}).textContent : '';
          return (etiqueta ? etiqueta + ': ' : '') + (s.value ? s.selectedOptions[0].textContent.trim() : '—');
        });
        res.push(textoDe(f.querySelector('.tabla-capacitaciones__nombre')) + ' — ' + valores.join(' · '));
      });
      return res;
    }
    $$('input[type="radio"]:checked, input[type="checkbox"]:checked', p).forEach(function (i) {
      var lab = i.closest('label');
      if (i.disabled || !lab) return;
      var t = textoDe(lab);
      var otro = i.value === 'otro' && lab.querySelector('input[type="text"]');
      if (otro && otro.value.trim()) t += ': ' + otro.value.trim();
      res.push(t);
    });
    $$('select', p).forEach(function (s) {
      if (s.disabled || !s.value) return;
      var t = s.selectedOptions[0].textContent.trim();
      var detalle = s.value === 'otro' && p.querySelector('.otro-detalle input');
      if (detalle && detalle.value.trim()) t += ': ' + detalle.value.trim();
      res.push(t);
    });
    $$('textarea, input:not([type="radio"]):not([type="checkbox"]):not([type="hidden"])', p).forEach(function (c) {
      if (c.disabled || !c.value.trim() || c.closest('.opcion--otro, .otro-detalle, .matriz')) return;
      res.push(c.value.trim());
    });
    return res;
  }

  function registroDeRespuestas() {
    var out = [];
    secciones.forEach(function (s) {
      if (!seccionVisible(s)) return;
      var h = s.querySelector('h2');
      out.push({ seccion: h ? h.textContent.trim() : '' });
      $$('.pregunta', s).forEach(function (p) {
        if (p.hidden || p.closest('[hidden]:not(.seccion)')) return;
        var enc = p.querySelector(':scope > legend, :scope > .pregunta__enunciado');
        if (!enc) return;
        var num = enc.querySelector('.pregunta__numero');
        var r = respuestaDe(p);
        out.push({ numero: num ? num.textContent.trim() : '', pregunta: textoDe(enc.querySelector('.pregunta__texto') || enc), respuestas: r.length ? r : ['Sin respuesta'] });
      });
    });
    return out;
  }

  /* ---------- Envío (con las salvaguardas del protocolo) -------------- */
  // Enmascara documentos (DNI, CUIL) y correos escritos por error en textos libres
  function sanitizar(texto) {
    return texto
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo omitido]')
      .replace(/\b\d{2}[-.\s]?\d{1,2}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d\b/g, '[documento omitido]')
      .replace(/\b\d{1,2}[.\s]?\d{3}[.\s]?\d{3}\b/g, '[documento omitido]');
  }

  function codigo() {
    var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    // Se valida todo lo visible, también lo que quedó atrás al cambiar de modo
    for (var i = 0; i < secciones.length; i++) {
      if (!seccionVisible(secciones[i])) continue;
      var inv = validarSeccion(secciones[i]);
      if (inv.length) {
        if (modo === 'pasos' && i !== actual) { irA(i, false); validarSeccion(secciones[i]); }
        enfocarError(inv[0]);
        return;
      }
    }

    var datos = serializar();
    var registro = registroDeRespuestas();     // se arma antes de ocultar el formulario
    var anonima = form.dataset.anonima !== 'no';
    Object.keys(datos).forEach(function (k) {
      var campo = form.querySelector('[name="' + k + '"]');
      if (anonima && campo && (campo.tagName === 'TEXTAREA' || campo.type === 'text')) {
        datos[k] = Array.isArray(datos[k]) ? datos[k].map(sanitizar) : sanitizar(datos[k]);
      }
      // Celular normalizado para armar enlaces de WhatsApp: 54 9 + 10 dígitos
      if (campo && campo.hasAttribute('data-celular') && datos[k]) datos[k] = '549' + String(datos[k]).replace(/\D/g, '');
    });
    var hora = new Date();
    if (anonima) hora.setMinutes(0, 0, 0);     // sello temporal redondeado a la hora (solo si es anónima)

    var respuesta = {
      encuesta: ID,
      formulario: form.dataset.codigoFormulario || undefined,
      version: form.dataset.version || '1',
      codigo: codigo(),
      fecha: hora.toISOString(),
      respuestas: datos
    };

    var enviar = form.dataset.endpoint
      // Google Apps Script no acepta la consulta previa de CORS: se le envía como texto plano
      ? fetch(form.dataset.endpoint, { method: 'POST',
          headers: { 'Content-Type': /script\.google\.com/.test(form.dataset.endpoint) ? 'text/plain;charset=utf-8' : 'application/json' },
          body: JSON.stringify(respuesta) })
          .then(function (r) { if (!r.ok) throw new Error(r.status); })
      : Promise.resolve(console.info('[encuesta] Sin data-endpoint: respuesta generada', respuesta));

    var botonEnviar = form.querySelector('[data-accion="enviar"]');
    botonEnviar.disabled = true; botonEnviar.textContent = 'Enviando…';

    enviar.then(function () {
      terminado = true;
      borrarBorrador();
      form.hidden = true;
      if (progreso) progreso.hidden = true;
      if (portada) portada.hidden = true;
      if (botonModo) botonModo.hidden = true;
      if (avisoBorrador) avisoBorrador.hidden = true;
      final.hidden = false;
      final.querySelector('[data-codigo]').textContent = respuesta.codigo;
      // detail = lo enviado + registro legible (pregunta → respuesta en palabras); el registro no se envía
      doc.dispatchEvent(new CustomEvent('encuesta:enviada', { detail: Object.assign({ registro: registro }, respuesta) }));
      final.querySelector('h2').focus();
    }).catch(function () {
      botonEnviar.disabled = false; botonEnviar.textContent = 'Enviar respuestas';
      var err = doc.getElementById('aviso-error');
      err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  /* ---------- Inicio -------------------------------------------------- */
  restaurarBorrador();
  if (!seccionVisible(secciones[actual])) actual = secciones.indexOf(visibles()[0]);
  mostrar(false);
})();
