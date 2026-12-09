/**
 * Dashboard del programa de discursos — Cong. El Río Panajachel
 *
 * Este script NO cambia la hoja «Programa general». Solo la LEE tal como está
 * (Cronograma 2, Discursos 2 026, Programa 27, Reservas, Reservaciones,
 * Lista de anfitriones, Sup. de grupos, Ministeriales, Lista de conf. y
 * Discursantes y sus bosquejos).
 *
 * Lo que se marca desde el dashboard (confirmado, recordatorio enviado,
 * anfitrión asignado) se guarda aparte, dentro de este script.
 */
const SHEET_ID = '1zsm61p91yNVIPjX2db8ec3K96DElrwnG9k6g865j6y0';
const HOME = 'El Río Panajachel';
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

/** ID del ícono en Google Drive (archivo «icono-dashboard-discursos.png», compartido como «Cualquier persona con el enlace»). */
const ICONO_ID = '1s9jIfVkqcliDM1ZB98bp98mvWsmmbkLO';

function doGet() {
  /* Los datos van dentro de la página (comprimidos) si ya están en caché:
     así la pantalla aparece completa sin esperar una segunda llamada al servidor. */
  const t = HtmlService.createTemplateFromFile('Index');
  t.PRE = '';
  try { const hoja = cacheLeer_(); if (hoja) t.PRE = comprimir_(JSON.stringify(armar_(hoja))); } catch (e) {}
  const out = t.evaluate()
    .setTitle('Programa de discursos')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  if (ICONO_ID) {
    try { out.setFaviconUrl('https://drive.google.com/uc?export=view&id=' + ICONO_ID + '&.png'); } catch (e) {}
  }
  return out;
}

/* ------------------------------------------------------------ velocidad: caché y compresión */
/*
 * Leer las 10 pestañas de la hoja tarda varios segundos. Por eso se lee UNA vez,
 * se guarda comprimida en la caché de Apps Script (hasta 6 horas) y se reutiliza.
 * Cuando el encargado cambia algo en la hoja, la caché se borra sola
 * (ejecute una vez «activarCacheRapida» para que eso funcione).
 * El botón «Actualizar» del dashboard siempre vuelve a leer la hoja.
 */
const CACHE_KEY = 'hoja_v2';
const CACHE_SEG = 21600;          // 6 horas (máximo que permite Google)
const CACHE_TROZO = 90000;        // Google acepta hasta 100 KB por valor

function comprimir_(texto) {
  return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(texto, 'application/json')).getBytes());
}
function descomprimir_(b64) {
  return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(b64), 'application/x-gzip')).getDataAsString('UTF-8');
}
function cacheLeer_() {
  const c = CacheService.getScriptCache();
  const n = parseInt(c.get(CACHE_KEY + '_n') || '0', 10);
  if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push(CACHE_KEY + '_' + i);
  const got = c.getAll(keys);
  let b64 = '';
  for (let i = 0; i < n; i++) { const v = got[keys[i]]; if (v == null) return null; b64 += v; }
  try { return JSON.parse(descomprimir_(b64)); } catch (e) { return null; }
}
function cacheGuardar_(hoja) {
  const b64 = comprimir_(JSON.stringify(hoja)), put = {};
  let n = 0; for (let i = 0; i < b64.length; i += CACHE_TROZO) put[CACHE_KEY + '_' + (n++)] = b64.slice(i, i + CACHE_TROZO);
  put[CACHE_KEY + '_n'] = String(n);
  try { CacheService.getScriptCache().putAll(put, CACHE_SEG); } catch (e) {}
}
/** Datos de la hoja: de la caché si están; si no (o si se pide), se lee la hoja una vez. */
function hoja_(forzar) {
  let hoja = forzar ? null : cacheLeer_();
  if (!hoja) { hoja = leerHoja_(); cacheGuardar_(hoja); }
  return hoja;
}
/** Agrega lo que se guarda aparte del dashboard (seguimiento, asignaciones, ausencias, roles) en UNA sola lectura. */
function armar_(hoja) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const js = function (k, def) { try { const v = JSON.parse(all[k] || 'null'); return v == null ? def : v; } catch (e) { return def; } };
  const seg = js('seguimiento', {});
  hoja['Programa'].forEach(function (p) {
    const s = seg[p['Fecha'] + '|' + norm_(p['Orador'])] || {};
    p['Confirmado por orador'] = s.conf ? 'Sí' : ''; p['Fecha confirmación'] = s.fconf || '';
    p['Anfitrión'] = s.anf || ''; p['Recordatorio enviado'] = s.rec || '';
  });
  hoja['Asignaciones'] = asignaciones_(all);
  hoja['Ausencias'] = js('ausencias', []);
  hoja['Roles'] = js('roles', null);
  return hoja;
}
/** Para el dashboard: todos los datos, comprimidos (gzip + base64). */
function getDataZ(forzar) { return comprimir_(JSON.stringify(armar_(hoja_(forzar)))); }
/** Igual, sin comprimir (teléfonos viejos y correos). */
function getData(forzar) { return JSON.stringify(armar_(hoja_(forzar))); }

/** Borra la caché: la próxima visita vuelve a leer la hoja. */
function limpiarCache() { CacheService.getScriptCache().remove(CACHE_KEY + '_n'); }
/** Se ejecuta solo cuando cambia la hoja (lo instala «activarCacheRapida»). */
function alCambiarHoja(e) { limpiarCache(); }
/** Se ejecuta cada hora: deja la caché lista para que nadie espere. */
function precalentarCache() { if (!cacheLeer_()) cacheGuardar_(leerHoja_()); }
/** EJECUTE UNA VEZ desde el editor: activa el borrado automático de la caché y el precalentado. */
function activarCacheRapida() {
  desactivarCacheRapida();
  ScriptApp.newTrigger('alCambiarHoja').forSpreadsheet(SHEET_ID).onChange().create();
  ScriptApp.newTrigger('precalentarCache').timeBased().everyHours(1).create();
  precalentarCache();
}
function desactivarCacheRapida() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['alCambiarHoja', 'precalentarCache'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
}

/* ------------------------------------------------------------ utilidades */
function norm_(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
function clean_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v); }
function iso_(d, tz) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); }
function person_(s) {
  s = clean_(s); if (!s) return '';
  return s.split(' ').map(function (w) { return /^(de|del|la)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
}
const CONG_ = [
  [/^el r[ií]o/i, HOME], [/^vista\s*hermosa/i, 'Vista Hermosa, Sol.'], [/^buena\s*vista/i, 'Buena Vista, Cakchiquel, Sol.'],
  [/^el lago/i, 'El Lago, Santiago At.'], [/^panam/i, 'Panamá, Such.'], [/^(cong\.? inglesa|atitl[aá]n ingl)/i, 'Atitlán (inglés)'],
  [/^choy/i, 'Choy Atitlán, Panajachel'], [/^molina/i, 'Molina, Quetgo.']
];
function cong_(s) { s = clean_(s); if (!s) return ''; for (let i = 0; i < CONG_.length; i++) if (CONG_[i][0].test(s)) return CONG_[i][1]; return s; }
function hora_(v, tz) {
  if (v === '' || v == null) return '';
  if (isDate_(v)) return Utilities.formatDate(v, tz, 'H:mm');
  if (typeof v === 'number') return Math.floor(v) + ':' + String(Math.round((v % 1) * 60)).padStart(2, '0');
  v = clean_(v); return /[¿?]/.test(v) ? 'Por confirmar' : v;
}
function headerRow_(vals, mustHave) {
  for (let r = 0; r < Math.min(vals.length, 8); r++) {
    const row = vals[r].map(norm_);
    if (mustHave.every(function (k) { return row.some(function (c) { return c.indexOf(k) === 0; }); })) return r;
  }
  return -1;
}
function col_(hdr, key) { const h = hdr.map(norm_); for (let i = 0; i < h.length; i++) if (h[i].indexOf(key) === 0) return i; return -1; }
function sheets_(ss, re) { return ss.getSheets().filter(function (s) { return re.test(s.getName()); }); }
function strikeSet_(sh, nRows, nCols) {
  const lines = sh.getRange(1, 1, nRows, nCols).getFontLines(), out = {};
  for (let r = 0; r < lines.length; r++) for (let c = 0; c < lines[r].length; c++) if (lines[r][c] === 'line-through') out[r + ',' + c] = true;
  return out;
}
const EVENT_ = /(asamblea|superintendente|discurso especial|cena del se[ñn]or|conmemoraci)/i;

/* ------------------------------------------------------------ lectura */
function leerHoja_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const tz = ss.getSpreadsheetTimeZone();
  const out = { _generado: iso_(new Date(), tz) };

  /* --- Oradores (Lista de conf. + Ministeriales): nombre, privilegio, teléfono, tachado = no disponible */
  const spk = {}, order = [], listaBosq = [];
  let info = {};
  ['Lista de conf.', 'Ministeriales'].forEach(function (name) {
    const sh = ss.getSheetByName(name); if (!sh) return;
    const v = sh.getDataRange().getValues(); if (!v.length) return;
    const st = strikeSet_(sh, v.length, Math.min(v[0].length, 4));
    let cur = null;
    v.forEach(function (row, r) {
      const a = row[0], txt = clean_([row[1], row[2]].filter(function (x) { return x !== ''; }).join(' '));
      if (name === 'Lista de conf.' && r < 5 && clean_(a)) {
        const t = clean_(a);
        if (/^congregaci/i.test(t)) info.cong = t;
        else if (/reuniones/i.test(t)) { const p = t.split(/\.\s*reuniones:?/i); info.dir = clean_(p[0]); info.reun = clean_(p[1] || ''); }
      }
      if (typeof a === 'number' && cur) { listaBosq.push([cur, a, clean_(row[1])]); return; }
      if (!txt || (a !== '' && !/^n[uú]m/i.test(String(a)))) return;
      const m = txt.match(/^#?\s*([^()]+?)\s*\(([^)]*)\)\s*(?:contacto:?|tel\.?:?)?\s*([\d ]{6,})/i);
      if (m) {
        const n = person_(m[1]);
        let p = clean_(m[2]).toLowerCase() || 's.m.'; if (/^s\.?m\.?$/.test(p)) p = 's.m.';
        const off = !!(st[r + ',1'] || st[r + ',2']);
        if (!spk[n]) { spk[n] = { 'Orador': n, 'Privilegio': p, 'Teléfono': m[3].replace(/\D/g, ''), 'Disponible': off ? 'No' : 'Sí', 'Notas': '' }; order.push(n); }
        else if (off) spk[n]['Disponible'] = 'No';
        cur = n;
      } else if (/^nota/i.test(txt) && cur) spk[cur]['Notas'] = txt;
    });
  });

  /* --- Bosquejos: hoja de casillas «Discursantes y sus bosquejos» (si existe) */
  const temas = {};
  let bosq = [];
  const dsh = sheets_(ss, /^discursantes/i)[0];
  if (dsh) {
    const v = dsh.getDataRange().getValues();
    const hr = v.findIndex(function (row) { return norm_(row[1]) === 'tema'; });
    if (hr >= 0) {
      const key_ = function (n) { return norm_(n).replace(/\s+/g, ''); };
      const byKey = {}; order.forEach(function (n) { byKey[key_(n)] = n; });
      const names = v[hr].map(function (x) { const p = person_(x); return p ? (byKey[key_(p)] || p) : ''; });
      for (let r = hr + 1; r < v.length; r++) {
        const n = parseInt(v[r][0], 10); if (isNaN(n)) continue;
        const t = clean_(v[r][1]).replace(/^\d+\.?\s*/, '');
        if (t) temas[n] = t;
        for (let c = 2; c < v[r].length; c++) if (v[r][c] === true && names[c]) {
          bosq.push({ 'Orador': names[c], 'Núm.': n, 'Tema': temas[n] || '' });
          if (!spk[names[c]]) { spk[names[c]] = { 'Orador': names[c], 'Privilegio': '', 'Teléfono': '', 'Disponible': 'Sí', 'Notas': '' }; order.push(names[c]); }
        }
      }
      names.forEach(function (n, c) { if (c > 1 && n && !spk[n]) { spk[n] = { 'Orador': n, 'Privilegio': '', 'Teléfono': '', 'Disponible': 'Sí', 'Notas': '' }; order.push(n); } });
    }
  }
  if (!bosq.length) bosq = listaBosq.map(function (b) { return { 'Orador': b[0], 'Núm.': b[1], 'Tema': b[2] }; });
  out['Oradores'] = order.map(function (n) { return spk[n]; });
  out['Bosquejos'] = bosq;

  /* --- Cronograma: lista de temas e historial (fila 1 = año 24/25/26, fila 2 = meses, celdas = día) */
  const hist = [];
  const csh = sheets_(ss, /^cronograma/i)[0];
  if (csh) {
    const v = csh.getDataRange().getValues();
    let year = null; const yearOf = [], monOf = [];
    for (let c = 1; c < v[0].length; c++) {
      if (typeof v[0][c] === 'number' && v[0][c] > 0) year = v[0][c] < 100 ? 2000 + v[0][c] : v[0][c];
      yearOf[c] = year;
      const mname = norm_(v[1][c]).slice(0, 3);
      monOf[c] = MESES.findIndex(function (m) { return m.slice(0, 3) === mname; });
    }
    for (let r = 2; r < v.length; r++) {
      const m = clean_(v[r][0]).match(/^(\d+)\.?\s*(.*)$/); if (!m) continue;
      const n = parseInt(m[1], 10); if (!temas[n] && m[2]) temas[n] = m[2];
      for (let c = 1; c < v[r].length; c++) {
        const d = v[r][c];
        if (typeof d === 'number' && d >= 1 && d <= 31 && yearOf[c] && monOf[c] >= 0) {
          const last = new Date(yearOf[c], monOf[c] + 1, 0).getDate();
          hist.push({ 'Núm.': n, 'Fecha': iso_(new Date(yearOf[c], monOf[c], Math.min(d, last)), tz) });
        }
      }
    }
  }
  out['Temas'] = Object.keys(temas).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { 'Núm.': n, 'Tema': temas[n] }; });
  out['Historial'] = hist;

  /* --- Programa: todas las hojas «Discursos …» y «Programa …» */
  const seg = {};  /* el seguimiento se agrega después, en armar_ */
  const ourNames = {}; order.forEach(function (n) { ourNames[norm_(n)] = true; });
  let prog = [];
  sheets_(ss, /^(discursos|programa)/i).forEach(function (sh) {
    const v = sh.getDataRange().getValues();
    const digits = sh.getName().replace(/\D/g, '');
    const sheetYear = digits ? (digits.length <= 2 ? 2000 + parseInt(digits, 10) : parseInt(digits, 10)) : null;
    let hr = headerRow_(v, ['fecha', 'orador']), layout = 'D';
    if (hr < 0) { hr = headerRow_(v, ['nombre', 'fecha']); layout = 'P'; }
    if (hr < 0) return;
    const h = v[hr];
    const C = layout === 'D'
      ? { f: col_(h, 'fecha'), h: col_(h, 'hora'), n: col_(h, 'num'), t: col_(h, 'titulo'), o: col_(h, 'orador'), l: col_(h, 'apersonarse'), g: col_(h, 'originario'), x: col_(h, 'cronograma') }
      : { f: col_(h, 'fecha'), h: col_(h, 'hora'), n: col_(h, 'num'), t: col_(h, 'tema'), o: col_(h, 'nombre'), l: col_(h, 'congregacion'), g: col_(h, 'originario'), x: col_(h, 'originario') + 1 };
    for (let r = hr + 1; r < v.length; r++) {
      const row = v[r]; let f = row[C.f];
      if (!isDate_(f)) continue;
      const tema = clean_(row[C.t]); let orador = person_(row[C.o]);
      let lugar = cong_(row[C.l]), orig = cong_(row[C.g]);
      const extra = C.x >= 0 ? row[C.x] : '';
      let notas = extra === 'Zoom' ? 'Por Zoom' : (typeof extra === 'string' ? clean_(extra) : '');
      if (layout === 'P' && sheetYear && f.getFullYear() < sheetYear && EVENT_.test(tema)) {
        f = new Date(sheetYear, f.getMonth(), f.getDate()); notas = 'Fecha ajustada al año ' + sheetYear;
      }
      const n = parseInt(row[C.n], 10);
      let tipo;
      if (EVENT_.test(tema) || EVENT_.test(orador)) { tipo = 'Evento'; if (EVENT_.test(orador)) orador = ''; lugar = ''; orig = ''; }
      else if (layout === 'D') {
        if (!lugar || lugar === HOME) { tipo = 'Local'; lugar = HOME; if (!orig && ourNames[norm_(orador)]) orig = HOME; }
        else { tipo = 'Saliente'; orig = HOME; }
      } else {
        if (!lugar || lugar === HOME) { tipo = 'Local'; lugar = HOME; if (!orig && ourNames[norm_(orador)]) orig = HOME; }
        else { tipo = 'Saliente'; orig = HOME; }
      }
      prog.push({ f: f, 'Fecha': iso_(f, tz), 'Hora': hora_(row[C.h], tz), 'Tipo': tipo, 'Núm.': isNaN(n) ? '' : n, 'Tema': tema, 'Orador': orador,
        'Congregación (lugar)': lugar, 'Cong. del orador': orig, 'Notas': notas });
    }
  });
  // Quitar fechas vacías repetidas cuando otra hoja ya tiene esa fecha con datos
  prog = prog.filter(function (p) {
    if (p['Orador'] || p['Tema']) return true;
    return !prog.some(function (q) { return q !== p && q['Fecha'] === p['Fecha'] && (q['Orador'] || q['Tema']); });
  });
  const seen = {};
  prog = prog.filter(function (p) { const k = p['Fecha'] + '|' + p['Tipo'] + '|' + norm_(p['Orador']) + '|' + norm_(p['Tema']); if (seen[k]) return false; seen[k] = true; return true; });
  prog.sort(function (a, b) { return a.f - b.f; });
  out['Programa'] = prog.map(function (p) {
    delete p.f;
    const s = seg[p['Fecha'] + '|' + norm_(p['Orador'])] || {};
    p['Confirmado por orador'] = s.conf ? 'Sí' : ''; p['Fecha confirmación'] = s.fconf || '';
    p['Anfitrión'] = s.anf || ''; p['Recordatorio enviado'] = s.rec || '';
    return p;
  });

  /* --- Intercambios: hojas «Reservaciones» y «Reservas …» */
  const X = [];
  sheets_(ss, /^reserv/i).forEach(function (sh) {
    const v = sh.getDataRange().getValues();
    const hr = headerRow_(v, ['mes', 'congregacion']); if (hr < 0) return;
    const h = v[hr];
    const C = { y: col_(h, 'ano'), m: col_(h, 'mes'), c: col_(h, 'congregacion'), co: col_(h, 'coordinador'), t: Math.max(col_(h, 'movil'), col_(h, 'telefono')),
      fr: col_(h, 'frecuencia'), ob: col_(h, 'observaciones'), se: col_(h, 'semana'), cf: col_(h, 'confirmado') };
    let year = null;
    for (let r = 0; r < hr; r++) v[r].forEach(function (x) { const m = String(x).match(/(20\d\d)/); if (m) year = parseInt(m[1], 10); });
    if (!year) { const d = sh.getName().replace(/\D/g, ''); if (d) year = d.length <= 2 ? 2000 + parseInt(d, 10) : parseInt(d, 10); }
    for (let r = hr + 1; r < v.length; r++) {
      const row = v[r];
      if (C.y >= 0 && typeof row[C.y] === 'number' && row[C.y] > 2000) year = row[C.y];
      const mes = clean_(row[C.m]), c = cong_(row[C.c]);
      if (!mes || !c || MESES.indexOf(norm_(mes)) < 0) continue;
      X.push({ 'Año': year, 'Mes': mes.charAt(0).toUpperCase() + mes.slice(1).toLowerCase(), 'Congregación': c,
        'Coordinador': C.co >= 0 ? person_(row[C.co]).replace(/^Héctorpocop$/i, 'Héctor Pocop') : '', 'Teléfono': C.t >= 0 ? clean_(row[C.t]) : '',
        'Frecuencia': C.fr >= 0 ? row[C.fr] : '', 'Observaciones': C.ob >= 0 ? clean_(row[C.ob]) : '', 'Semana': C.se >= 0 ? clean_(row[C.se]) : '',
        'Confirmado el': C.cf >= 0 && isDate_(row[C.cf]) ? iso_(row[C.cf], tz) : '' });
    }
  });
  out['Intercambios'] = X;
  const CG = {};
  X.forEach(function (x) { const c = CG[x['Congregación']] || (CG[x['Congregación']] = { 'Congregación': x['Congregación'], 'Coordinador': '', 'Teléfono': '' });
    if (!CG[x['Congregación']]['Coordinador'] && x['Coordinador']) { c['Coordinador'] = x['Coordinador']; c['Teléfono'] = x['Teléfono']; } });
  out['Congregaciones'] = Object.keys(CG).map(function (k) { return CG[k]; });

  /* --- Anfitriones (tachado = no disponible) */
  const ash = sheets_(ss, /anfitri/i)[0], A = [];
  let aviso = '';
  if (ash) {
    const v = ash.getDataRange().getValues();
    const hr = headerRow_(v, ['familia']);
    if (hr > 0) aviso = clean_(v[0][0]);
    if (hr >= 0) {
      const st = strikeSet_(ash, v.length, 1), h = v[hr];
      const g = function (row, k) { const i = col_(h, k); return i >= 0 ? row[i] : ''; };
      for (let r = hr + 1; r < v.length; r++) {
        const row = v[r]; if (!clean_(row[0])) continue;
        const fr = clean_(g(row, 'frecuencia')), mm = fr.match(/(\d+)/);
        const est = clean_(g(row, 'estacionamiento'));
        A.push({ 'Familia': clean_(row[0]), 'Cantidad': clean_(g(row, 'cantidad')), 'Cena': g(row, 'cena'), 'Dormir': g(row, 'dormir'), 'Desayuno': g(row, 'desayuno'),
          'Frecuencia': fr, 'Cada (meses)': mm ? parseInt(mm[1], 10) : '', 'Estacionamiento': /^s[ií]/i.test(est) ? 'Sí' : est,
          'Disponible': st[r + ',0'] ? 'No' : 'Sí', 'Notas': '' });
      }
    }
  }
  out['Anfitriones'] = A;

  /* --- Grupos */
  const gsh = sheets_(ss, /grupos/i)[0], G = [];
  if (gsh) gsh.getDataRange().getValues().slice(1).forEach(function (r) {
    if (r[1]) G.push({ 'Núm.': r[0], 'Grupo': clean_(r[1]), 'Superintendente': person_(r[2]), 'Auxiliar 1': person_(r[3]), 'Auxiliar 2': person_(r[4]) });
  });
  out['Grupos'] = G;

  /* --- Datos de la congregación */
  out['Config'] = [
    { 'Clave': 'Congregación', 'Valor': String(info.cong || 'Congregación ' + HOME).replace(/\s*#\s*\d+/g, '').trim() },
    { 'Clave': 'Dirección', 'Valor': info.dir || '' },
    { 'Clave': 'Reuniones', 'Valor': info.reun || '' },
    { 'Clave': 'Hora del discurso en casa', 'Valor': (function () { const m = (info.reun || '').match(/s[aá]bado\s*(\d{1,2})/i); return m ? m[1] + ':00' : ''; })() },
    { 'Clave': 'Aviso hospitalidad (días)', 'Valor': 21 },
    { 'Clave': 'Aviso hospitalidad (texto)', 'Valor': aviso || 'Todo hospedaje y hospitalidad necesita aviso de al menos 3 semanas.' },
    { 'Clave': 'Código de país WhatsApp', 'Valor': '502' },
    { 'Clave': 'Hoja', 'Valor': ss.getUrl() }
  ];
  return out;
}


/* ------------------------------------------------------------ asignaciones (presidente, lector, hospitalidad) */
/** Historial tomado de los 12 programas impresos de 2026: [fecha, presidente, lector, grupo de hospitalidad]. */
const ASIG_INICIAL = [
  ['2026-01-03', 'Erick Ruiz', 'Rudy Ruiz', 3],
  ['2026-01-10', 'Cristian Can', 'Francisco Chuc', 4],
  ['2026-01-17', 'Luis Yax', 'Mateo Queché', 1],
  ['2026-01-24', 'Enrique Cáceres', 'Randy Gómez', 2],
  ['2026-01-31', 'Nelson Flores', '', 0],
  ['2026-02-07', 'Mateo Queché', 'Benjamín Chuc', 3],
  ['2026-02-14', 'Enrique Cáceres', '', 0],
  ['2026-02-21', 'Rudy Ruiz', 'Marcos Chuc', 4],
  ['2026-03-07', 'Florencio Gómez', 'Cristian Can', 2],
  ['2026-03-14', 'William Green', 'Edgar Cobar', 3],
  ['2026-03-21', 'Luis Yax', 'Mateo Queché', 4],
  ['2026-03-28', 'Nelson Flores', 'Francisco Chuc', 1],
  ['2026-04-04', 'Cristian Can', 'Armando Cabrera', 2],
  ['2026-04-11', 'Enrique Cáceres', 'Randy Gómez', 3],
  ['2026-04-18', 'Erick Ruiz', 'Josías Palencia', 4],
  ['2026-04-25', 'Luis Yax', 'Rudy Ruiz', 1],
  ['2026-05-02', 'Florencio Gómez', 'Erick Ruiz', 2],
  ['2026-05-16', 'Marcos Chuc', 'Hugo Mucun', 3],
  ['2026-05-23', 'Edgar Cobar', 'Enrique Cáceres', 4],
  ['2026-05-30', 'Armando Cabrera', 'Benjamín Chuc', 5],
  ['2026-06-06', 'Armando Cabrera', 'Francisco Chuc', 6],
  ['2026-06-13', 'Randy Gómez', 'Josías Palencia', 1],
  ['2026-06-20', 'Enrique Cáceres', 'Nelson Flores', 2],
  ['2026-06-27', 'Mateo Queché', 'Cristian Can', 3],
  ['2026-07-11', 'Rudy Ruiz', 'Florencio Gómez', 4],
  ['2026-07-18', 'Nelson Flores', '', 5],
  ['2026-07-25', 'Cristian Can', 'Luis Yax', 6],
  ['2026-08-01', 'Francisco Chuc', 'Edgar Cobar', 1],
  ['2026-08-08', 'Enrique Cáceres', 'Hugo Mucun', 2],
  ['2026-08-15', 'Florencio Gómez', 'Marcos Chuc', 3],
  ['2026-08-22', 'Benjamín Chuc', 'Erick Ruiz', 4],
  ['2026-08-29', 'Josías Palencia', 'Armando Cabrera', 5],
  ['2026-09-05', 'Nelson Flores', 'Randy Gómez', 6],
  ['2026-09-12', 'William Green', 'Rudy Ruiz', 1],
  ['2026-09-19', 'Erick Ruiz', 'Josías Palencia', 2],
  ['2026-09-26', 'Luis Yax', 'Francisco Chuc', 3],
  ['2026-10-03', 'Erick Ruiz', 'Edgar Cobar', 4],
  ['2026-10-10', 'Luis Yax', 'Florencio Gómez', 5],
  ['2026-10-17', 'William Green', 'Marcos Chuc', 6],
  ['2026-10-24', 'Enrique Cáceres', 'Francisco Chuc', 1],
  ['2026-10-31', 'Nelson Flores', 'Josías Palencia', 2],
  ['2026-11-07', 'Josías Palencia', 'Erick Ruiz', 3],
  ['2026-11-14', 'Armando Cabrera', 'Benjamín Chuc', 4],
  ['2026-11-21', 'Florencio Gómez', 'Enrique Cáceres', 5],
  ['2026-11-28', 'Edgar Cobar', 'Mateo Queché', 6],
  ['2026-12-12', 'Francisco Chuc', 'Randy Gómez', 1],
  ['2026-12-19', 'Luis Yax', 'Hugo Mucun', 2],
  ['2026-12-26', 'Mateo Queché', 'Marcos Chuc', 3]
];

function asignaciones_(all) {
  const map = {};
  ASIG_INICIAL.forEach(function (a) { map[a[0]] = { 'Fecha': a[0], 'Presidente': a[1], 'Lector': a[2], 'Hospitalidad': a[3] || '' }; });
  all = all || PropertiesService.getScriptProperties().getProperties();
  Object.keys(all).filter(function (k) { return k.indexOf('asignaciones') === 0; }).forEach(function (key) {
    let g = {};
    try { g = JSON.parse(all[key] || '{}'); } catch (e) {}
    Object.keys(g).forEach(function (k) { map[k] = g[k]; });
  });
  return Object.keys(map).sort().map(function (k) { return map[k]; });
}

/** Guarda las asignaciones de un mes que se generaron en el dashboard (no toca la hoja). */
function guardarAsignaciones(json) {
  const lista = JSON.parse(json);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const porAnio = {};
    lista.forEach(function (a) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a['Fecha'])) return;
      const key = 'asignaciones_' + a['Fecha'].slice(0, 4);
      if (!porAnio[key]) { try { porAnio[key] = JSON.parse(props.getProperty(key) || '{}'); } catch (e) { porAnio[key] = {}; } }
      porAnio[key][a['Fecha']] = { 'Fecha': a['Fecha'], 'Presidente': String(a['Presidente'] || ''), 'Lector': String(a['Lector'] || ''), 'Hospitalidad': a['Hospitalidad'] || '' };
    });
    Object.keys(porAnio).forEach(function (key) { props.setProperty(key, JSON.stringify(porAnio[key])); });
    return lista.length;
  } finally { lock.releaseLock(); }
}

/* ------------------------------------------------------------ ajustes guardados desde el dashboard */
function leerProp_(k, def) {
  try { const v = JSON.parse(PropertiesService.getScriptProperties().getProperty(k) || 'null'); return v == null ? def : v; } catch (e) { return def; }
}
/** Guarda quién puede ser presidente/lector ('roles') y las ausencias ('ausencias'). No toca la hoja. */
function guardarAjuste(clave, json) {
  if (['ausencias', 'roles'].indexOf(clave) < 0) throw new Error('Ajuste no permitido');
  JSON.parse(json);
  PropertiesService.getScriptProperties().setProperty(clave, json);
  return true;
}

/** Enlace del dashboard, para el botón «Instalar en el teléfono». */
function getUrl() {
  return ScriptApp.getService().getUrl();
}

/* ------------------------------------------------------------ seguimiento (se guarda aparte, no en la hoja) */
function seguimiento_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('seguimiento') || '{}'); } catch (e) { return {}; }
}
/**
 * campo: 'recordatorio' | 'confirmado' | 'anfitrion' | 'quitar-confirmado'
 */
function marcar(fechaISO, orador, campo, valor) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const seg = seguimiento_(), k = fechaISO + '|' + norm_(orador), s = seg[k] || {};
    const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (campo === 'recordatorio') s.rec = hoy;
    else if (campo === 'confirmado') { s.conf = true; s.fconf = hoy; }
    else if (campo === 'quitar-confirmado') { s.conf = false; s.fconf = ''; }
    else if (campo === 'anfitrion') s.anf = valor || '';
    seg[k] = s;
    props.setProperty('seguimiento', JSON.stringify(seg));
    return true;
  } finally { lock.releaseLock(); }
}

/* ------------------------------------------------------------ resumen semanal por correo */
/**
 * Correos que reciben el resumen además del dueño del script.
 * Escríbalos separados por coma, por ejemplo: 'hermano1@gmail.com, hermano2@gmail.com'
 */
const CORREOS_EXTRA = '';

const DIAS_ = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function fechaLarga_(d) { return DIAS_[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/** Arma y envía el resumen. Puede ejecutarlo a mano para probarlo. */
function enviarResumenSemanal() {
  const d = JSON.parse(getData());
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = function (f) { return Math.round((f - hoy) / 86400000); };
  const P = d['Programa'].map(function (p) {
    const x = Object.assign({}, p); const s = p['Fecha'].split('-');
    x.d = new Date(+s[0], +s[1] - 1, +s[2]); return x;
  }).filter(function (p) { return p.d >= hoy; });
  const ev = function (p) { return p['Tipo'] === 'Evento'; };
  const pend = P.filter(function (p) { return !ev(p) && (!p['Orador'] || !p['Tema']) && dias(p.d) <= 56; });
  const porConf = P.filter(function (p) { return !ev(p) && p['Orador'] && p['Tema'] && p['Confirmado por orador'] !== 'Sí' && dias(p.d) <= 28; });
  const sinAnf = P.filter(function (p) {
    return p['Tipo'] === 'Local' && p['Orador'] && p['Cong. del orador'] && !/^el r[ií]o/i.test(p['Cong. del orador']) &&
      !/zoom/i.test(p['Tema'] + ' ' + p['Notas']) && !p['Anfitrión'] && dias(p.d) <= 42;
  });
  const prox = P.slice(0, 6);
  const asig = {}; (d['Asignaciones'] || []).forEach(function (a) { asig[a['Fecha']] = a; });
  const hosp = P.filter(function (p) { return p['Tipo'] === 'Local' && dias(p.d) >= 14 && dias(p.d) <= 27; });
  const linea = function (p) {
    const quien = ev(p) ? p['Tema'] : (p['Orador'] || '<b style="color:#c8401f">Sin orador</b>');
    const donde = p['Tipo'] === 'Saliente' ? ' — va a ' + esc_(p['Congregación (lugar)']) :
      (p['Cong. del orador'] && !/^el r[ií]o/i.test(p['Cong. del orador']) ? ' — de ' + esc_(p['Cong. del orador']) : '');
    return '<li><b>' + fechaLarga_(p.d) + '</b>: ' + (ev(p) ? esc_(quien) : (p['Orador'] ? esc_(quien) : quien)) +
      (p['Núm.'] ? ' · núm. ' + p['Núm.'] : '') + (p['Tema'] && !ev(p) ? ' «' + esc_(p['Tema']) + '»' : '') + donde + '</li>';
  };
  const bloque = function (titulo, color, lista, vacio) {
    return '<h3 style="margin:22px 0 6px;color:' + color + ';font-family:Arial">' + titulo + ' (' + lista.length + ')</h3>' +
      (lista.length ? '<ul style="margin:0;padding-left:20px;line-height:1.6">' + lista.map(linea).join('') + '</ul>' : '<p style="margin:0;color:#5b6d75">' + vacio + '</p>');
  };
  const url = ScriptApp.getService().getUrl();
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#10232c;max-width:640px">' +
    '<div style="background:#0b4f6c;color:#fff;padding:18px 20px;border-radius:10px"><div style="font-size:13px;color:#bfe0ec">' +
    esc_(d['Config'][0]['Valor']) + '</div><div style="font-size:22px;font-weight:bold">Resumen semanal de discursos</div>' +
    '<div style="font-size:14px;color:#bfe0ec">' + fechaLarga_(hoy) + '</div></div>' +
    bloque('Fechas sin orador o sin tema (próximas 8 semanas)', '#c8401f', pend, 'Todo cubierto.') +
    bloque('Por confirmar con el orador (próximas 4 semanas)', '#8a6a00', porConf, 'Todo confirmado.') +
    bloque('Visitantes sin anfitrión (próximas 6 semanas)', '#c8401f', sinAnf, 'Nada pendiente.') +
    bloqueHosp_(hosp, asig, d['Grupos']) +
    bloque('Próximas fechas', '#0b4f6c', prox, 'No hay fechas programadas.') +
    (url ? '<p style="margin-top:24px"><a href="' + url + '" style="background:#0b4f6c;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Abrir el dashboard</a></p>' : '') +
    '<p style="color:#8a97a0;font-size:12px;margin-top:20px">Correo automático del dashboard del programa de discursos.</p></div>';
  const para = [Session.getEffectiveUser().getEmail()].concat(CORREOS_EXTRA.split(',').map(function (s) { return s.trim(); }).filter(String)).join(',');
  const asunto = 'Discursos: ' + pend.length + ' por cubrir, ' + porConf.length + ' por confirmar — semana del ' + hoy.getDate() + ' de ' + MESES[hoy.getMonth()];
  MailApp.sendEmail({ to: para, subject: asunto, htmlBody: html });
  return 'Enviado a ' + para;
}

function bloqueHosp_(lista, asig, grupos) {
  const li = lista.map(function (p) {
    const a = asig[p['Fecha']] || {}; const g = a['Hospitalidad'] ? grupos[Number(a['Hospitalidad']) - 1] : null;
    return '<li><b>' + fechaLarga_(p.d) + '</b>: ' + (a['Hospitalidad'] ? 'Grupo ' + a['Hospitalidad'] + (g ? ' (' + esc_(g['Grupo']) + ', sup. ' + esc_(g['Superintendente']) + ')' : '') : '<b style="color:#c8401f">sin grupo asignado</b>') +
      ' — orador ' + esc_(p['Orador'] || 'por asignar') + (p['Cong. del orador'] ? ' de ' + esc_(p['Cong. del orador']) : '') + '</li>';
  }).join('');
  return '<h3 style="margin:22px 0 6px;color:#0f7c8c;font-family:Arial">Hospitalidad: avisar al grupo (dentro de 2 a 4 semanas)</h3>' +
    (li ? '<ul style="margin:0;padding-left:20px;line-height:1.6">' + li + '</ul>' : '<p style="margin:0;color:#5b6d75">Nada por avisar esta semana.</p>');
}

/* ------------------------------------------------------------ recordatorio del viernes */
/** Correo con la reunión del fin de semana: orador, presidente, lector, hospitalidad y quién sale fuera. */
function enviarRecordatorioViernes() {
  const d = JSON.parse(getData());
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = function (f) { return Math.round((f - hoy) / 86400000); };
  const P = d['Programa'].map(function (p) { const x = Object.assign({}, p); const s = p['Fecha'].split('-'); x.d = new Date(+s[0], +s[1] - 1, +s[2]); return x; });
  const reu = P.filter(function (p) { return p['Tipo'] !== 'Saliente' && dias(p.d) >= 0 && dias(p.d) <= 3; });
  if (!reu.length) return 'No hay reunión este fin de semana.';
  const asig = {}; (d['Asignaciones'] || []).forEach(function (a) { asig[a['Fecha']] = a; });
  const fila = function (k, v) { return '<tr><td style="padding:6px 12px 6px 0;color:#5b6d75">' + k + '</td><td style="padding:6px 0"><b>' + v + '</b></td></tr>'; };
  const html = reu.map(function (p) {
    const a = asig[p['Fecha']] || {}; const g = a['Hospitalidad'] ? d['Grupos'][Number(a['Hospitalidad']) - 1] : null;
    const fuera = P.filter(function (x) { return x['Tipo'] === 'Saliente' && x['Orador'] && (dias(x.d) === dias(p.d) || dias(x.d) === dias(p.d) + 1); })
      .map(function (x) { return esc_(x['Orador']) + ' (' + esc_(x['Congregación (lugar)']) + ')'; }).join(', ');
    if (p['Tipo'] === 'Evento') return '<h2 style="font-family:Arial;color:#0b4f6c">' + fechaLarga_(p.d) + '</h2><p>' + esc_(p['Tema']) + '</p>';
    return '<h2 style="font-family:Arial;color:#0b4f6c;margin-bottom:4px">' + fechaLarga_(p.d) + (p['Hora'] ? ' · ' + esc_(p['Hora']) : '') + '</h2>' +
      '<p style="margin:0 0 8px">' + (p['Núm.'] ? 'Discurso núm. ' + p['Núm.'] + ' · ' : '') + '«' + esc_(p['Tema'] || 'Por asignar') + '»</p><table>' +
      fila('Orador', esc_(p['Orador'] || 'Por asignar') + (p['Cong. del orador'] && !/^el r[ií]o/i.test(p['Cong. del orador']) ? ' (' + esc_(p['Cong. del orador']) + ')' : '')) +
      fila('Presidente', esc_(a['Presidente'] || '—')) + fila('Lector', esc_(a['Lector'] || '—')) +
      fila('Hospitalidad', a['Hospitalidad'] ? 'Grupo ' + a['Hospitalidad'] + (g ? ' · sup. ' + esc_(g['Superintendente']) : '') : '—') +
      (fuera ? fila('Fuera', fuera) : '') + '</table>';
  }).join('<hr style="border:0;border-top:1px solid #d9e3e8;margin:18px 0">');
  const url = ScriptApp.getService().getUrl();
  const cuerpo = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#10232c;max-width:640px">' +
    '<div style="background:#0b4f6c;color:#fff;padding:16px 20px;border-radius:10px"><div style="font-size:13px;color:#bfe0ec">' + esc_(d['Config'][0]['Valor']) +
    '</div><div style="font-size:21px;font-weight:bold">Reunión de este fin de semana</div></div>' + html +
    (url ? '<p style="margin-top:22px"><a href="' + url + '" style="background:#0b4f6c;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Abrir el dashboard</a></p>' : '') + '</div>';
  const para = [Session.getEffectiveUser().getEmail()].concat(CORREOS_EXTRA.split(',').map(function (x) { return x.trim(); }).filter(String)).join(',');
  const r0 = reu.filter(function (p) { return p['Tipo'] !== 'Evento'; })[0];
  MailApp.sendEmail({ to: para, subject: 'Este fin de semana: ' + (r0 ? (r0['Orador'] || 'orador por asignar') + ' · ' + fechaLarga_(r0.d) : fechaLarga_(reu[0].d)), htmlBody: cuerpo });
  return 'Enviado a ' + para;
}

/** Ejecútelo UNA vez para recibir el recordatorio cada viernes a las 8 de la mañana. */
function activarRecordatorioViernes() {
  desactivarRecordatorioViernes();
  ScriptApp.newTrigger('enviarRecordatorioViernes').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(8).create();
  return 'Activado: cada viernes a las 8:00';
}
function desactivarRecordatorioViernes() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'enviarRecordatorioViernes') ScriptApp.deleteTrigger(t); });
}

/** Ejecútelo UNA vez para que el resumen llegue cada lunes a las 7 de la mañana. */
function activarResumenSemanal() {
  desactivarResumenSemanal();
  ScriptApp.newTrigger('enviarResumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  return 'Activado: cada lunes a las 7:00';
}

/** Ejecútelo si ya no quiere recibir el resumen. */
function desactivarResumenSemanal() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'enviarResumenSemanal') ScriptApp.deleteTrigger(t);
  });
}
