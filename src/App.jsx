import { Fragment, useEffect, useMemo, useState } from 'react';
import { buildModel, CLIENT_STATES, DOC_STATES, formatDate, parseCsv, readReference } from './domain.js';
import Salidas from './Salidas.jsx';

const DATA_FILES = [
  ['clientes', '/datos/clientes.csv'],
  ['configuracion', '/datos/configuracion_monitorizacion.csv'],
  ['documentos', '/datos/documentos.csv'],
  ['leeme', '/datos/LEEME.txt'],
];

function pillClass(state) {
  return `state-pill state-${state.toLowerCase().replaceAll(' ', '-').replaceAll('í', 'i')}`;
}

function StatePill({ state }) {
  return <span className={pillClass(state)}><span aria-hidden="true" className="state-dot" />{state}</span>;
}

function useProjectData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    Promise.all(DATA_FILES.map(async ([key, path]) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`No se pudo leer ${path} (${response.status}).`);
      return [key, await response.text()];
    })).then((entries) => {
      if (!active) return;
      const raw = Object.fromEntries(entries);
      const reference = readReference(raw.leeme);
      if (!reference.date) throw new Error('No se encontró una fecha de export interpretable en datos/LEEME.txt.');
      setData({
        reference,
        clients: parseCsv(raw.clientes),
        configs: parseCsv(raw.configuracion),
        documents: parseCsv(raw.documentos),
      });
    }).catch((cause) => { if (active) setError(cause.message || 'No se pudieron cargar los datos.'); });
    return () => { active = false; };
  }, []);
  return { data, error };
}

function Summary({ clients }) {
  const counts = useMemo(() => Object.fromEntries(CLIENT_STATES.map((state) => [state, clients.filter((client) => client.calculationState === state).length])), [clients]);
  const items = [
    ['Rojo', 'Vencido o sin validar', 'red'],
    ['Amarillo', 'Vence en 7 días', 'yellow'],
    ['Verde', 'Todos al día', 'green'],
    ['Revisar con Risk', 'Incidencia en fechas', 'review'],
    ['No aplica', 'Monitorización suspendida', 'muted'],
    ['Fuera de alcance', 'Sin anticipo o de baja', 'muted'],
  ];
  return <section className="summary" aria-label="Resumen de estados">
    {items.map(([state, description, tone]) => <div className={`summary-item summary-${tone}`} key={state}>
      <div className="summary-number">{counts[state]}</div>
      <div className="summary-label">{state}</div>
      <div className="summary-description">{description}</div>
    </div>)}
  </section>;
}

function DocumentCard({ item }) {
  const selectedIds = new Set(Object.values(item.selected).filter(Boolean).map((doc) => doc.document_id));
  return <section className={`document-card ${item.state === 'Revisar con Risk' ? 'document-card-review' : ''}`}>
    <header className="document-heading">
      <div><h4>{item.label}</h4><StatePill state={item.state} /></div>
      <span className="upload-total">{item.uploads.length} {item.uploads.length === 1 ? 'archivo' : 'archivos'}</span>
    </header>
    <div className="document-facts">
      <div><span>Frecuencia</span><strong>{item.frequency === 999 ? 'No solicitado · 999' : item.frequency == null ? 'Sin configuración' : `${item.frequency} días`}</strong></div>
      <div><span>Margen</span><strong>{item.frequency === 999 ? 'No aplica' : `${item.margin} días`}</strong></div>
      <div><span>Fecha base del cálculo</span><strong>{item.base ? formatDate(item.base) : '—'}</strong></div>
      <div><span>Vencimiento</span><strong>{item.due ? formatDate(item.due) : '—'}</strong></div>
    </div>
    {item.type.special === 'certificates' && <div className="certificate-bases">
      {item.type.slugs.map((slug) => <span key={slug}>{slug === 'social_security' ? 'Seguridad Social' : 'Hacienda'}: {formatDate(item.baseDates[slug])}</span>)}
      <small>Se usa la fecha base más antigua de ambos certificados.</small>
    </div>}
    <div className="calculation-use">
      <b>Validado usado</b>
      <div className="used-docs">
        {Object.entries(item.selected).some(([, doc]) => doc)
          ? Object.entries(item.selected).filter(([, doc]) => doc).map(([slug, doc]) => <span key={slug}>{slug === 'social_security' ? 'Seguridad Social' : slug === 'tax_authorities' ? 'Hacienda' : item.label} · #{doc.document_id}</span>)
          : <span className="dim">Ninguno</span>}
      </div>
    </div>
    {item.issues.length > 0 && <ul className={`reason-list ${item.state === 'Revisar con Risk' ? 'reason-review' : ''}`}>
      {item.issues.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}
    </ul>}
    <details className="history-details">
      <summary>Ver documentos subidos <span>({item.uploads.length})</span></summary>
      {item.uploads.length === 0 ? <p className="empty-history">No hay subidas registradas para este tipo.</p> : <div className="history-scroll">
        <table className="history-table">
          <thead><tr><th>Tipo</th><th>Revisión</th><th>Periodo / fecha base</th><th>Subido</th><th>Cálculo</th></tr></thead>
          <tbody>{item.uploads.map((doc) => {
            const base = item.type.baseKey === 'created_at' ? doc.created_at : doc[item.type.baseKey];
            return <tr key={doc.document_id}>
              <td>{doc.slug === 'social_security' ? 'Seg. Social' : doc.slug === 'tax_authorities' ? 'Hacienda' : doc.slug === 'form_303' ? 'Modelo 303' : item.label}</td>
              <td><span className={`review-tag review-${doc.estado}`}>{doc.estado === 'validado' ? 'Validado' : doc.estado === 'pendiente_revision' ? 'Pendiente' : 'Rechazado'}</span></td>
              <td>{doc.period_start_date || doc.period_end_date ? `${doc.period_start_date || '—'} → ${doc.period_end_date || '—'}` : base || '—'}</td>
              <td>{doc.created_at}</td>
              <td>{selectedIds.has(doc.document_id) ? <span className="used-tag">Usado</span> : '—'}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </details>
  </section>;
}

function ClientDetail({ client }) {
  return <div className="detail-panel">
    <div className="detail-topline">
      <div><h3>Ficha de empresa</h3><span className="detail-id">ID {client.company_id} · CIF {client.cif}</span></div>
      <div className="detail-tags"><span className={client.estado_cliente === 'Legal collection' ? 'legal-chip' : 'neutral-chip'}>{client.estado_cliente}</span><span className="neutral-chip">{client.nivel_monitorizacion}</span></div>
    </div>
    {client.estado_cliente === 'Legal collection' && <div className="legal-notice"><strong>Comunicación reservada a Legal.</strong> Esta vista es solo de análisis; Customer Success y Ventas no deben contactar a este cliente.</div>}
    <div className="profile-facts">
      <div><span>Responsable</span><b>{client.owner_monitorizacion || 'Sin asignar'}</b></div>
      <div><span>Primer anticipo</span><b>{client.fecha_primer_anticipo || 'No consta'}</b></div>
      <div><span>SII</span><b>{client.sii}</b></div>
      <div><span>Estado documental</span><b><StatePill state={client.calculationState} /></b></div>
    </div>
    {client.notas && <details className="client-notes"><summary>Nota de la ficha</summary><p>{client.notas}</p></details>}
    <div className="documents-title"><h3>Configuración y documentos</h3><p>El cálculo usa solo registros con revisión validada.</p></div>
    <div className="document-grid">{client.documents.map((item) => <DocumentCard key={item.key} item={item} />)}</div>
  </div>;
}

function FilterSelect({ label, value, options, onChange }) {
  return <label className="filter-control"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">Todos</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}
  </select></label>;
}

const STATUS_ORDER = { Rojo: 0, 'Revisar con Risk': 1, Amarillo: 2, Verde: 3, 'No aplica': 4, 'Fuera de alcance': 5 };

function ClientTable({ clients }) {
  const [query, setQuery] = useState('');
  const [docFilter, setDocFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [sort, setSort] = useState({ key: 'calculationState', direction: 'asc' });
  const [expanded, setExpanded] = useState(new Set());
  const owners = [...new Set(clients.map((client) => client.owner_monitorizacion).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const filtered = clients.filter((client) => {
    const search = `${client.company_id} ${client.nombre} ${client.cif} ${client.owner_monitorizacion}`.toLocaleLowerCase('es');
    return (!query || search.includes(query.toLocaleLowerCase('es')))
      && (!docFilter || client.documents.some((item) => item.state === docFilter))
      && (!clientFilter || client.calculationState === clientFilter)
      && (!levelFilter || client.nivel_monitorizacion === levelFilter)
      && (!ownerFilter || client.owner_monitorizacion === ownerFilter);
  }).sort((a, b) => {
    let result;
    if (sort.key === 'calculationState') result = STATUS_ORDER[a.calculationState] - STATUS_ORDER[b.calculationState];
    else result = String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), 'es', { numeric: true, sensitivity: 'base' });
    if (result === 0) result = a.nombre.localeCompare(b.nombre, 'es');
    return sort.direction === 'asc' ? result : -result;
  });
  const toggleSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  const toggleExpanded = (id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const reset = () => { setQuery(''); setDocFilter(''); setClientFilter(''); setLevelFilter(''); setOwnerFilter(''); };
  const sortMark = (key) => sort.key === key ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : '';

  return <section className="directory">
    <div className="directory-heading"><div><h2>Clientes</h2><p>{filtered.length.toLocaleString('es-ES')} de {clients.length.toLocaleString('es-ES')} fichas</p></div><button className="text-button" onClick={reset}>Limpiar filtros</button></div>
    <div className="filters">
      <label className="search-control"><span>Buscar</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Empresa, CIF, ID o responsable" /></label>
      <FilterSelect label="Estado documental" value={docFilter} options={DOC_STATES} onChange={setDocFilter} />
      <FilterSelect label="Estado de cliente" value={clientFilter} options={CLIENT_STATES} onChange={setClientFilter} />
      <FilterSelect label="Monitorización" value={levelFilter} options={[...new Set(clients.map((client) => client.nivel_monitorizacion))].sort()} onChange={setLevelFilter} />
      <FilterSelect label="Responsable" value={ownerFilter} options={owners} onChange={setOwnerFilter} />
    </div>
    <div className="table-wrap">
      <table className="client-table">
        <thead><tr>
          <th><button onClick={() => toggleSort('nombre')}>Empresa{sortMark('nombre')}</button></th>
          <th><button onClick={() => toggleSort('calculationState')}>Estado documental{sortMark('calculationState')}</button></th>
          <th><button onClick={() => toggleSort('estado_cliente')}>Estado de cliente{sortMark('estado_cliente')}</button></th>
          <th><button onClick={() => toggleSort('nivel_monitorizacion')}>Monitorización{sortMark('nivel_monitorizacion')}</button></th>
          <th><button onClick={() => toggleSort('owner_monitorizacion')}>Responsable{sortMark('owner_monitorizacion')}</button></th>
          <th className="expand-column"><span className="sr-only">Detalle</span></th>
        </tr></thead>
        <tbody>{filtered.map((client) => {
          const isOpen = expanded.has(client.company_id);
          const reason = client.calculationState === 'Revisar con Risk'
            ? 'Hay una fecha base posterior al corte u otra incidencia de datos.'
            : client.calculationState === 'Rojo'
              ? client.documents.filter((item) => ['Vencido', 'Nunca enviado'].includes(item.state)).map((item) => item.label).join(', ')
              : client.calculationState === 'Amarillo'
                ? client.documents.filter((item) => item.state === 'Vence pronto').map((item) => item.label).join(', ')
                : client.calculationState === 'Verde' ? 'Todos los documentos solicitados están al día.'
                  : client.calculationState === 'No aplica' ? 'Monitorización suspendida.' : 'Sin anticipo o cliente de baja.';
          return <Fragment key={client.company_id}>
            <tr className={`client-row ${client.estado_cliente === 'Legal collection' ? 'legal-row' : ''}`}>
              <td><div className="company-cell"><button className="expand-button" aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ficha de ${client.nombre}`} aria-expanded={isOpen} onClick={() => toggleExpanded(client.company_id)}>{isOpen ? '−' : '+'}</button><div><strong>{client.nombre}</strong><small>{client.cif} · {client.company_id}</small></div></div></td>
              <td><div className="status-reason"><StatePill state={client.calculationState} /><small>{reason || '—'}</small></div></td>
              <td>{client.estado_cliente === 'Legal collection' ? <span className="legal-chip">Legal collection</span> : client.estado_cliente}</td>
              <td>{client.nivel_monitorizacion}</td>
              <td>{client.owner_monitorizacion || <span className="dim">Sin asignar</span>}</td>
              <td className="expand-cell"><button className="row-open" onClick={() => toggleExpanded(client.company_id)}>{isOpen ? 'Cerrar' : 'Detalle'}</button></td>
            </tr>
            {isOpen && <tr className="detail-row"><td colSpan="6"><ClientDetail client={client} /></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>
      {filtered.length === 0 && <div className="empty-results"><strong>No hay coincidencias</strong><span>Prueba a quitar algún filtro o buscar por CIF.</span></div>}
    </div>
  </section>;
}

function HomePage() {
  const { data, error } = useProjectData();
  const clients = useMemo(() => data ? buildModel(data.clients, data.configs, data.documents, data.reference.date) : [], [data]);
  const legalCount = clients.filter((client) => client.estado_cliente === 'Legal collection').length;
  const inScope = clients.filter((client) => Boolean(client.fecha_primer_anticipo) && client.estado_cliente !== 'Baja').length;

  if (error) return <main className="fatal-error"><h1>No se pudieron cargar los CSV</h1><p>{error}</p><p>Abre la app desde Tilt o con <code>npm run dev</code> en la raíz del proyecto.</p></main>;
  if (!data) return <main className="loading-screen"><div className="loading-mark">K</div><p>Leyendo los datos locales…</p></main>;

  return <main className="app-shell">
    <header className="masthead">
      <a className="brand" href="#inicio" aria-label="Kintai, inicio"><span className="brand-mark">K</span><span>Kintai <i>/</i> Operaciones</span></a>
      <a className="nav-salidas" href="/salidas">Explorar salidas CSV</a>
      <div className="local-indicator"><span />Datos locales · sin conexión externa</div>
    </header>
    <section className="intro" id="inicio">
      <div className="intro-copy"><div className="section-kicker">Monitorización documental</div><h1>Estado de la cartera</h1><p>Explora documentos y fechas de vencimiento por empresa. La ficha se identifica por su ID y CIF.</p></div>
      <div className="cutoff"><span>Fecha de referencia · export</span><strong>{formatDate(data.reference.date)}</strong><small>datos/LEEME.txt · corte a las 06:00</small></div>
    </section>
    <div className="scope-line"><span>{inScope.toLocaleString('es-ES')} clientes en alcance</span><span className="scope-divider" /><span>Estados según reglas de Risk v1.2</span><span className="scope-divider" /><span>El texto de notas se trata como dato</span></div>
    <Summary clients={clients} />
    <div className="interpretation-note"><span className="note-symbol">i</span><p><strong>Supuestos visibles:</strong> las fechas con barras se interpretan como día/mes/año, según el formato español del export. Risk v1.2 no define excepciones por el campo SII; el cálculo sigue la configuración por empresa. Las fechas base futuras se marcan para revisar con Risk.</p></div>
    {legalCount > 0 && <aside className="legal-banner"><span className="legal-icon">!</span><p><strong>{legalCount} fichas en Legal collection.</strong> Su estado se calcula igual; cualquier comunicación corresponde exclusivamente a Legal.</p></aside>}
    <ClientTable clients={clients} />
    <footer className="app-footer"><span>Explorador local de monitorización</span><span>Consulta de análisis · no contacta clientes</span></footer>
  </main>;
}

export default function App() {
  return window.location.pathname.replace(/\/$/, '') === '/salidas' ? <Salidas /> : <HomePage />;
}
