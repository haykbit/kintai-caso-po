# Documentos vencidos por cliente · primer análisis

Álvaro Mena · Producto · 1-nov-2026

Lo he hecho con ChatGPT en una tarde. Le pasé los tres CSV y las reglas de Risk, le pedí el código y lo revisé con él.
Me confirma que la lógica es correcta.

## Resultado

| Estado | Clientes | % |
| --- | --- | --- |
| 🔴 Rojo | 508 | 38 % |
| 🟡 Amarillo | 26 | 2 % |
| 🟢 Verde | 819 | 61 % |
| **Total** | **1.353** | |

- Lo que más falla son **los extractos** (207 clientes), seguidos de la CIRBE (205).
- Marc Oller es quien más rojos tiene en su cartera (18).
- **Conclusión:** la situación es mejor de lo que pensábamos. Con un email a los 508 rojos lo tenemos controlado en dos semanas.

## Código

```python
import pandas as pd

clientes = pd.read_csv("datos/clientes.csv")
config = pd.read_csv("datos/configuracion_monitorizacion.csv")
docs = pd.read_csv("datos/documentos.csv")

for c in ["period_start_date", "period_end_date", "created_at"]:
    docs[c] = pd.to_datetime(docs[c], format="mixed")

hoy = pd.Timestamp.today().normalize()
config["margen_dias"] = config["margen_dias"].fillna(0)

SLUGS = {"facturas": ["invoice"], "certificados": ["social_security", "tax_authorities"],
         "libro_diario": ["general_ledger"], "cirbe": ["cirbe"], "impuestos": ["form_303"],
         "extractos": ["bank_statement"]}

def vence(company_id, documento, frecuencia, margen):
    fechas = []
    for slug in SLUGS[documento]:
        d = docs[(docs.company_id == company_id) & (docs.slug == slug)]
        if d.empty:
            return None
        if documento in ("cirbe", "impuestos"):
            fechas.append(d.period_end_date.max())
        elif documento == "extractos":
            fechas.append(d.created_at.max())
        else:
            fechas.append(d.period_start_date.max())
    return min(fechas) + pd.Timedelta(days=frecuencia + margen)

resultado = []
for _, cli in clientes.iterrows():
    peor = "verde"
    for _, cf in config[config.company_id == cli.company_id].iterrows():
        v = vence(cli.company_id, cf.documento, cf.frecuencia_dias, cf.margen_dias)
        if v is None:
            continue
        if v < hoy:
            peor = "rojo"
        elif v <= hoy + pd.Timedelta(days=7) and peor != "rojo":
            peor = "amarillo"
    resultado.append({"company_id": cli.company_id, "nombre": cli.nombre, "estado": peor})

pd.DataFrame(resultado).to_csv("estado_clientes.csv", index=False)
```
