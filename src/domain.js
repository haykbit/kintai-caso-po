export const TYPES = [
  { key: 'facturas', label: 'Facturas', slugs: ['invoice'], baseKey: 'period_start_date', baseLabel: 'Inicio del periodo' },
  { key: 'certificados', label: 'Certificados', slugs: ['social_security', 'tax_authorities'], baseKey: 'period_start_date', baseLabel: 'Inicio del periodo', special: 'certificates' },
  { key: 'libro_diario', label: 'Libro diario', slugs: ['general_ledger'], baseKey: 'period_start_date', baseLabel: 'Inicio del periodo' },
  { key: 'cirbe', label: 'CIRBE', slugs: ['cirbe'], baseKey: 'period_end_date', baseLabel: 'Fin del periodo', special: 'month-end' },
  { key: 'impuestos', label: 'Impuestos · modelo 303', slugs: ['form_303'], baseKey: 'period_end_date', baseLabel: 'Fin del periodo', special: 'month-end' },
  { key: 'extractos', label: 'Extractos bancarios', slugs: ['bank_statement'], baseKey: 'created_at', baseLabel: 'Fecha de subida' },
];

export const DOC_STATES = ['Vencido', 'Nunca enviado', 'Vence pronto', 'Al día', 'Revisar con Risk', 'No solicitado'];
export const CLIENT_STATES = ['Rojo', 'Amarillo', 'Verde', 'Revisar con Risk', 'No aplica', 'Fuera de alcance'];

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  const headers = rows.shift()?.map((value, index) => index === 0 ? value.replace(/^\uFEFF/, '') : value) ?? [];
  return rows.filter((values) => values.length > 1 || values[0] !== '').map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])),
  );
}

// The export mixes ISO dates and Spanish day/month/year dates. Slash dates are read as DD/MM/YYYY.
export function parseDate(value) {
  if (!value) return null;
  const input = value.trim();
  let year; let month; let day;
  let match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) [, year, month, day] = match;
  else {
    match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) return null;
    [, day, month, year] = match;
  }
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return date;
}

export function formatDate(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date).replace('.', '');
}

function normalizedDay(date) { return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()); }
function addDays(date, count) { return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + count)); }
function lastDayPlusMonths(date, months) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
}
function dueFor(type, base, frequency, margin) {
  if (type.special === 'month-end') return addDays(lastDayPlusMonths(base, frequency === 30 ? 2 : 4), margin);
  return addDays(base, frequency + margin);
}
function labelForSlug(slug) {
  return ({ social_security: 'Seguridad Social', tax_authorities: 'Hacienda', invoice: 'Factura', general_ledger: 'Libro diario', cirbe: 'CIRBE', form_303: 'Modelo 303', bank_statement: 'Extracto bancario' })[slug] ?? slug;
}

function evaluateDocument(client, type, config, uploads, reference) {
  const issues = [];
  if (!config) issues.push('Falta configuración de monitorización para este documento.');
  const frequency = config ? Number(config.frecuencia_dias) : null;
  const margin = config?.margen_dias === '' || !config ? 0 : Number(config.margen_dias);
  const notRequested = frequency === 999;
  const validatedBySlug = {};
  const invalidValidated = [];

  for (const slug of type.slugs) {
    const valid = uploads.filter((doc) => doc.slug === slug && doc.estado === 'validado');
    const parsed = valid.map((doc) => ({ doc, base: parseDate(doc[type.baseKey]) }));
    invalidValidated.push(...parsed.filter((entry) => !entry.base).map((entry) => entry.doc));
    parsed.sort((a, b) => (b.base?.getTime() ?? -Infinity) - (a.base?.getTime() ?? -Infinity));
    validatedBySlug[slug] = parsed.find((entry) => entry.base) ?? null;
  }
  if (invalidValidated.length) issues.push(`${invalidValidated.length} documento(s) validado(s) no tienen una fecha base interpretable.`);

  const selected = Object.values(validatedBySlug).filter(Boolean);
  const baseDates = selected.map((entry) => entry.base);
  const future = baseDates.some((date) => normalizedDay(date) > normalizedDay(reference));
  if (future) issues.push('Una fecha base validada es posterior a la fecha de referencia; requiere revisión de Risk.');

  let base = null;
  let due = null;
  let state;
  if (notRequested) state = 'No solicitado';
  else if (invalidValidated.length || future || !config) state = 'Revisar con Risk';
  else if (type.special === 'certificates' && selected.length < 2) state = 'Nunca enviado';
  else if (selected.length === 0) state = 'Nunca enviado';
  else {
    base = type.special === 'certificates'
      ? new Date(Math.min(...baseDates.map((date) => date.getTime())))
      : baseDates[0];
    due = dueFor(type, base, frequency, margin);
    const delta = Math.round((normalizedDay(due) - normalizedDay(reference)) / 86400000);
    if (delta < 0) state = 'Vencido';
    else if (delta <= 7) state = 'Vence pronto';
    else state = 'Al día';
  }

  if (notRequested && config) issues.push('Frecuencia 999: este documento no se solicita y no participa en el estado.');
  if (state === 'Nunca enviado') {
    const missing = type.special === 'certificates'
      ? type.slugs.filter((slug) => !validatedBySlug[slug])
      : type.slugs.filter((slug) => !validatedBySlug[slug]);
    issues.push(missing.length ? `Nunca hubo un documento validado de: ${missing.map(labelForSlug).join(' y ')}.` : 'Nunca hubo un documento validado.');
  }
  if (state === 'Vencido') issues.push(`Venció el ${formatDate(due)}.`);
  if (state === 'Vence pronto') issues.push(`Vence el ${formatDate(due)}; dentro de los próximos 7 días.`);
  if (state === 'Al día') issues.push(`Vence el ${formatDate(due)}.`);

  return {
    key: type.key, label: type.label, type, state, config, frequency, margin,
    uploads: [...uploads].sort((a, b) => (parseDate(b.created_at)?.getTime() ?? 0) - (parseDate(a.created_at)?.getTime() ?? 0)),
    selected: Object.fromEntries(Object.entries(validatedBySlug).map(([slug, entry]) => [slug, entry?.doc ?? null])),
    base, baseDates: Object.fromEntries(Object.entries(validatedBySlug).map(([slug, entry]) => [slug, entry?.base ?? null])),
    due, issues, future,
  };
}

function stateForClient(client, documents) {
  if (client.nivel_monitorizacion === 'Suspendido') return 'No aplica';
  if (!client.fecha_primer_anticipo || client.estado_cliente === 'Baja') return 'Fuera de alcance';
  if (documents.some((doc) => doc.state === 'Revisar con Risk')) return 'Revisar con Risk';
  if (documents.some((doc) => ['Vencido', 'Nunca enviado'].includes(doc.state))) return 'Rojo';
  if (documents.some((doc) => doc.state === 'Vence pronto')) return 'Amarillo';
  return 'Verde';
}

export function buildModel(clientRows, configRows, documentRows, reference) {
  const configs = new Map();
  for (const row of configRows) {
    const key = `${row.company_id}|${row.documento}`;
    configs.set(key, row);
  }
  const docs = new Map();
  for (const row of documentRows) {
    const key = row.company_id;
    if (!docs.has(key)) docs.set(key, []);
    docs.get(key).push(row);
  }
  const clients = clientRows.map((client) => {
    const related = docs.get(client.company_id) ?? [];
    const documents = TYPES.map((type) => evaluateDocument(
      client,
      type,
      configs.get(`${client.company_id}|${type.key}`),
      related.filter((doc) => type.slugs.includes(doc.slug)),
      reference,
    ));
    return { ...client, documents, calculationState: stateForClient(client, documents), relatedCount: related.length };
  });
  return clients;
}

export function readReference(leeme) {
  const match = leeme.match(/generado el\s+(\d{4}-\d{2}-\d{2})/i);
  const date = match ? parseDate(match[1]) : null;
  return { date, raw: match?.[1] ?? null };
}
