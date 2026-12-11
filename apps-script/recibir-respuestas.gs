/**
 * recibir-respuestas.gs — Recibe las respuestas de un formulario de la plantilla
 * y agrega una fila por respuesta en una planilla de Google Sheets.
 *
 * Cómo usarlo:
 * 1. Abrí la planilla de Google Sheets donde van las respuestas (planilla cruda,
 *    separada del tablero) → Extensiones → Apps Script.
 * 2. Pegá este archivo y guardá.
 * 3. Implementar → Nueva implementación → Tipo: Aplicación web.
 *    Ejecutar como: tu cuenta · Quién tiene acceso: Cualquier usuario.
 * 4. Copiá la URL que termina en /exec y pegala en el formulario HTML:
 *    <form class="encuesta" … data-endpoint="https://script.google.com/macros/s/…/exec">
 *
 * Cada pregunta queda en su columna (p01_secretaria, p02_area, p02_nivel…).
 * Las columnas nuevas se agregan solas al final. Las respuestas múltiples
 * se guardan separadas por " | ".
 */
const HOJA = 'Respuestas';

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);                         // evita que dos envíos simultáneos se pisen
  try {
    const datos = JSON.parse(e.postData.contents);
    const libro = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = libro.getSheetByName(HOJA) || libro.insertSheet(HOJA);

    const fila = Object.assign({
      recibido: new Date(),                     // fecha y hora automáticas del servidor
      encuesta: datos.encuesta,
      version: datos.version,
      codigo: datos.codigo,
      fecha_envio: datos.fecha
    }, aplanar(datos.respuestas || {}));

    const encabezado = hoja.getLastColumn()
      ? hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0]
      : [];
    Object.keys(fila).forEach(function (k) { if (encabezado.indexOf(k) === -1) encabezado.push(k); });
    hoja.getRange(1, 1, 1, encabezado.length).setValues([encabezado]).setFontWeight('bold');
    hoja.appendRow(encabezado.map(function (k) { return fila[k] === undefined ? '' : fila[k]; }));

    return respuesta({ ok: true, codigo: datos.codigo });
  } catch (err) {
    return respuesta({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function aplanar(r) {
  const o = {};
  Object.keys(r).forEach(function (k) {
    const v = r[k];
    // Celulares y códigos como texto, para que Sheets no los convierta en número
    o[k] = Array.isArray(v) ? v.join(' | ') : (/^\d{8,}$/.test(String(v)) ? "'" + v : v);
  });
  return o;
}

function respuesta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
