/* ==========================================================================
   relevamiento-capacitacion.js — Lo propio del Relevamiento de necesidades de
   capacitación (Modelo A, personal jerárquico). Se carga ANTES de encuesta.js.

   Para actualizarlo cada año alcanza con cambiar <meta name="anio"> en el HTML.
   Para cambiar el catálogo, editá el bloque CONFIGURACIÓN 2 de acá abajo; las áreas
   salen de js/organigrama.js y la agenda de reuniones es el iframe de la 14.1 (en el HTML).
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var ANIO = (doc.querySelector('meta[name="anio"]') || {}).content || String(new Date().getFullYear() + 1);
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ===================== CONFIGURACIÓN 1: ÁREAS ===========================
     Sale del organigrama oficial: js/organigrama.js, generado con
     herramientas/organigrama-a-js.py a partir del Excel. Si el organigrama
     cambia, se regenera ese archivo (no se edita acá).
     Cada área lleva su nivel jerárquico, que se guarda en la planilla
     (p02_nivel), y cada unidad su Secretaría (p01_secretaria_cabecera),
     para consolidar las respuestas por secretaría. */
  var ORGANIGRAMA = window.ORGANIGRAMA || [];
  var UNIDADES = {};
  ORGANIGRAMA.forEach(function (g) { g.unidades.forEach(function (u) { UNIDADES[u.nombre] = u; }); });

  /* ===================== CONFIGURACIÓN 2: CATÁLOGO ========================
     Anexo del borrador 4: grupos G (generales) y E (específicas). Sin «Otro»:
     toda necesidad específica se informa con E1.1, que abre el detalle. */
  var CATALOGO = [
    { grupo: 'G. Capacitaciones generales (transversales a cualquier área)', ejes: [
      { eje: 'G1. Habilidades humanas, gestión y liderazgo', temas: [
        ['G1.1', 'Atención al ciudadano y trabajo en equipo'],
        ['G1.2', 'Comunicación asertiva y resolución de conflictos'],
        ['G1.3', 'Liderazgo y gestión de equipos'],
        ['G1.4', 'Manejo del tiempo, estrés laboral y bienestar'],
        ['G1.5', 'Gestión del cambio y resiliencia organizacional'],
        ['G1.6', 'Capacitaciones entre jefes y colaboradores del área']] },
      { eje: 'G2. Competencias digitales e inteligencia artificial', temas: [
        ['G2.1', 'Iniciación a la IA (prompts, IA generativa)'],
        ['G2.2', 'Gestión y colaboración digital / automatizaciones'],
        ['G2.3', 'Herramientas informáticas (Excel, Word, sistemas)'],
        ['G2.4', 'Seguridad y gestión responsable de datos e información']] },
      { eje: 'G3. Formación normativa, cumplimiento y redacción', temas: [
        ['G3.1', 'Derecho administrativo, procedimientos y normativa municipal'],
        ['G3.2', 'Transparencia, ética profesional y acceso a la información'],
        ['G3.3', 'Redacción de documentos e informes oficiales']] },
      { eje: 'G4. Gestión de proyectos e innovación', temas: [
        ['G4.1', 'Metodologías ágiles (Scrum, Kanban, Design Thinking)'],
        ['G4.2', 'Diseño e implementación de procesos y simplificación'],
        ['G4.3', 'Innovación pública y modernización']] },
      { eje: 'G5. Idiomas e inclusión comunicativa', temas: [
        ['G5.1', 'Idiomas extranjeros (inglés profesional, portugués, etc.)'],
        ['G5.2', 'Lengua de Señas Argentina (LSA) y comunicación inclusiva']] },
      { eje: 'G6. Seguridad e higiene laboral', temas: [
        ['G6.1', 'Seguridad, higiene laboral, riesgos y primeros auxilios']] }
    ] },
    { grupo: 'E. Capacitaciones específicas (propias de cada sector)', ejes: [
      { eje: 'E1. Especialización sectorial', temas: [
        ['E1.1', 'Capacitaciones específicas del área de trabajo (las que exige el puesto o la actividad; por ejemplo, manipulación de alimentos, manejo defensivo, trabajo en altura)']] }
    ] }
  ];

  var MAX_ESPECIFICAS = 4;

  /* ---------- P1 y P2: desplegables dependientes + nivel ------------------ */
  var selSec = doc.getElementById('p01'), selArea = doc.getElementById('p02'), nivel = doc.getElementById('p02-nivel');
  var cabecera = doc.getElementById('p01-cabecera');
  // P1: una lista agrupada por Secretaría (la Secretaría y sus Subsecretarías)
  selSec.insertAdjacentHTML('beforeend', ORGANIGRAMA.map(function (g) {
    return '<optgroup label="' + esc(g.grupo) + '">' + g.unidades.map(function (u) {
      return '<option value="' + esc(u.nombre) + '">' + esc(u.nombre) + '</option>';
    }).join('') + '</optgroup>';
  }).join(''));

  function cargarAreas(unidad, conservar) {
    var previa = conservar ? selArea.value : '';
    var u = UNIDADES[unidad];
    cabecera.value = u ? u.secretaria : '';
    selArea.innerHTML = '<option value="">' + (u ? 'Elegí el área' : 'Primero elegí la Secretaría / Subsecretaría') + '</option>' +
      (u ? u.areas.map(function (a) { return '<option value="' + esc(a[0]) + '" data-nivel="' + esc(a[1]) + '">' + esc(a[0]) + '</option>'; }).join('') +
        '<option value="otro" data-nivel="Sin asignar">Otra</option>' : '');
    selArea.disabled = !u;
    if (previa) selArea.value = previa;
    actualizarNivel();
  }
  function actualizarNivel() {
    var op = selArea.selectedOptions[0];
    nivel.value = op && op.dataset.nivel ? op.dataset.nivel : '';
  }
  selSec.addEventListener('change', function () { cargarAreas(selSec.value, false); });
  selArea.addEventListener('change', actualizarNivel);
  cargarAreas('', false);

  /* ---------- P4 y P6: catálogo (máx. 4) ---------------------------------- */
  $$('[data-catalogo]').forEach(function (cont) {
    var nombre = cont.dataset.catalogo;
    // Cada eje: su nombre (sin el código G1., G2.…) y sus temas en tarjetas de 3 columnas.
    // El código del tema (G1.1, E1.1…) no se muestra, pero es el valor que se guarda.
    cont.innerHTML = CATALOGO.map(function (g) {
      return '<p class="catalogo__grupo">' + esc(g.grupo) + '</p>' + g.ejes.map(function (e) {
        return '<p class="catalogo__eje">' + esc(e.eje.replace(/^[A-Z]\d+\.\s*/, '')) + '</p>' +
          '<div class="catalogo__temas">' + e.temas.map(function (t) {
            // E1.1 (específicas) lleva una descripción larga: ocupa toda la fila
            return '<label class="opcion' + (t[0].charAt(0) === 'E' ? ' opcion--ancha' : '') + '"><input type="checkbox" name="' + nombre + '" value="' + t[0] + '"> ' + esc(t[1]) + '</label>';
          }).join('') + '</div>';
      }).join('');
    }).join('');
  });

  /* ---------- 6.1: lista con "Agregar otra" (hasta 4) --------------------- */
  var lista = doc.getElementById('lista-6-1'), botonAgregar = doc.getElementById('agregar-6-1');
  var ICONO_QUITAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function filaTexto(valor) {
    var i = lista.children.length + 1;
    lista.insertAdjacentHTML('beforeend',
      '<div class="lista-textos__fila"><span class="lista-textos__num" aria-hidden="true">' + i + '</span>' +
      '<input class="campo" type="text" name="p06_1_especificas" maxlength="120" aria-label="Capacitación específica ' + i + '" placeholder="Indicá el nombre de la capacitación específica" value="' + esc(valor || '') + '">' +
      (i > 1 ? '<button type="button" class="boton-quitar" aria-label="Quitar la capacitación ' + i + '">' + ICONO_QUITAR + '</button>' : '') + '</div>');
    actualizarLista();
  }
  function actualizarLista() {
    $$('.lista-textos__fila', lista).forEach(function (f, i) {
      f.querySelector('.lista-textos__num').textContent = i + 1;
      f.querySelector('input').setAttribute('aria-label', 'Capacitación específica ' + (i + 1));
    });
    botonAgregar.hidden = lista.children.length >= MAX_ESPECIFICAS;
    armarTabla();
  }
  botonAgregar.addEventListener('click', function () {
    filaTexto('');
    lista.lastElementChild.querySelector('input').focus();
  });
  lista.addEventListener('click', function (e) {
    var b = e.target.closest('.boton-quitar');
    if (!b) return;
    b.closest('.lista-textos__fila').remove();
    actualizarLista();
    lista.dispatchEvent(new Event('input', { bubbles: true }));
  });
  lista.addEventListener('input', armarTabla);

  /* ---------- 6.2: una fila por cada capacitación escrita en 6.1 ---------- */
  var tabla = doc.getElementById('tabla-6-2');
  var PERSONAS = [['10_15', '10 a 15'], ['16_30', '16 a 30'], ['mas_30', 'Más de 30']];
  function urgencias() {
    return [['alta', 'Alta (primer semestre ' + ANIO + ')'], ['media', 'Media (segundo semestre)'], ['baja', 'Baja (no urgente)']];
  }
  function opciones(lista, elegido) {
    return '<option value="">Elegí</option>' + lista.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === elegido ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }
  function armarTabla(previos) {
    var guardados = previos && previos.personas ? previos : {
      personas: $$('select[data-personas]', tabla).map(function (s) { return s.value; }),
      urgencia: $$('select[data-urgencia]', tabla).map(function (s) { return s.value; })
    };
    var nombres = $$('input', lista).map(function (i) { return i.value.trim(); });
    var filas = [];
    nombres.forEach(function (n, i) {
      if (!n) return;
      var k = filas.length + 1;
      filas.push('<div class="tabla-capacitaciones__fila">' +
        '<div class="tabla-capacitaciones__nombre">' + esc(n) + '<input type="hidden" name="p06_2_capacitacion_' + k + '" value="' + esc(n) + '"></div>' +
        '<div><label for="p06-2-personas-' + k + '">Personas</label><select class="campo" id="p06-2-personas-' + k + '" name="p06_2_personas_' + k + '" data-personas>' + opciones(PERSONAS, guardados.personas[i]) + '</select></div>' +
        '<div><label for="p06-2-urgencia-' + k + '">Urgencia</label><select class="campo" id="p06-2-urgencia-' + k + '" name="p06_2_urgencia_' + k + '" data-urgencia>' + opciones(urgencias(), guardados.urgencia[i]) + '</select></div>' +
      '</div>');
    });
    tabla.innerHTML = filas.length ? filas.join('') :
      '<p class="tabla-capacitaciones__vacia">Escribí al menos una capacitación en la pregunta anterior y acá aparece su fila.</p>';
    if (window.Encuesta) window.Encuesta.aplicarCondiciones();
  }
  filaTexto('');

  /* ---------- 14.1: agenda de Google Calendar (citas) --------------------
     El iframe se carga recién cuando la 14.1 se muestra (al responder «Sí» en la 14). */
  $$('.agenda__marco[data-src]').forEach(function (marco) {
    var pregunta = marco.closest('.pregunta');
    function cargar() {
      if (!pregunta.hidden && !marco.getAttribute('src')) marco.setAttribute('src', marco.dataset.src);
    }
    new MutationObserver(cargar).observe(pregunta, { attributes: true, attributeFilter: ['hidden'] });
    cargar();
  });

  /* ---------- Borrador: rearmar lo dinámico antes y después de cargarlo --- */
  doc.addEventListener('encuesta:restaurar', function (e) {
    var datos = e.detail;
    if (datos.p01_secretaria) { selSec.value = datos.p01_secretaria; cargarAreas(datos.p01_secretaria, false); }
    var esp = [].concat(datos.p06_1_especificas || []);
    while (lista.children.length < Math.min(Math.max(esp.length, 1), MAX_ESPECIFICAS)) filaTexto('');
  });
  doc.addEventListener('encuesta:restaurado', function (e) {
    var datos = e.detail, p = [], u = [];
    actualizarNivel();
    for (var k = 1; k <= MAX_ESPECIFICAS; k++) { p.push(datos['p06_2_personas_' + k] || ''); u.push(datos['p06_2_urgencia_' + k] || ''); }
    armarTabla({ personas: p, urgencia: u });
  });

  /* ---------- Constancia (pantalla final) + PDF generado en el navegador -- */
  function fechaLarga(dt) {
    return dt.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' +
           dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' hs';
  }
  var ultima = null, registro = [];
  doc.addEventListener('encuesta:enviada', function (e) {
    var r = e.detail.respuestas, area = r.p02_area === 'otro' ? (r.p02_area_otro || 'Otra') : r.p02_area;
    registro = e.detail.registro || [];
    ultima = {
      'Secretaría / Subsecretaría': r.p01_secretaria || '',
      Área: area || '',
      Nivel: r.p02_nivel || '',
      'Fecha y hora': fechaLarga(new Date(e.detail.fecha)),
      'Código de respuesta': e.detail.codigo,
      'Reunión': r.p14_reunion !== 'si' ? 'No solicitada'
        : (r.p14_1_reservado === 'si' ? 'Solicitada · turno reservado en la agenda (Google Calendar)' : 'Solicitada · turno pendiente de reservar en la agenda')
    };
    var dl = doc.getElementById('constancia');
    dl.innerHTML = Object.keys(ultima).map(function (k) {
      return '<div><dt>' + k + '</dt><dd' + (k === 'Código de respuesta' ? ' data-codigo' : '') + '>' + esc(ultima[k]) + '</dd></div>';
    }).join('');
  });

  doc.getElementById('descargar-constancia').addEventListener('click', function () {
    if (!ultima) return;
    var pdf = pdfConstancia('Relevamiento de necesidades de capacitación ' + ANIO, 'Constancia de respuesta', ultima, registro);
    var a = doc.createElement('a');
    a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    a.download = 'constancia-relevamiento-capacitacion-' + ANIO + '-' + ultima['Código de respuesta'] + '.pdf';
    doc.body.appendChild(a); a.click(); a.remove();
  });

  /* ---------- PDF de la constancia (A4, Helvetica, WinAnsi), sin bibliotecas ----
     Página 1: datos de la constancia. Después: «Tus respuestas», todas las
     preguntas que la persona vio, con lo que respondió. Pasa de página solo y
     numera las páginas. */
  function pdfConstancia(titulo, subtitulo, campos, registro) {
    var W = 595, H = 842, M = 50, PIE = 56;
    var GRIS = '0.34 0.34 0.31', TEXTO = '0.08 0.08 0.06', MARCA = '0 0.494 0.702', LINEA = '0.886 0.882 0.863';
    var CP1252 = { '–': 150, '—': 151, '…': 133, '“': 147, '”': 148, '‘': 145, '’': 146, '€': 128, '•': 149 };
    function txt(s) {
      var out = '';
      for (var i = 0; i < s.length; i++) {
        var ch = s[i], c = s.charCodeAt(i);
        if (ch === '\\' || ch === '(' || ch === ')') out += '\\' + ch;
        else if (c >= 32 && c < 127) out += ch;
        else { var k = CP1252[ch] || (c < 256 ? c : 63); out += '\\' + ('00' + k.toString(8)).slice(-3); }
      }
      return out;
    }
    // Anchos reales de Helvetica y Helvetica-Bold (milésimas del cuerpo), caracteres 32 a 126
    var ANCHO_R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
    var ANCHO_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
    var ANCHO_OTROS = { '•': 350, '·': 278, '—': 1000, '–': 556, '«': 556, '»': 556, '¿': 611, '¡': 333, '°': 400, '“': 333, '”': 333, '’': 222 };
    function anchoDe(t, cuerpo, negrita) {
      var tabla = negrita ? ANCHO_B : ANCHO_R, total = 0;
      for (var i = 0; i < t.length; i++) {
        var ch = t[i], base = ch.normalize ? ch.normalize('NFD')[0] : ch, c = base.charCodeAt(0);
        total += ANCHO_OTROS[ch] || (c >= 32 && c <= 126 ? tabla[c - 32] : 556);
      }
      return total * cuerpo / 1000;
    }
    // Corta en renglones que entran en el ancho disponible (en puntos)
    function partir(s, ancho, cuerpo, negrita) {
      var lineas = [];
      String(s).split('\n').forEach(function (seg) {
        var l = '';
        seg.split(' ').forEach(function (p) {
          // palabra más larga que el renglón: se corta
          while (anchoDe(p, cuerpo, negrita) > ancho) {
            var k = p.length;
            while (k > 1 && anchoDe(p.slice(0, k), cuerpo, negrita) > ancho) k--;
            if (l) { lineas.push(l); l = ''; }
            lineas.push(p.slice(0, k)); p = p.slice(k);
          }
          var prueba = l ? l + ' ' + p : p;
          if (anchoDe(prueba, cuerpo, negrita) > ancho) { lineas.push(l); l = p; } else l = prueba;
        });
        lineas.push(l);
      });
      return lineas;
    }

    var paginas = [], ops, y;
    function nuevaPagina() { ops = []; paginas.push(ops); y = H - 60; }
    function lugar(alto) { if (y - alto < PIE) nuevaPagina(); }
    function escribir(t, x, cuerpo, negrita, color) {
      ops.push('BT ' + (color || TEXTO) + ' rg /' + (negrita ? 'F2' : 'F1') + ' ' + cuerpo + ' Tf ' + x + ' ' + y + ' Td (' + txt(t) + ') Tj ET');
    }
    function parrafo(t, x, cuerpo, negrita, color, interlineado) {
      partir(t, W - M - x, cuerpo, negrita).forEach(function (l) {
        lugar(cuerpo + 4);
        escribir(l, x, cuerpo, negrita, color);
        y -= interlineado || (cuerpo + 4);
      });
    }
    function raya() { ops.push(LINEA + ' RG 0.6 w ' + M + ' ' + (y + 5) + ' m ' + (W - M) + ' ' + (y + 5) + ' l S'); }

    // --- Página 1: franja institucional y datos de la constancia
    nuevaPagina();
    ops.push('0 0.616 0.878 rg 0 772 595 70 re f');
    ops.push('BT 1 1 1 rg /F2 10 Tf 50 815 Td (' + txt('Secretaría de Gobierno') + ') Tj ET');
    ops.push('BT 1 1 1 rg /F1 9 Tf 50 801 Td (' + txt('Dirección General de Recursos Humanos') + ') Tj ET');
    ops.push('BT 1 1 1 rg /F2 15 Tf 50 783 Td (' + txt(titulo) + ') Tj ET');
    y = 735;
    escribir(subtitulo, M, 13, true);
    y -= 35;
    Object.keys(campos).forEach(function (k) {
      escribir(k, M, 10, false, GRIS);
      partir(campos[k], W - M - 200, 11, true).forEach(function (l) { escribir(l, 200, 11, true); y -= 15; });
      raya();
      y -= 13;
    });
    y -= 2;
    parrafo('Constancia generada en el navegador al enviar el relevamiento. Conservala para cualquier consulta.', M, 9, false, GRIS);

    // --- Tus respuestas
    if (registro && registro.length) {
      y -= 14;
      lugar(60);
      escribir('Tus respuestas', M, 13, true);
      y -= 8;
      registro.forEach(function (item) {
        if (item.seccion !== undefined) {
          lugar(50);                                      // que el título de bloque no quede solo al pie
          y -= 12;
          parrafo(item.seccion.toUpperCase(), M, 9, true, MARCA);
          raya();
          y -= 12;
          return;
        }
        lugar(40);
        parrafo((item.numero ? item.numero + '. ' : '') + item.pregunta, M, 10, true, TEXTO, 13);
        item.respuestas.forEach(function (r) {
          var lineas = partir(r, W - M - (M + 14), 10, false);
          lineas.forEach(function (l, i) {
            lugar(14);
            if (i === 0) escribir('•', M + 4, 10, false, GRIS);
            escribir(l, M + 14, 10, false, r === 'Sin respuesta' ? GRIS : TEXTO);
            y -= 13;
          });
        });
        y -= 7;
      });
    }

    // --- Pie de cada página
    var codigo = campos['Código de respuesta'] || '';
    paginas.forEach(function (p, i) {
      p.push(LINEA + ' RG 0.6 w ' + M + ' 40 m ' + (W - M) + ' 40 l S');
      p.push('BT ' + GRIS + ' rg /F1 8 Tf ' + M + ' 28 Td (' + txt(titulo + ' · Código ' + codigo) + ') Tj ET');
      p.push('BT ' + GRIS + ' rg /F1 8 Tf ' + (W - M - 62) + ' 28 Td (' + txt('Página ' + (i + 1) + ' de ' + paginas.length) + ') Tj ET');
    });

    // --- Armado del archivo: 1 catálogo, 2 páginas, 3-4 fuentes, luego página + contenido
    var objs = [null, null,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    var kids = [];
    paginas.forEach(function (p) {
      var contenido = p.join('\n');
      var nPag = objs.length + 1, nCont = objs.length + 2;
      kids.push(nPag + ' 0 R');
      objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + nCont + ' 0 R >>');
      objs.push('<< /Length ' + contenido.length + ' >>\nstream\n' + contenido + '\nendstream');
    });
    objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    var pdf = '%PDF-1.4\n', offs = [];
    objs.forEach(function (o, i) { offs.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = pdf.length;
    pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' +
      offs.map(function (o) { return ('0000000000' + o).slice(-10) + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return pdf;
  }
})();
