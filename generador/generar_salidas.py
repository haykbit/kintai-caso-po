#!/usr/bin/env python3
"""Genera las salidas locales por ficha desde los CSV originales, sin modificarlos."""

from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "datos"
RESULTS = ROOT / "resultados"
REFERENCE_PATTERN = re.compile(r"generado el\s+(\d{4}-\d{2}-\d{2})", re.I)

DOC_TYPES = [
    {"key": "facturas", "label": "Facturas", "slugs": ("invoice",), "base": "period_start_date"},
    {"key": "certificados", "label": "Certificados", "slugs": ("social_security", "tax_authorities"), "base": "period_start_date", "certificates": True},
    {"key": "libro_diario", "label": "Libro diario", "slugs": ("general_ledger",), "base": "period_start_date"},
    {"key": "cirbe", "label": "CIRBE", "slugs": ("cirbe",), "base": "period_end_date", "month_end": True},
    {"key": "impuestos", "label": "Impuestos · modelo 303", "slugs": ("form_303",), "base": "period_end_date", "month_end": True},
    {"key": "extractos", "label": "Extractos bancarios", "slugs": ("bank_statement",), "base": "created_at"},
]
DOC_TYPE_BY_KEY = {doc_type["key"]: doc_type for doc_type in DOC_TYPES}
SLUG_LABEL = {
    "invoice": "Facturas",
    "social_security": "Seguridad Social",
    "tax_authorities": "Hacienda",
    "general_ledger": "Libro diario",
    "cirbe": "CIRBE",
    "form_303": "Modelo 303",
    "bank_statement": "Extractos bancarios",
}


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def parse_date(value: str | None) -> date | None:
    if not value:
        return None
    value = value.strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            return date.fromisoformat(value)
        if re.fullmatch(r"\d{1,2}/\d{1,2}/\d{4}", value):
            return datetime.strptime(value, "%d/%m/%Y").date()
    except ValueError:
        return None
    return None


def date_text(value: date | None) -> str:
    return value.strftime("%d/%m/%Y") if value else ""


def normalize_cif(value: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", value.upper())


def month_end_after(base: date, months: int) -> date:
    month_index = base.year * 12 + base.month - 1 + months
    year, month_zero = divmod(month_index, 12)
    next_month = date(year + (month_zero + 1 == 12), (month_zero + 1) % 12 + 1, 1)
    return next_month - timedelta(days=1)


def due_date(doc_type: dict, base: date, frequency: int, margin: int) -> date:
    if doc_type.get("month_end"):
        return month_end_after(base, 2 if frequency == 30 else 4) + timedelta(days=margin)
    return base + timedelta(days=frequency + margin)


def read_reference() -> date:
    readme = (DATA / "LEEME.txt").read_text(encoding="utf-8-sig")
    match = REFERENCE_PATTERN.search(readme)
    if not match:
        raise ValueError("No se encontró la fecha de export en datos/LEEME.txt")
    return date.fromisoformat(match.group(1))


def uploaded_info(documents: list[dict[str, str]], allowed_slugs: tuple[str, ...], states: set[str]) -> list[str]:
    selected = [doc for doc in documents if doc["slug"] in allowed_slugs and doc["estado"] in states]
    selected.sort(key=lambda doc: (int(doc["document_id"]), doc["slug"]))
    return [f"{SLUG_LABEL.get(doc['slug'], doc['slug'])} #{doc['document_id']}" for doc in selected]


@dataclass
class DocumentResult:
    key: str
    label: str
    state: str
    reason: str
    due: date | None
    base: date | None
    selected: dict[str, dict[str, str]]
    base_by_slug: dict[str, date]
    missing_slugs: list[str]
    incidence: str = ""


def evaluate_document(doc_type: dict, config: dict[str, str] | None, uploads: list[dict[str, str]], reference: date) -> DocumentResult:
    label = doc_type["label"]
    if config is None:
        return DocumentResult(doc_type["key"], label, "Revisión manual", "Falta configuración de monitorización.", None, None, {}, {}, list(doc_type["slugs"]), "Falta configuración.")

    try:
        frequency = int(config["frecuencia_dias"])
        margin = int(config["margen_dias"] or 0)
    except (TypeError, ValueError):
        return DocumentResult(doc_type["key"], label, "Revisión manual", "La frecuencia o el margen no se puede interpretar.", None, None, {}, {}, list(doc_type["slugs"]), "Configuración no interpretable.")

    if frequency == 999:
        return DocumentResult(doc_type["key"], label, "No solicitado", "Frecuencia 999: no se solicita y no participa en el estado.", None, None, {}, {}, [])
    if frequency not in (30, 90):
        return DocumentResult(doc_type["key"], label, "Revisión manual", f"Frecuencia inesperada: {frequency} días.", None, None, {}, {}, list(doc_type["slugs"]), "Frecuencia inesperada.")

    selected: dict[str, dict[str, str]] = {}
    base_by_slug: dict[str, date] = {}
    bad_dates: list[str] = []
    missing_slugs: list[str] = []
    for slug in doc_type["slugs"]:
        valid = [doc for doc in uploads if doc["slug"] == slug and doc["estado"] == "validado"]
        dated = []
        for doc in valid:
            base = parse_date(doc.get(doc_type["base"], ""))
            if base is None:
                bad_dates.append(f"{SLUG_LABEL.get(slug, slug)} #{doc['document_id']} (fecha base ausente o inválida: {doc.get(doc_type['base'], '') or 'vacía'})")
            else:
                dated.append((base, doc))
        if dated:
            dated.sort(key=lambda entry: (entry[0], parse_date(entry[1].get("created_at", "")) or date.min, int(entry[1]["document_id"])), reverse=True)
            base_by_slug[slug], selected[slug] = dated[0]
        elif not valid:
            missing_slugs.append(slug)

    if bad_dates:
        incidence = "Fecha base ausente o inválida: " + "; ".join(bad_dates)
        return DocumentResult(doc_type["key"], label, "Revisión manual", incidence, None, None, selected, base_by_slug, missing_slugs, incidence)

    future_dates = [(slug, date_value, selected[slug]) for slug, date_value in base_by_slug.items() if date_value > reference]
    if future_dates:
        incidence = "; ".join(f"documento #{doc['document_id']} ({SLUG_LABEL[slug]}): base {date_text(date_value)} posterior a {date_text(reference)}" for slug, date_value, doc in future_dates)
        if doc_type.get("certificates") and missing_slugs:
            missing_labels = ", ".join(SLUG_LABEL[slug] for slug in missing_slugs)
            return DocumentResult(doc_type["key"], label, "Nunca enviado", f"Nunca hubo un documento validado de: {missing_labels}. Incidencia: {incidence}.", None, None, selected, base_by_slug, missing_slugs, incidence)
        return DocumentResult(doc_type["key"], label, "Revisión manual", incidence, None, min(base_by_slug.values()), selected, base_by_slug, [], incidence)

    if doc_type.get("certificates") and missing_slugs:
        missing_labels = ", ".join(SLUG_LABEL[slug] for slug in missing_slugs)
        return DocumentResult(doc_type["key"], label, "Nunca enviado", f"Nunca hubo un documento validado de: {missing_labels}.", None, None, selected, base_by_slug, missing_slugs)
    if not selected:
        return DocumentResult(doc_type["key"], label, "Nunca enviado", "Nunca hubo un documento validado.", None, None, selected, base_by_slug, list(doc_type["slugs"]))

    if len(selected) < len(doc_type["slugs"]):
        return DocumentResult(doc_type["key"], label, "Nunca enviado", "Nunca hubo un documento validado para todos los tipos requeridos.", None, None, selected, base_by_slug, missing_slugs)

    base = min(base_by_slug.values()) if doc_type.get("certificates") else next(iter(base_by_slug.values()))
    due = due_date(doc_type, base, frequency, margin)
    if due < reference:
        state = "Vencido"
        reason = f"Vencido: base {date_text(base)} + frecuencia {frequency} días + margen {margin} días = {date_text(due)}."
    elif due <= reference + timedelta(days=7):
        state = "Vence pronto"
        reason = f"Vence pronto: base {date_text(base)} + frecuencia {frequency} días + margen {margin} días = {date_text(due)}."
    else:
        state = "Al día"
        reason = f"Al día: base {date_text(base)} + frecuencia {frequency} días + margen {margin} días = {date_text(due)}."
    if doc_type.get("certificates"):
        parts = ", ".join(f"{SLUG_LABEL[slug]} {date_text(base_by_slug[slug])}" for slug in doc_type["slugs"])
        reason += f" Certificados: bases {parts}; se usa la menor ({date_text(base)})."
    return DocumentResult(doc_type["key"], label, state, reason, due, base, selected, base_by_slug, [])


def client_state(client: dict[str, str], results: list[DocumentResult]) -> tuple[str, str, list[DocumentResult], list[DocumentResult], str]:
    if client["estado_cliente"] == "Baja":
        return "Fuera de alcance", "Cliente de baja; Risk v1.2 no lo monitoriza.", [], [], ""
    if client["nivel_monitorizacion"] == "Suspendido":
        return "No aplica", "Nivel de monitorización Suspendido.", [], [], ""
    if not client["fecha_primer_anticipo"]:
        return "Documentación pendiente de activación", "Sin anticipo; fuera del estado Risk y nunca se clasifica como vencido.", [], [], ""

    overdue = [result for result in results if result.state in ("Vencido", "Nunca enviado")]
    upcoming = [result for result in results if result.state == "Vence pronto"]
    manual = [result for result in results if result.state == "Revisión manual"]
    incidences = [result for result in results if result.incidence]
    issue_text = "; ".join(f"{result.label}: {result.incidence}" for result in incidences)
    if overdue:
        reason = "Documentos vencidos o nunca enviados: " + " ".join(result.reason for result in overdue)
        if issue_text:
            reason += " Incidencia que requiere revisión: " + issue_text
        return "Rojo", reason, overdue, upcoming, issue_text
    if manual:
        reason = "Revisión manual; no se declara al cliente al día. " + issue_text
        if upcoming:
            reason += " Otros documentos vencen pronto: " + " ".join(result.label + ": " + result.reason for result in upcoming)
        return "Revisión manual", reason, [], upcoming, issue_text
    if upcoming:
        return "Amarillo", "Vence pronto: " + " ".join(result.label + ": " + result.reason for result in upcoming), [], upcoming, ""
    return "Verde", "Todos los documentos solicitados tienen un documento validado dentro de plazo.", [], [], ""


def duplicate_groups(clients: list[dict[str, str]]) -> dict[str, list[str]]:
    by_cif: dict[str, list[str]] = defaultdict(list)
    for client in clients:
        key = normalize_cif(client["cif"])
        if key:
            by_cif[key].append(client["company_id"])
    return {key: sorted(ids, key=int) for key, ids in by_cif.items() if len(ids) > 1}


def format_items(items: list[str]) -> str:
    return "; ".join(items)


def main() -> None:
    reference = read_reference()
    clients = read_csv(DATA / "clientes.csv")
    configs = read_csv(DATA / "configuracion_monitorizacion.csv")
    uploads = read_csv(DATA / "documentos.csv")

    client_by_id = {client["company_id"]: client for client in clients}
    config_by_id = {(row["company_id"], row["documento"]): row for row in configs}
    uploads_by_id: dict[str, list[dict[str, str]]] = defaultdict(list)
    for doc in uploads:
        uploads_by_id[doc["company_id"]].append(doc)

    dup_groups = duplicate_groups(clients)
    duplicate_for_id = {company_id: ids for ids in dup_groups.values() for company_id in ids}
    outputs: list[dict[str, str | list[DocumentResult]]] = []
    state_counts: Counter[str] = Counter()

    for client in clients:
        company_id = client["company_id"]
        client_uploads = uploads_by_id.get(company_id, [])
        results = [evaluate_document(
            doc_type,
            config_by_id.get((company_id, doc_type["key"])),
            [doc for doc in client_uploads if doc["slug"] in doc_type["slugs"]],
            reference,
        ) for doc_type in DOC_TYPES]
        state, reason, overdue, upcoming, incidence = client_state(client, results)
        state_counts[state] += 1

        pending = [doc for doc in client_uploads if doc["estado"] == "pendiente_revision"]
        rejected = [doc for doc in client_uploads if doc["estado"] == "rechazado"]
        dup_ids = duplicate_for_id.get(company_id, [])
        outputs.append({
            **client,
            "results": results,
            "estado_risk": state,
            "motivo": reason,
            "documentos_vencidos": overdue,
            "documentos_proximos": upcoming,
            "incidencia_fecha_base": incidence,
            "documentos_pendientes_revision": [f"{SLUG_LABEL.get(doc['slug'], doc['slug'])} #{doc['document_id']}" for doc in sorted(pending, key=lambda row: int(row["document_id"]))],
            "documentos_rechazados": [f"{SLUG_LABEL.get(doc['slug'], doc['slug'])} #{doc['document_id']}" for doc in sorted(rejected, key=lambda row: int(row["document_id"]))],
            "posible_duplicado_cif": "Sí" if dup_ids else "No",
            "fichas_mismo_cif": ", ".join(dup_ids),
            "fecha_referencia": date_text(reference),
        })

    state_fields = [
        "company_id", "nombre", "cif", "estado_cliente", "nivel_monitorizacion", "responsable",
        "estado_risk", "motivo", "documentos_vencidos", "documentos_proximos", "incidencia_fecha_base",
        "documentos_pendientes_revision", "documentos_rechazados", "posible_duplicado_cif",
        "fichas_mismo_cif", "fecha_referencia",
    ]
    state_rows = []
    for row in outputs:
        state_rows.append({
            "company_id": row["company_id"], "nombre": row["nombre"], "cif": row["cif"],
            "estado_cliente": row["estado_cliente"], "nivel_monitorizacion": row["nivel_monitorizacion"],
            "responsable": row["owner_monitorizacion"] or "Sin asignar", "estado_risk": row["estado_risk"],
            "motivo": row["motivo"],
            "documentos_vencidos": format_items([result.label + (" (nunca enviado)" if result.state == "Nunca enviado" else "") for result in row["documentos_vencidos"]]),
            "documentos_proximos": format_items([result.label for result in row["documentos_proximos"]]),
            "incidencia_fecha_base": row["incidencia_fecha_base"],
            "documentos_pendientes_revision": format_items(row["documentos_pendientes_revision"]),
            "documentos_rechazados": format_items(row["documentos_rechazados"]),
            "posible_duplicado_cif": row["posible_duplicado_cif"],
            "fichas_mismo_cif": row["fichas_mismo_cif"], "fecha_referencia": row["fecha_referencia"],
        })

    queue_rows = []
    for row in outputs:
        if row["estado_risk"] != "Rojo" or row["estado_cliente"] in ("Legal collection", "Baja") or row["nivel_monitorizacion"] == "Suspendido" or not row["fecha_primer_anticipo"]:
            continue
        overdue_results: list[DocumentResult] = row["documentos_vencidos"]
        actions: list[str] = []
        client_uploads = uploads_by_id.get(row["company_id"], [])
        for result in overdue_results:
            slugs = result.selected.keys() if result.key != "certificados" else ("social_security", "tax_authorities")
            relevant = [doc for doc in client_uploads if doc["slug"] in slugs]
            pending_slugs = {doc["slug"] for doc in relevant if doc["estado"] == "pendiente_revision"}
            rejected_slugs = {doc["slug"] for doc in relevant if doc["estado"] == "rechazado"}
            if pending_slugs:
                pending_labels = ", ".join(SLUG_LABEL[slug] for slug in sorted(pending_slugs))
                actions.append(f"Esperar revisión de Operaciones para {pending_labels}; no volver a pedir esas subidas.")
            if rejected_slugs:
                rejected_labels = ", ".join(SLUG_LABEL[slug] for slug in sorted(rejected_slugs))
                actions.append(f"Tras confirmación de Operaciones, Customer Success solicita la corrección de los documentos rechazados: {rejected_labels}.")

            if result.state == "Nunca enviado":
                targets = result.missing_slugs or list(result.selected.keys()) or list(DOC_TYPE_BY_KEY[result.key]["slugs"])
            elif result.key == "certificados" and result.base_by_slug:
                oldest = min(result.base_by_slug.values())
                targets = [slug for slug, base in result.base_by_slug.items() if base == oldest]
            else:
                targets = list(DOC_TYPE_BY_KEY[result.key]["slugs"])
            to_request = [slug for slug in targets if slug not in pending_slugs and slug not in rejected_slugs]
            if to_request:
                target_labels = ", ".join(SLUG_LABEL[slug] for slug in to_request)
                verb = "Solicitar primera entrega" if result.state == "Nunca enviado" else "Solicitar documento actualizado"
                actions.append(f"Customer Success: {verb} de {target_labels}.")

        # Deduplica acciones que puedan repetirse al agrupar certificados.
        actions = list(dict.fromkeys(actions))
        queue_rows.append({
            "company_id": row["company_id"], "responsable": row["owner_monitorizacion"] or "Sin asignar",
            "empresa": row["nombre"], "cif": row["cif"],
            "documentos_vencidos": format_items([result.label + (" (nunca enviado)" if result.state == "Nunca enviado" else "") for result in overdue_results]),
            "motivo": row["motivo"], "proxima_accion": " ".join(actions),
            "fecha_referencia": row["fecha_referencia"], "incidencia_fecha_base": row["incidencia_fecha_base"],
            "documentos_pendientes_revision": format_items(row["documentos_pendientes_revision"]),
            "documentos_rechazados": format_items(row["documentos_rechazados"]),
            "posible_duplicado_cif": row["posible_duplicado_cif"], "fichas_mismo_cif": row["fichas_mismo_cif"],
        })

    queue_fields = [
        "company_id", "responsable", "empresa", "cif", "documentos_vencidos", "motivo", "proxima_accion",
        "fecha_referencia", "incidencia_fecha_base", "documentos_pendientes_revision", "documentos_rechazados",
        "posible_duplicado_cif", "fichas_mismo_cif",
    ]
    legal_rows = []
    for row in outputs:
        if row["estado_cliente"] != "Legal collection":
            continue
        overdue_results: list[DocumentResult] = row["documentos_vencidos"]
        actions = []
        if row["documentos_pendientes_revision"]:
            actions.append("Operaciones revisa las subidas pendientes; no volver a pedirlas.")
        if row["documentos_rechazados"]:
            actions.append("Legal confirma y gestiona cualquier comunicación sobre los documentos rechazados.")
        if overdue_results:
            actions.append("Legal gestiona cualquier reclamación de los documentos vencidos o nunca enviados.")
        elif not actions:
            actions.append("Sin vencimientos rojos en este corte; cualquier comunicación corresponde a Legal.")
        legal_rows.append({
            "company_id": row["company_id"], "responsable": row["owner_monitorizacion"] or "Sin asignar",
            "empresa": row["nombre"], "cif": row["cif"], "estado_risk": row["estado_risk"],
            "documentos_vencidos": format_items([result.label + (" (nunca enviado)" if result.state == "Nunca enviado" else "") for result in overdue_results]),
            "motivo": row["motivo"], "proxima_accion": " ".join(actions),
            "fecha_referencia": row["fecha_referencia"], "incidencia_fecha_base": row["incidencia_fecha_base"],
            "documentos_pendientes_revision": format_items(row["documentos_pendientes_revision"]),
            "documentos_rechazados": format_items(row["documentos_rechazados"]),
            "posible_duplicado_cif": row["posible_duplicado_cif"], "fichas_mismo_cif": row["fichas_mismo_cif"],
        })
    legal_fields = [
        "company_id", "responsable", "empresa", "cif", "estado_risk", "documentos_vencidos", "motivo",
        "proxima_accion", "fecha_referencia", "incidencia_fecha_base", "documentos_pendientes_revision",
        "documentos_rechazados", "posible_duplicado_cif", "fichas_mismo_cif",
    ]
    RESULTS.mkdir(parents=True, exist_ok=True)
    state_path = RESULTS / "estado_clientes.csv"
    queue_path = RESULTS / "lista_empresas_cs.csv"
    legal_path = RESULTS / "seguimiento_legal.csv"
    write_output(state_path, state_fields, state_rows)
    write_output(queue_path, queue_fields, queue_rows)
    write_output(legal_path, legal_fields, legal_rows)

    validate_outputs(clients, uploads, outputs, state_rows, queue_rows, legal_rows, dup_groups, reference)
    print(f"Referencia: {date_text(reference)}")
    print(f"Fichas fuente / estado_clientes.csv: {len(clients)} / {len(state_rows)}")
    print("Estados por ficha: " + ", ".join(f"{state}={count}" for state, count in sorted(state_counts.items())))
    print(f"Fichas con CIF repetido: {sum(len(ids) for ids in dup_groups.values())} en {len(dup_groups)} grupos")
    print(f"Cola CS: {len(queue_rows)} filas; sin Legal collection, bajas, suspendidos ni fichas sin anticipo")
    print(f"Salida separada de Legal: {len(legal_rows)} fichas")
    print(f"Incidencias de fecha base: {sum(bool(row['incidencia_fecha_base']) for row in outputs)} fichas en alcance")
    print("Validación de filas y exclusiones: correcta")


def write_output(path: Path, fields: list[str], rows: list[dict[str, str]]) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="raise", lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def validate_outputs(clients: list[dict[str, str]], uploads: list[dict[str, str]], outputs: list[dict], state_rows: list[dict[str, str]], queue_rows: list[dict[str, str]], legal_rows: list[dict[str, str]], dup_groups: dict[str, list[str]], reference: date) -> None:
    ids = [row["company_id"] for row in clients]
    if len(ids) != len(set(ids)) or len(state_rows) != len(clients):
        raise AssertionError("estado_clientes.csv no tiene exactamente una fila por ficha única.")
    if {row["company_id"] for row in state_rows} != set(ids):
        raise AssertionError("Los IDs de estado_clientes.csv no coinciden con clientes.csv.")

    output_by_id = {row["company_id"]: row for row in outputs}
    queue_ids = [row["company_id"] for row in queue_rows]
    if len(queue_ids) != len(set(queue_ids)):
        raise AssertionError("Hay fichas duplicadas en lista_empresas_cs.csv.")
    for row in queue_rows:
        source = output_by_id[row["company_id"]]
        if source["estado_risk"] != "Rojo" or source["estado_cliente"] in ("Legal collection", "Baja") or source["nivel_monitorizacion"] == "Suspendido" or not source["fecha_primer_anticipo"]:
            raise AssertionError(f"Fila no elegible en cola CS: {row['company_id']}.")
        if not source["documentos_vencidos"] or not row["documentos_vencidos"] or not row["proxima_accion"]:
            raise AssertionError(f"Faltan vencimiento o acción en cola CS: {row['company_id']}.")
        if row["fecha_referencia"] != date_text(reference):
            raise AssertionError(f"Fecha de referencia inconsistente en cola CS: {row['company_id']}.")

    expected_queue_ids = {
        row["company_id"] for row in outputs
        if row["estado_risk"] == "Rojo"
        and row["estado_cliente"] not in ("Legal collection", "Baja")
        and row["nivel_monitorizacion"] != "Suspendido"
        and bool(row["fecha_primer_anticipo"])
    }
    if set(queue_ids) != expected_queue_ids:
        raise AssertionError("La cola CS no coincide con todas y solo las fichas rojas elegibles.")

    expected_legal_ids = {row["company_id"] for row in clients if row["estado_cliente"] == "Legal collection"}
    legal_ids = [row["company_id"] for row in legal_rows]
    if len(legal_ids) != len(set(legal_ids)) or set(legal_ids) != expected_legal_ids or set(legal_ids) & set(queue_ids):
        raise AssertionError("La salida Legal no coincide con las fichas Legal collection o se mezcla con la cola CS.")

    for group in dup_groups.values():
        for company_id in group:
            row = output_by_id[company_id]
            if row["posible_duplicado_cif"] != "Sí" or set(row["fichas_mismo_cif"].split(", ")) != set(group):
                raise AssertionError(f"No se marcó correctamente el grupo CIF de {company_id}.")

    source_pending: dict[str, set[str]] = defaultdict(set)
    source_rejected: dict[str, set[str]] = defaultdict(set)
    for doc in uploads:
        if doc["estado"] == "pendiente_revision":
            source_pending[doc["company_id"]].add(doc["document_id"])
        elif doc["estado"] == "rechazado":
            source_rejected[doc["company_id"]].add(doc["document_id"])
    for company_id, row in output_by_id.items():
        reported_pending = {re.search(r"#(\d+)$", item).group(1) for item in row["documentos_pendientes_revision"]}
        reported_rejected = {re.search(r"#(\d+)$", item).group(1) for item in row["documentos_rechazados"]}
        if reported_pending != source_pending[company_id] or reported_rejected != source_rejected[company_id]:
            raise AssertionError(f"El detalle operativo no coincide con los documentos fuente de {company_id}.")

    # Relee los CSV escritos para validar el número de filas y la pertenencia de IDs.
    saved_states = read_csv(RESULTS / "estado_clientes.csv")
    saved_queue = read_csv(RESULTS / "lista_empresas_cs.csv")
    saved_legal = read_csv(RESULTS / "seguimiento_legal.csv")
    if len(saved_states) != len(clients) or {row["company_id"] for row in saved_states} != set(ids):
        raise AssertionError("El archivo de estados escrito no coincide con la fuente.")
    if len(saved_queue) != len(queue_rows) or {row["company_id"] for row in saved_queue} != set(queue_ids):
        raise AssertionError("El archivo de cola escrito no coincide con el cálculo.")
    if len(saved_legal) != len(legal_rows) or {row["company_id"] for row in saved_legal} != set(legal_ids):
        raise AssertionError("La salida Legal escrita no coincide con las fichas Legal collection.")


if __name__ == "__main__":
    main()
