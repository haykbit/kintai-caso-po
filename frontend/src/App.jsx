import { Fragment, useEffect, useMemo, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { buildModel, DOC_STATES, formatDate, parseCsv, readReference } from './domain.js';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const BASE_URL = import.meta.env.BASE_URL;
const DATA_FILES = [
  ['clientes', `${BASE_URL}datos/clientes.csv`],
  ['configuracion', `${BASE_URL}datos/configuracion_monitorizacion.csv`],
  ['documentos', `${BASE_URL}datos/documentos.csv`],
  ['leeme', `${BASE_URL}datos/LEEME.txt`],
  ['estado', `${BASE_URL}resultados/estado_clientes.csv`],
  ['cs', `${BASE_URL}resultados/lista_empresas_cs.csv`],
  ['legal', `${BASE_URL}resultados/seguimiento_legal.csv`],
];

function pillClass(state) {
  return `state-${state.toLowerCase().replaceAll(' ', '-').replaceAll('í', 'i')}`;
}

function StatePill({ state }) {
  return <Badge variant="outline" className={`state-pill ${pillClass(state)}`}><span aria-hidden="true" className="state-dot" />{state}</Badge>;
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
        states: parseCsv(raw.estado),
        csQueue: parseCsv(raw.cs),
        legalQueue: parseCsv(raw.legal),
      });
    }).catch((cause) => { if (active) setError(cause.message || 'No se pudieron cargar los datos.'); });
    return () => { active = false; };
  }, []);
  return { data, error };
}

function Summary({ clients }) {
  const states = ['Rojo', 'Amarillo', 'Verde', 'Revisión manual', 'No aplica', 'Fuera de alcance', 'Documentación pendiente de activación'];
  const counts = useMemo(() => Object.fromEntries(states.map((state) => [state, clients.filter((client) => client.estado_risk === state).length])), [clients]);
  return <section className="summary-strip" aria-label="Recuento por estado Risk">
    {states.map((state) => <div className="summary-count" key={state}><StatePill state={state} /><strong>{counts[state] ?? 0}</strong></div>)}
  </section>;
}

function HelpTooltip({ label, children }) {
  return <Tooltip>
    <TooltipTrigger asChild><Button type="button" variant="ghost" size="icon-xs" className="help-trigger" aria-label={label}><CircleHelp aria-hidden="true" /></Button></TooltipTrigger>
    <TooltipContent side="top" className="help-content">{children}</TooltipContent>
  </Tooltip>;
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
      <div className="detail-tags">
        <span className={client.estado_cliente === 'Legal collection' ? 'legal-chip' : 'neutral-chip'}>{client.estado_cliente}</span>
        {client.estado_cliente === 'Legal collection' && <HelpTooltip label="Ficha de Legal collection">La comunicación y cualquier reclamación corresponden a Legal. Esta ficha no forma parte de la cola de Customer Success.</HelpTooltip>}
        <span className="neutral-chip">{client.nivel_monitorizacion}</span>
      </div>
    </div>
    <div className="detail-issues">
      {client.posible_duplicado_cif === 'Sí' && <span className="detail-issue"><Badge variant="outline" className="issue-badge">Posible CIF duplicado</Badge><HelpTooltip label="Posible CIF duplicado">Fichas {client.fichas_mismo_cif || '—'}. Se mantienen separadas por company_id; no se fusionan hasta confirmar la identidad con Risk.</HelpTooltip></span>}
      {client.incidencia_fecha_base && <span className="detail-issue"><Badge variant="outline" className="issue-badge">Incidencia de fecha base</Badge><HelpTooltip label="Incidencia de fecha base">{client.incidencia_fecha_base} La incidencia se conserva según el CSV de salida y requiere revisión.</HelpTooltip></span>}
    </div>
    <div className="profile-facts">
      <div><span>Responsable</span><b>{client.owner_monitorizacion || 'Sin asignar'}</b></div>
      <div><span>Primer anticipo</span><b>{client.fecha_primer_anticipo || 'No consta'}</b></div>
      <div><span>SII</span><b>{client.sii}</b></div>
      <div><span>Estado Risk</span><b><StatePill state={client.estado_risk} /></b></div>
    </div>
    <section className="action-section">
      <h3>{client.actionSource === 'Legal' ? 'Acción de Legal' : 'Próxima acción'}</h3>
      {client.proxima_accion ? <ActionLines value={client.proxima_accion} /> : <p className="no-action">No tiene una acción asignada en este corte.</p>}
      {client.documentos_pendientes_revision && <p className="operation-guidance"><strong>En espera:</strong> Operaciones debe revisar estas subidas; Customer Success no vuelve a pedirlas mientras estén pendientes.</p>}
      {client.documentos_rechazados && client.estado_cliente !== 'Legal collection' && <p className="operation-guidance"><strong>Rechazos:</strong> Customer Success solicita la corrección solo después de la confirmación de Operaciones.</p>}
      {client.documentos_rechazados && client.estado_cliente === 'Legal collection' && <p className="operation-guidance"><strong>Rechazos:</strong> la comunicación y gestión corresponden a Legal.</p>}
    </section>
    {(client.documentos_pendientes_revision || client.documentos_rechazados) && <div className="review-lists">
      {client.documentos_pendientes_revision && <section><h4>Pendientes de revisión</h4><p>{client.documentos_pendientes_revision}</p></section>}
      {client.documentos_rechazados && <section><h4>Rechazados</h4><p>{client.documentos_rechazados}</p></section>}
    </div>}
    {client.notas && <details className="client-notes"><summary>Nota de la ficha</summary><p>{client.notas}</p></details>}
    <div className="documents-title"><h3>Configuración y documentos</h3><p>Solo los documentos validados entran en el cálculo.</p></div>
    <div className="document-grid">{client.documents.map((item) => <DocumentCard key={item.key} item={item} />)}</div>
  </div>;
}

function ActionLines({ value }) {
  return <ul className="action-lines">{value.split(/(?<=\.)\s+/).filter(Boolean).map((part, index) => <li key={`${part}-${index}`}>{part}</li>)}</ul>;
}

function FilterSelect({ label, value, options, onChange }) {
  return <label className="filter-control"><span>{label}</span><NativeSelect value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
    <NativeSelectOption value="">Todos</NativeSelectOption>{options.map((option) => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
  </NativeSelect></label>;
}

const STATUS_ORDER = { Rojo: 0, 'Revisión manual': 1, Amarillo: 2, Verde: 3, 'No aplica': 4, 'Fuera de alcance': 5, 'Documentación pendiente de activación': 6 };

function ClientTable({ clients, csIds, legalIds }) {
  const [query, setQuery] = useState('');
  const [docFilter, setDocFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [duplicateFilter, setDuplicateFilter] = useState('');
  const [view, setView] = useState('cartera');
  const [sort, setSort] = useState({ key: 'estado_risk', direction: 'asc' });
  const [expanded, setExpanded] = useState(new Set());
  const viewClients = useMemo(() => view === 'cs'
    ? clients.filter((client) => csIds.has(client.company_id))
    : view === 'legal' ? clients.filter((client) => legalIds.has(client.company_id)) : clients, [clients, csIds, legalIds, view]);
  const owners = [...new Set(clients.map((client) => client.owner_monitorizacion).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const riskStates = [...new Set(clients.map((client) => client.estado_risk))].sort((a, b) => (STATUS_ORDER[a] ?? 9) - (STATUS_ORDER[b] ?? 9));
  const clientStates = [...new Set(clients.map((client) => client.estado_cliente))].sort((a, b) => a.localeCompare(b, 'es'));
  const levels = [...new Set(clients.map((client) => client.nivel_monitorizacion))].sort((a, b) => a.localeCompare(b, 'es'));
  const filtered = viewClients.filter((client) => {
    const search = [client.company_id, client.nombre, client.cif, client.owner_monitorizacion, client.estado_risk, client.estado_cliente,
      client.motivo, client.proxima_accion, client.documentos_vencidos, client.documentos_pendientes_revision, client.documentos_rechazados].join(' ').toLocaleLowerCase('es');
    return (!query || search.includes(query.toLocaleLowerCase('es')))
      && (!docFilter || client.documents.some((item) => item.state === docFilter))
      && (!clientFilter || client.estado_cliente === clientFilter)
      && (!riskFilter || client.estado_risk === riskFilter)
      && (!levelFilter || client.nivel_monitorizacion === levelFilter)
      && (!ownerFilter || client.owner_monitorizacion === ownerFilter)
      && (!duplicateFilter || (duplicateFilter === 'Sí' ? client.posible_duplicado_cif === 'Sí' : client.posible_duplicado_cif !== 'Sí'));
  }).sort((a, b) => {
    let result = sort.key === 'estado_risk'
      ? (STATUS_ORDER[a.estado_risk] ?? 9) - (STATUS_ORDER[b.estado_risk] ?? 9)
      : String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), 'es', { numeric: true, sensitivity: 'base' });
    if (result === 0) result = a.nombre.localeCompare(b.nombre, 'es');
    return sort.direction === 'asc' ? result : -result;
  });
  const toggleSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  const toggleExpanded = (id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const reset = () => { setQuery(''); setDocFilter(''); setClientFilter(''); setRiskFilter(''); setLevelFilter(''); setOwnerFilter(''); setDuplicateFilter(''); };
  const tabTitle = view === 'cs' ? 'Customer Success' : view === 'legal' ? 'Legal' : 'Cartera';
  const countForView = view === 'cs' ? csIds.size : view === 'legal' ? legalIds.size : clients.length;
  const SortButton = ({ label, field }) => <TableHead><Button type="button" variant="ghost" size="sm" className="sort-button" onClick={() => toggleSort(field)} aria-label={`Ordenar por ${label}`}>{label}{sort.key === field ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ''}</Button></TableHead>;

  return <Tabs value={view} onValueChange={setView} className="directory common-view">
    <div className="directory-heading">
      <div><h2>{tabTitle}</h2><p>{filtered.length.toLocaleString('es-ES')} de {countForView.toLocaleString('es-ES')} fichas</p></div>
      <TabsList variant="line" aria-label="Vistas de clientes" className="view-tabs">
        <TabsTrigger value="cartera">Cartera <span>{clients.length.toLocaleString('es-ES')}</span></TabsTrigger>
        <TabsTrigger value="cs">Customer Success <span>{csIds.size}</span></TabsTrigger>
        <TabsTrigger value="legal">Legal <span>{legalIds.size}</span></TabsTrigger>
      </TabsList>
    </div>
    <div className="filters">
      <label className="search-control"><span>Buscar</span><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Empresa, CIF, ID, motivo o acción" /></label>
      <FilterSelect label="Estado Risk" value={riskFilter} options={riskStates} onChange={setRiskFilter} />
      <FilterSelect label="Estado documental" value={docFilter} options={DOC_STATES} onChange={setDocFilter} />
      <FilterSelect label="Estado de cliente" value={clientFilter} options={clientStates} onChange={setClientFilter} />
      <FilterSelect label="Monitorización" value={levelFilter} options={levels} onChange={setLevelFilter} />
      <FilterSelect label="Responsable" value={ownerFilter} options={owners} onChange={setOwnerFilter} />
      <FilterSelect label="CIF duplicado" value={duplicateFilter} options={['Sí', 'No']} onChange={setDuplicateFilter} />
      <Button type="button" variant="outline" size="sm" className="clear-filters" onClick={reset}>Limpiar filtros</Button>
    </div>
      <TabsContent value={view} className="view-content">
        <div className="table-wrap">
          <Table className="client-table">
            <TableHeader><TableRow>
              <SortButton label="Empresa" field="nombre" />
              <SortButton label="Estado Risk" field="estado_risk" />
              <TableHead>Incidencias</TableHead>
              <SortButton label="Estado de cliente" field="estado_cliente" />
              <SortButton label="Monitorización" field="nivel_monitorizacion" />
              <SortButton label="Responsable" field="owner_monitorizacion" />
              <SortButton label="Próxima acción" field="proxima_accion" />
              <TableHead className="expand-column"><span className="sr-only">Detalle</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>{filtered.map((client) => {
              const isOpen = expanded.has(client.company_id);
              return <Fragment key={client.company_id}>
                <TableRow className={client.estado_cliente === 'Legal collection' ? 'legal-row' : ''}>
                  <TableCell><div className="company-cell"><Button type="button" variant="outline" size="icon-sm" className="expand-button" aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ficha de ${client.nombre}`} aria-expanded={isOpen} onClick={() => toggleExpanded(client.company_id)}>{isOpen ? '−' : '+'}</Button><div><strong>{client.nombre}</strong><small>{client.cif} · {client.company_id}</small></div></div></TableCell>
                  <TableCell><div className="status-reason"><StatePill state={client.estado_risk} /><small title={client.motivo}>{client.motivo || '—'}</small></div></TableCell>
                  <TableCell><RowIssues client={client} /></TableCell>
                  <TableCell>{client.estado_cliente === 'Legal collection' ? <span className="legal-chip">Legal collection</span> : client.estado_cliente}</TableCell>
                  <TableCell>{client.nivel_monitorizacion}</TableCell>
                  <TableCell>{client.owner_monitorizacion || <span className="dim">Sin asignar</span>}</TableCell>
                  <TableCell className="action-cell">{client.proxima_accion ? <><Badge variant="outline" className={`action-source action-${client.actionSource === 'Legal' ? 'legal' : 'cs'}`}>{client.actionSource}</Badge><ActionLines value={client.proxima_accion} /></> : <span className="no-action-inline">Sin acción asignada en este corte</span>}</TableCell>
                  <TableCell className="expand-cell"><Button type="button" variant="outline" size="sm" className="row-open" aria-expanded={isOpen} onClick={() => toggleExpanded(client.company_id)}>{isOpen ? 'Cerrar' : 'Detalle'}</Button></TableCell>
                </TableRow>
                {isOpen && <TableRow className="detail-row"><TableCell colSpan={8}><ClientDetail client={client} /></TableCell></TableRow>}
              </Fragment>;
            })}</TableBody>
          </Table>
          {filtered.length === 0 && <div className="empty-results"><strong>No hay coincidencias</strong><span>Prueba a quitar algún filtro o buscar por CIF.</span></div>}
        </div>
      </TabsContent>
  </Tabs>;
}

function RowIssues({ client }) {
  return <div className="row-issues">
    {client.posible_duplicado_cif === 'Sí' && <span className="row-issue"><Badge variant="outline" className="issue-badge">Posible duplicado</Badge><HelpTooltip label="CIF posiblemente duplicado">Fichas {client.fichas_mismo_cif || '—'}. Se conservan por separado y los totales son por ficha.</HelpTooltip></span>}
    {client.incidencia_fecha_base && <span className="row-issue"><Badge variant="outline" className="issue-badge issue-date">Fecha base</Badge><HelpTooltip label="Incidencia de fecha futura">{client.incidencia_fecha_base}</HelpTooltip></span>}
    {client.estado_cliente === 'Legal collection' && <span className="row-issue"><Badge variant="outline" className="issue-badge issue-legal">Legal</Badge><HelpTooltip label="Ficha en Legal collection">La comunicación y la gestión corresponden a Legal; queda fuera de Customer Success.</HelpTooltip></span>}
  </div>;
}

function HomePage() {
  const { data, error } = useProjectData();
  const clients = useMemo(() => {
    if (!data) return [];
    const documentModels = buildModel(data.clients, data.configs, data.documents, data.reference.date);
    const statesById = new Map(data.states.map((row) => [row.company_id, row]));
    const csById = new Map(data.csQueue.map((row) => [row.company_id, row]));
    const legalById = new Map(data.legalQueue.map((row) => [row.company_id, row]));
    return documentModels.map((client) => {
      const state = statesById.get(client.company_id) ?? {};
      const cs = csById.get(client.company_id);
      const legal = legalById.get(client.company_id);
      const action = legal ?? cs;
      return {
        ...client,
        ...state,
        calculationState: state.estado_risk || 'Revisión manual',
        owner_monitorizacion: state.responsable || client.owner_monitorizacion,
        documentos_pendientes_revision: state.documentos_pendientes_revision || action?.documentos_pendientes_revision || '',
        documentos_rechazados: state.documentos_rechazados || action?.documentos_rechazados || '',
        incidencia_fecha_base: state.incidencia_fecha_base || action?.incidencia_fecha_base || '',
        posible_duplicado_cif: state.posible_duplicado_cif || action?.posible_duplicado_cif || 'No',
        fichas_mismo_cif: state.fichas_mismo_cif || action?.fichas_mismo_cif || '',
        proxima_accion: action?.proxima_accion || '',
        actionSource: legal ? 'Legal' : cs ? 'Customer Success' : '',
      };
    });
  }, [data]);
  const csIds = useMemo(() => new Set(data?.csQueue.map((row) => row.company_id) ?? []), [data]);
  const legalIds = useMemo(() => new Set(data?.legalQueue.map((row) => row.company_id) ?? []), [data]);

  if (error) return <main className="fatal-error"><h1>No se pudieron cargar los CSV</h1><p>{error}</p><p>Comprueba que los archivos de datos estén disponibles junto al frontend.</p></main>;
  if (!data) return <main className="loading-screen"><div className="loading-mark">K</div><p>Leyendo los datos locales…</p></main>;

  return <TooltipProvider delayDuration={250}><main className="app-shell">
    <header className="masthead">
      <a className="brand" href="#inicio" aria-label="Kintai, inicio"><span className="brand-mark">K</span><span>Kintai <i>/</i> Operaciones</span></a>
    </header>
    <section className="intro" id="inicio">
      <div className="intro-copy"><div className="section-kicker">Monitorización documental</div><h1>Cartera</h1><p>Estados Risk y próxima acción por ficha. Abre una fila para consultar su configuración y el historial de documentos.</p></div>
      <div className="cutoff"><span>Fecha de referencia · export</span><strong>{formatDate(data.reference.date)}</strong><small>datos/LEEME.txt · corte a las 06:00</small></div>
    </section>
    <div className="scope-line"><span>{clients.length.toLocaleString('es-ES')} fichas</span><span className="scope-divider" /><span>Estados de la salida Risk v1.2</span><span className="scope-divider" /><span>Corte {formatDate(data.reference.date)}</span></div>
    <Summary clients={clients} />
    <ClientTable clients={clients} csIds={csIds} legalIds={legalIds} />
  </main></TooltipProvider>;
}

export default function App() {
  useEffect(() => {
    const appPath = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
    if (window.location.pathname !== appPath) window.history.replaceState(null, '', appPath);
  }, []);
  return <HomePage />;
}
