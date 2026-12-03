import { Fragment, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, CircleHelp, ChevronDown, ChevronRight } from 'lucide-react';
import { parseCsv } from './domain.js';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import './salidas.css';

const OUTPUTS = [
  ['inventario', '/estado_clientes.csv'],
  ['cs', '/cola_cs.csv'],
  ['legal', '/seguimiento_legal.csv'],
];

function useOutputData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all(OUTPUTS.map(async ([key, path]) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`No se pudo leer ${path} (${response.status}).`);
      return [key, parseCsv(await response.text())];
    })).then((entries) => {
      if (active) setData(Object.fromEntries(entries));
    }).catch((cause) => {
      if (active) setError(cause.message || 'No se pudieron cargar las salidas locales.');
    });
    return () => { active = false; };
  }, []);

  return { data, error };
}

function Help({ children, label = 'Información' }) {
  return <Tooltip>
    <TooltipTrigger asChild><button type="button" className="salida-help" aria-label={label}><CircleHelp size={15} /></button></TooltipTrigger>
    <TooltipContent side="top" className="salida-tooltip">{children}</TooltipContent>
  </Tooltip>;
}

function Status({ value }) {
  const normalized = (value || '').toLocaleLowerCase('es');
  let tone = 'neutral';
  if (['rojo', 'vencido', 'nunca enviado', 'rechazado'].includes(normalized)) tone = 'red';
  else if (['amarillo', 'vence pronto', 'pendiente de revisión'].includes(normalized)) tone = 'yellow';
  else if (['verde', 'al día', 'validado'].includes(normalized)) tone = 'green';
  else if (normalized === 'revisión manual') tone = 'blue';
  return <Badge variant="outline" className={`salida-status salida-status-${tone}`}>{value || 'Sin dato'}</Badge>;
}

function Lines({ value, empty = 'Ninguno' }) {
  if (!value) return <span className="salida-empty-value">{empty}</span>;
  return <ul className="salida-lines">{value.split(';').map((part) => part.trim()).filter(Boolean).map((part, index) => <li key={`${part}-${index}`}>{part}</li>)}</ul>;
}

function DuplicateNote({ row }) {
  if (row.posible_duplicado_cif !== 'Sí') return null;
  return <div className="salida-issue salida-duplicate"><strong>Posible CIF duplicado</strong><span>Fichas {row.fichas_mismo_cif || '—'} · se conservan separadas; los datos son por ficha.</span></div>;
}

function IncidentNote({ value }) {
  if (!value) return null;
  return <div className="salida-issue salida-incident"><strong>Incidencia de fecha base</strong><span>{value}</span><small>La salida la conserva para revisión; no se ha recalculado aquí.</small></div>;
}

function RowFlags({ row }) {
  return <div className="salida-row-flags">
    {row.posible_duplicado_cif === 'Sí' && <span className="salida-flag salida-flag-duplicate">Posible duplicado <Help label="Posible CIF duplicado">Fichas {row.fichas_mismo_cif || '—'}; se mantienen separadas y sus datos no se fusionan.</Help></span>}
    {row.incidencia_fecha_base && <span className="salida-flag salida-flag-incident">Incidencia de fecha <Help label="Incidencia de fecha base">{row.incidencia_fecha_base}</Help></span>}
    {!row.incidencia_fecha_base && row.posible_duplicado_cif !== 'Sí' && <span className="salida-empty-value">—</span>}
  </div>;
}

function Detail({ row, csRow, legalRow }) {
  return <div className="salida-detail">
    <div className="salida-detail-heading"><h3>Detalle de ficha</h3><span>company_id {row.company_id}</span></div>
    <div className="salida-detail-grid">
      <section><h4>Datos de la ficha</h4><dl>
        <div><dt>Empresa</dt><dd>{row.nombre || '—'}</dd></div>
        <div><dt>CIF</dt><dd>{row.cif || '—'}</dd></div>
        <div><dt>Estado de cliente</dt><dd>{row.estado_cliente || '—'}</dd></div>
        <div><dt>Monitorización</dt><dd>{row.nivel_monitorizacion || '—'}</dd></div>
        <div><dt>Responsable</dt><dd>{row.responsable || 'Sin asignar'}</dd></div>
        <div><dt>Referencia</dt><dd>{row.fecha_referencia || '—'}</dd></div>
      </dl></section>
      <section className="salida-detail-reason"><h4>Motivo del estado</h4><p>{row.motivo || 'La salida no incluye un motivo para esta ficha.'}</p></section>
    </div>
    <div className="salida-detail-grid salida-detail-operational">
      <section><h4>Documentos vencidos</h4><Lines value={row.documentos_vencidos} empty="Ninguno en la salida" /></section>
      <section><h4>Documentos próximos</h4><Lines value={row.documentos_proximos} empty="Ninguno en la salida" /></section>
      <section><h4>Pendientes de revisión</h4><Lines value={row.documentos_pendientes_revision} /></section>
      <section><h4>Rechazados</h4><Lines value={row.documentos_rechazados} /></section>
    </div>
    <div className="salida-issues">
      <DuplicateNote row={row} />
      <IncidentNote value={row.incidencia_fecha_base} />
    </div>
    {(csRow || legalRow) && <section className={`salida-linked ${legalRow ? 'salida-linked-legal' : ''}`}>
      <h4>{legalRow ? 'Seguimiento separado de Legal' : 'Fila relacionada de Customer Success'}</h4>
      <p>{legalRow ? 'Esta ficha pertenece a Legal collection. La vista de seguimiento es para análisis de Legal; no habilita contacto de Customer Success.' : csRow.proxima_accion}</p>
    </section>}
  </div>;
}

function Filter({ label, value, options, onChange }) {
  return <label className="salida-filter"><span>{label}</span><NativeSelect value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
    <NativeSelectOption value="">Todos</NativeSelectOption>
    {options.map((option) => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
  </NativeSelect></label>;
}

function SortHead({ label, sort, onSort, className = '' }) {
  const current = sort.key === label.key;
  const Icon = !current ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return <TableHead className={className}><button type="button" className="salida-sort" onClick={() => onSort(label.key)} aria-label={`Ordenar por ${label.text}`}>
    <span>{label.text}</span><Icon size={13} aria-hidden="true" />
  </button></TableHead>;
}

function sortRows(rows, sort) {
  return [...rows].sort((a, b) => {
    const result = String(a[sort.key] || '').localeCompare(String(b[sort.key] || ''), 'es', { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? result : -result;
  });
}

function InventoryTable({ rows, csById, legalById }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ estado_risk: '', estado_cliente: '', nivel_monitorizacion: '', responsable: '', duplicado: '' });
  const [sort, setSort] = useState({ key: 'nombre', direction: 'asc' });
  const [expanded, setExpanded] = useState(new Set());
  const options = useMemo(() => ({
    estado_risk: unique(rows, 'estado_risk'), estado_cliente: unique(rows, 'estado_cliente'),
    nivel_monitorizacion: unique(rows, 'nivel_monitorizacion'), responsable: unique(rows, 'responsable'),
    duplicado: ['Posible duplicado', 'Sin duplicado'],
  }), [rows]);
  const filtered = sortRows(rows.filter((row) => {
    const searchable = [row.company_id, row.nombre, row.cif, row.estado_risk, row.estado_cliente, row.nivel_monitorizacion,
      row.responsable, row.motivo, row.documentos_vencidos, row.documentos_proximos].join(' ').toLocaleLowerCase('es');
    const duplicateMatches = !filters.duplicado || (filters.duplicado === 'Posible duplicado' ? row.posible_duplicado_cif === 'Sí' : row.posible_duplicado_cif !== 'Sí');
    return (!query || searchable.includes(query.toLocaleLowerCase('es')))
      && (!filters.estado_risk || row.estado_risk === filters.estado_risk)
      && (!filters.estado_cliente || row.estado_cliente === filters.estado_cliente)
      && (!filters.nivel_monitorizacion || row.nivel_monitorizacion === filters.nivel_monitorizacion)
      && (!filters.responsable || row.responsable === filters.responsable)
      && duplicateMatches;
  }), sort);
  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const updateSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  const toggle = (id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  return <>
    <Controls query={query} setQuery={setQuery} filters={filters} updateFilter={updateFilter} options={options} total={rows.length} shown={filtered.length} inventory searchId="inventario-search" />
    <div className="salida-table-scroll"><Table className="salida-table salida-inventory-table">
      <TableHeader><TableRow>
        <SortHead label={{ key: 'nombre', text: 'Empresa' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'estado_risk', text: 'Estado Risk' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'estado_cliente', text: 'Estado de cliente' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'nivel_monitorizacion', text: 'Monitorización' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'responsable', text: 'Responsable' }} sort={sort} onSort={updateSort} />
        <TableHead>Incidencias</TableHead>
        <TableHead>Documentos vencidos</TableHead><TableHead className="salida-expand-head">Detalle</TableHead>
      </TableRow></TableHeader>
      <TableBody>{filtered.map((row) => {
        const id = row.company_id;
        const isOpen = expanded.has(id);
        const legalRow = legalById.get(id);
        const csRow = csById.get(id);
        return <Fragment key={id}>
          <TableRow className={row.estado_cliente === 'Legal collection' ? 'salida-legal-row' : ''}>
            <TableCell><div className="salida-company"><button type="button" className="salida-expand" onClick={() => toggle(id)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ficha ${row.nombre}`}>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button><span><strong>{row.nombre}</strong><small>{row.cif} · {id}</small></span></div></TableCell>
            <TableCell><Status value={row.estado_risk} /></TableCell>
            <TableCell>{row.estado_cliente === 'Legal collection' ? <Badge variant="outline" className="salida-legal-badge">Legal collection</Badge> : row.estado_cliente}</TableCell>
            <TableCell>{row.nivel_monitorizacion}</TableCell>
            <TableCell>{row.responsable || <span className="salida-empty-value">Sin asignar</span>}</TableCell>
            <TableCell><RowFlags row={row} /></TableCell>
            <TableCell className="salida-document-cell">{row.documentos_vencidos || '—'}</TableCell>
            <TableCell><button type="button" className="salida-detail-toggle" onClick={() => toggle(id)}>{isOpen ? 'Cerrar' : 'Ver'}</button></TableCell>
          </TableRow>
          {isOpen && <TableRow className="salida-expanded-row"><TableCell colSpan={8}><Detail row={row} csRow={csRow} legalRow={legalRow} /></TableCell></TableRow>}
        </Fragment>;
      })}</TableBody>
    </Table></div>
    {filtered.length === 0 && <EmptyResults />}
  </>;
}

function unique(rows, field) {
  return [...new Set(rows.map((row) => row[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

function Controls({ query, setQuery, filters, updateFilter, options, total, shown, inventory = false, searchId }) {
  return <div className="salida-controls">
    <div className="salida-search-wrap"><label htmlFor={searchId}>Buscar</label><Input id={searchId} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Empresa, CIF, ID, documento…" /></div>
    {inventory ? <>
      <Filter label="Estado Risk" value={filters.estado_risk} options={options.estado_risk} onChange={(value) => updateFilter('estado_risk', value)} />
      <Filter label="Estado de cliente" value={filters.estado_cliente} options={options.estado_cliente} onChange={(value) => updateFilter('estado_cliente', value)} />
      <Filter label="Monitorización" value={filters.nivel_monitorizacion} options={options.nivel_monitorizacion} onChange={(value) => updateFilter('nivel_monitorizacion', value)} />
      <Filter label="Responsable" value={filters.responsable} options={options.responsable} onChange={(value) => updateFilter('responsable', value)} />
      <Filter label="CIF" value={filters.duplicado} options={options.duplicado} onChange={(value) => updateFilter('duplicado', value)} />
    </> : <>
      {options.estado_risk && <Filter label="Estado Risk" value={filters.estado_risk} options={options.estado_risk} onChange={(value) => updateFilter('estado_risk', value)} />}
      <Filter label="Responsable" value={filters.responsable} options={options.responsable} onChange={(value) => updateFilter('responsable', value)} />
      <Filter label="CIF" value={filters.duplicado} options={options.duplicado} onChange={(value) => updateFilter('duplicado', value)} />
    </>}
    <div className="salida-count" aria-live="polite">{shown.toLocaleString('es-ES')} de {total.toLocaleString('es-ES')} filas</div>
  </div>;
}

function QueueTable({ rows, kind }) {
  const isLegal = kind === 'legal';
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ estado_risk: '', responsable: '', duplicado: '' });
  const [sort, setSort] = useState({ key: isLegal ? 'estado_risk' : 'responsable', direction: 'asc' });
  const [expanded, setExpanded] = useState(new Set());
  const options = useMemo(() => ({
    ...(isLegal ? { estado_risk: unique(rows, 'estado_risk') } : {}),
    responsable: unique(rows, 'responsable'), duplicado: ['Posible duplicado', 'Sin duplicado'],
  }), [rows, isLegal]);
  const filtered = sortRows(rows.filter((row) => {
    const searchable = [row.company_id, row.empresa, row.cif, row.responsable, row.estado_risk, row.documentos_vencidos,
      row.motivo, row.proxima_accion, row.incidencia_fecha_base].join(' ').toLocaleLowerCase('es');
    const duplicateMatches = !filters.duplicado || (filters.duplicado === 'Posible duplicado' ? row.posible_duplicado_cif === 'Sí' : row.posible_duplicado_cif !== 'Sí');
    return (!query || searchable.includes(query.toLocaleLowerCase('es')))
      && (!filters.estado_risk || row.estado_risk === filters.estado_risk)
      && (!filters.responsable || row.responsable === filters.responsable) && duplicateMatches;
  }), sort);
  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const updateSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  const toggle = (id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  return <>
    <Controls query={query} setQuery={setQuery} filters={filters} updateFilter={updateFilter} options={options} total={rows.length} shown={filtered.length} searchId={`${kind}-search`} />
    <div className="salida-table-scroll"><Table className="salida-table salida-queue-table">
      <TableHeader><TableRow>
        <SortHead label={{ key: 'empresa', text: 'Empresa' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'responsable', text: 'Responsable' }} sort={sort} onSort={updateSort} />
        {isLegal && <SortHead label={{ key: 'estado_risk', text: 'Estado Risk' }} sort={sort} onSort={updateSort} />}
        <SortHead label={{ key: 'cif', text: 'CIF' }} sort={sort} onSort={updateSort} />
        <TableHead>Incidencias</TableHead>
        <SortHead label={{ key: 'documentos_vencidos', text: 'Documentos vencidos' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'proxima_accion', text: 'Próxima acción' }} sort={sort} onSort={updateSort} />
        <SortHead label={{ key: 'fecha_referencia', text: 'Referencia' }} sort={sort} onSort={updateSort} />
        <TableHead>Detalle</TableHead>
      </TableRow></TableHeader>
      <TableBody>{filtered.map((row) => {
        const isOpen = expanded.has(row.company_id);
        return <Fragment key={row.company_id}><TableRow className={isLegal ? 'salida-legal-row' : ''}>
        <TableCell><div className="salida-company salida-company-no-expand"><span><strong>{row.empresa}</strong><small>company_id {row.company_id}</small></span></div></TableCell>
        <TableCell>{row.responsable || <span className="salida-empty-value">Sin asignar</span>}</TableCell>
        {isLegal && <TableCell><Status value={row.estado_risk} /></TableCell>}
        <TableCell>{row.cif}</TableCell>
        <TableCell><RowFlags row={row} /></TableCell>
        <TableCell className="salida-document-cell"><Lines value={row.documentos_vencidos} empty="Ninguno indicado" /></TableCell>
        <TableCell className="salida-action-cell">{row.proxima_accion || '—'}</TableCell>
        <TableCell className="salida-date-cell">{row.fecha_referencia || '—'}</TableCell>
        <TableCell><button type="button" className="salida-detail-toggle" aria-expanded={isOpen} aria-label={`${isOpen ? 'Cerrar' : 'Ver'} detalle de ${row.empresa}`} onClick={() => toggle(row.company_id)}>{isOpen ? 'Cerrar' : 'Ver'}</button></TableCell>
      </TableRow>{isOpen && <TableRow className="salida-expanded-row"><TableCell colSpan={isLegal ? 9 : 8}><QueueDetail row={row} kind={kind} /></TableCell></TableRow>}</Fragment>;
      })}</TableBody>
    </Table></div>
    {filtered.length === 0 && <EmptyResults />}
  </>;
}

function QueueDetail({ row, kind }) {
  const isLegal = kind === 'legal';
  return <div className="salida-detail salida-queue-detail">
    <div className="salida-detail-heading"><h3>{isLegal ? 'Detalle de seguimiento Legal' : 'Detalle de la fila de Customer Success'}</h3><span>company_id {row.company_id}</span></div>
    <div className="salida-detail-grid salida-queue-detail-grid">
      <section><h4>Motivo</h4><p>{row.motivo || 'La salida no incluye un motivo para esta ficha.'}</p></section>
      <section><h4>Próxima acción</h4><p>{row.proxima_accion || '—'}</p></section>
      <section><h4>Documentos pendientes de revisión</h4><Lines value={row.documentos_pendientes_revision} /></section>
      <section><h4>Documentos rechazados</h4><Lines value={row.documentos_rechazados} /></section>
    </div>
    <div className="salida-issues"><DuplicateNote row={row} /><IncidentNote value={row.incidencia_fecha_base} /></div>
    {isLegal && <div className="salida-linked salida-linked-legal"><h4>Uso de esta vista</h4><p>Seguimiento separado de Legal. No indica que Customer Success pueda contactar a esta ficha.</p></div>}
  </div>;
}

function EmptyResults() {
  return <div className="salida-empty"><strong>Sin coincidencias</strong><span>Prueba a cambiar la búsqueda o los filtros.</span></div>;
}

function SalidaPanel({ title, file, count, children, note }) {
  return <section className="salida-panel">
    <div className="salida-panel-heading"><div><h2>{title}</h2><p>{note}</p></div><div className="salida-source"><strong>{count.toLocaleString('es-ES')} filas</strong><code>{file}</code></div></div>
    {children}
  </section>;
}

export default function Salidas() {
  const { data, error } = useOutputData();
  if (error) return <main className="salida-error"><h1>No se pudieron cargar las salidas</h1><p>{error}</p><a href="/">Volver a la portada</a></main>;
  if (!data) return <main className="salida-loading">Leyendo los CSV de salida…</main>;

  const csById = new Map(data.cs.map((row) => [row.company_id, row]));
  const legalById = new Map(data.legal.map((row) => [row.company_id, row]));
  const duplicateCount = data.inventario.filter((row) => row.posible_duplicado_cif === 'Sí').length;
  const futureIncidents = data.inventario.filter((row) => Boolean(row.incidencia_fecha_base));

  return <TooltipProvider delayDuration={250}><main className="salidas-shell">
    <header className="salidas-masthead">
      <a className="salidas-brand" href="/" aria-label="Volver a la portada"><span className="salidas-brand-mark">K</span><span>Kintai <i>/</i> Operaciones</span></a>
      <nav aria-label="Navegación principal"><a href="/">Estado de la cartera</a><a href="/salidas" aria-current="page">Salidas CSV</a></nav>
      <span className="salidas-local"><span />Archivos locales · solo lectura</span>
    </header>
    <section className="salidas-intro">
      <div><div className="salidas-kicker">Explorador de resultados</div><h1>Salidas operativas</h1><p>Consulta las filas generadas por el análisis. Los estados y motivos se muestran tal como aparecen en los CSV.</p></div>
      <div className="salidas-legend" aria-label="Leyenda de estados"><span><Status value="Vencido" /></span><span><Status value="Vence pronto" /></span><span><Status value="Al día" /></span><span><Status value="No aplica" /></span></div>
    </section>
    {(duplicateCount > 0 || futureIncidents.length > 0) && <div className="salidas-notes">
      {duplicateCount > 0 && <div><strong>{duplicateCount} fichas con posible CIF duplicado.</strong> Se mantienen separadas; los recuentos son por ficha, no representan empresas distintas. <Help label="Sobre CIF duplicados">Cruce según company_id. El análisis identifica los grupos de CIF y no fusiona fichas hasta confirmar identidad con Risk.</Help></div>}
      {futureIncidents.length > 0 && <div><strong>{futureIncidents.length} incidencia de fecha base.</strong> Se muestra el motivo que figura en la salida; esta página no recalcula su estado. <Help label="Sobre la incidencia de fecha">La fecha base futura requiere revisión y no se usa aquí para declarar la ficha al día.</Help></div>}
    </div>}
    <Tabs defaultValue="inventario" className="salidas-tabs">
      <TabsList variant="line" className="salidas-tab-list" aria-label="Seleccionar vista de salida">
        <TabsTrigger value="inventario">Inventario general <span>{data.inventario.length.toLocaleString('es-ES')}</span></TabsTrigger>
        <TabsTrigger value="cs">Customer Success <span>{data.cs.length}</span></TabsTrigger>
        <TabsTrigger value="legal">Seguimiento Legal <span>{data.legal.length}</span></TabsTrigger>
      </TabsList>
      <TabsContent value="inventario">
        <SalidaPanel title="Inventario general" file="estado_clientes.csv" count={data.inventario.length} note="Una fila por ficha. El estado Risk y su motivo proceden de la salida generada.">
          <InventoryTable rows={data.inventario} csById={csById} legalById={legalById} />
        </SalidaPanel>
      </TabsContent>
      <TabsContent value="cs">
        <SalidaPanel title="Cola de Customer Success" file="cola_cs.csv" count={data.cs.length} note="Solo fichas vencidas elegibles para Customer Success, según la salida generada.">
          <QueueTable rows={data.cs} kind="cs" />
        </SalidaPanel>
      </TabsContent>
      <TabsContent value="legal">
        <div className="salida-legal-notice"><strong>Seguimiento separado de Legal · {data.legal.length} fichas</strong><span>Esta vista es para seguimiento de Legal. No forma parte de la cola de Customer Success y no implica que CS pueda contactar a estos clientes.</span></div>
        <SalidaPanel title="Seguimiento Legal" file="seguimiento_legal.csv" count={data.legal.length} note="Fichas en Legal collection; se mantienen en una vista propia y separada.">
          <QueueTable rows={data.legal} kind="legal" />
        </SalidaPanel>
      </TabsContent>
    </Tabs>
    <footer className="salidas-footer"><span>Explorador local · referencia {data.inventario[0]?.fecha_referencia || '—'}</span><span>Consulta de análisis · no contacta clientes</span></footer>
  </main></TooltipProvider>;
}
