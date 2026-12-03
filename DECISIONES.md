# Decisiones y estado de confirmaciones

## Decidido en este chat

- Risk v1.2 y el corte `02/11/2026` de `datos/LEEME.txt` gobiernan el cálculo. Los CSV se cruzan por `company_id`. Bajas quedan fuera; suspendidos son “No aplica”; sin anticipo se etiquetan “Documentación pendiente de activación”, nunca vencidos. `sii` no altera la configuración.
- Frecuencia 999 es “No solicitado”; margen vacío, cero. Solo `validado` cuenta. Si falta un documento solicitado —basta un certificado ausente— es “Nunca enviado” y cuenta como vencido. Certificados usan la menor de las dos bases; CIRBE e impuestos vencen al fin de mes definido por la frecuencia, más margen.
- Las fechas con barras se interpretan `DD/MM/AAAA`; ISO, `AAAA-MM-DD`. Se conservan los CSV originales. Una base futura se marca como incidencia y no permite declarar al cliente al día. Con otro documento vencido, el estado general es rojo y mantiene la incidencia; sin otro vencido, queda “Revisión manual”.
- Pendientes y rechazados se muestran aparte y no cuentan como validados. CS no vuelve a pedir una subida pendiente; Operaciones la revisa. CS reclama la corrección de un rechazo solo tras confirmación de Operaciones. Legal collection queda fuera de `cola_cs.csv`; sus 8 fichas van en `seguimiento_legal.csv`. La app local es de análisis, sin permisos por usuario; CS recibirá una hoja o CSV aparte.
- `estado_clientes.csv` contiene 1.353 fichas: 41 rojas, 18 amarillas, 31 verdes, 1 revisión manual, 1 no aplica, 5 bajas fuera de alcance y 1.256 sin anticipo. `cola_cs.csv` contiene 37 fichas rojas elegibles para CS. Se marcan 6 fichas en 3 grupos de CIF posiblemente duplicado; los totales son por ficha, no por empresa distinta.

## Pendiente de confirmar con equipos

- **Risk:** si los grupos `1001/1151`, `1002/1152` y `1003/1153` son la misma empresa. Hasta entonces no se informan totales de empresas únicas.
- **Sistemas / Risk:** validar si la base `2062-06-01` del documento `51842` es un error de origen. Se conserva y queda como incidencia hasta aclararlo.
- **Operaciones:** confirmar que los registros `rechazado` del export equivalen a un rechazo confirmado; la acción de CS queda condicionada a esa confirmación.
- **Legal y Customer Success:** acordar cómo distribuir la salida separada de Legal y elegir si la lista de CS se entrega como hoja o CSV, quién la actualiza y con qué export.
