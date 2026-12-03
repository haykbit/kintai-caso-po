# Vencimiento de documentos de monitorización · v1.2

Risk · Óscar Prats · 20-oct-2026

## Ámbito

Se monitoriza a los clientes que ya han dispuesto de al menos un anticipo, salvo los que están de baja.
Una empresa se identifica por su CIF.

## Qué documentos cuentan

Solo cuentan los documentos que Operaciones ha validado.

## Fecha de referencia

Los vencimientos se calculan a fecha del último export de la plataforma.

## Vencimiento de cada documento

`frecuencia` y `margen` salen de la configuración de cada cliente, en días. Un margen vacío vale 0.

| Documento | Slug en la plataforma | Base | Vence |
| --- | --- | --- | --- |
| Facturas | `invoice` | el `period_start_date` más reciente | base + frecuencia + margen |
| Certificados | `social_security` y `tax_authorities` | el `period_start_date` más reciente de **cada uno**; se toma el **menor de los dos** | base + frecuencia + margen |
| Libro diario | `general_ledger` | el `period_start_date` más reciente | base + frecuencia + margen |
| CIRBE | `cirbe` | el `period_end_date` más reciente | último día del mes que cae 2 meses después de la base (frecuencia 30) o 4 meses después (frecuencia 90), + margen |
| Impuestos | `form_303` | el `period_end_date` más reciente | igual que la CIRBE |
| Extractos | `bank_statement` | la fecha de subida (`created_at`) más reciente | base + frecuencia + margen |

Ejemplo de CIRBE: base 31-jul, frecuencia 30, margen 5. Dos meses después cae en septiembre; el último día es el 30-sept; vence el 5-oct.

## Estado de cada documento

- **Vencido:** la fecha de vencimiento es anterior a la fecha de referencia.
- **Vence pronto:** vence entre la fecha de referencia y 7 días después, los dos incluidos. Si la referencia fuera un día 10, vence pronto lo que vence del 10 al 17.
- **Al día:** vence más tarde.
- **Nunca enviado:** se le pide al cliente y no hay ninguno validado. Cuenta como vencido. En certificados, basta con que falte uno de los dos.

## Estado del cliente

El peor estado de sus documentos:

| Color | Cuándo |
| --- | --- |
| 🔴 Rojo | algún documento vencido o nunca enviado |
| 🟡 Amarillo | ninguno vencido y alguno vence pronto |
| 🟢 Verde | todos al día |
| No aplica | nivel de monitorización `Suspendido` |

---

Notas:
1. Una frecuencia de 999 significa que ese documento no se le pide a ese cliente.
2. Cambios sobre la v1.1: certificados con el menor de los dos; extractos por fecha de subida.
