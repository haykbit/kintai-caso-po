# Caso Kintai · monitorización documental

## Frontend para entrevistas

**Acceso web:** [Abrir la cartera Kintai](https://haykbit.github.io/kintai-caso-po/).

El frontend ofrece una vista de cartera con 1.353 fichas, estados Risk y motivos, configuración documental e historial de subidas y revisiones. Permite buscar, filtrar y ordenar la cartera, cambiar a la lista de trabajo de Customer Success y consultar por separado el seguimiento de Legal. Las tres vistas muestran las acciones y las incidencias del corte; las fichas se relacionan por `company_id`.

La web alojada es accesible para cualquier persona que tenga el enlace; no solicita cuenta ni ofrece control de acceso. La publicación incluye únicamente el frontend compilado y los CSV fuente y de resultados que necesita para mostrar las fichas. No incluye los documentos de referencia del caso.

**Publicado:** 3 de diciembre de 2026 a las 13:34:27 (Europe/Madrid, UTC+1).

**Disponible al menos hasta:** 10 de diciembre de 2026 a las 13:34:27 (Europe/Madrid, UTC+1). GitHub Pages no programa una caducidad, por lo que la página puede seguir disponible después de esa fecha.

## Contenido del repositorio

```text
README.md                 Guía del repositorio y acceso web
DECISIONES.md             Decisiones y supuestos acordados
docs/                     Enunciado, reglas Risk y materiales de contexto
datos/                    CSV originales y fecha del export
resultados/               CSV derivados para las vistas de cartera y colas
generador/                Script que produce y valida los CSV de resultados
frontend/                 Aplicación React, componentes y configuración de Vite
Tiltfile                  Arranque local de desarrollo con Tilt
```

### Datos y resultados

Los CSV originales permanecen en `datos/`: `clientes.csv`, `configuracion_monitorizacion.csv` y `documentos.csv`. `LEEME.txt` registra la fecha del export.

Los archivos de `resultados/` son salidas derivadas:

- `estado_clientes.csv`: estado Risk y motivo de cada ficha.
- `lista_empresas_cs.csv`: cola de trabajo de **Customer Success**.
- `seguimiento_legal.csv`: fichas de Legal collection para seguimiento separado.

### Código y cálculo

`frontend/` contiene la interfaz React y la configuración de publicación estática. `generador/generar_salidas.py` lee los originales de `datos/`, escribe las tres salidas en `resultados/` y valida sus filas. Los documentos del caso están agrupados en `docs/`; `DECISIONES.md` permanece en la raíz y no se modifica durante la reorganización.

## Materiales de referencia

- [Enunciado](docs/ENUNCIADO.md)
- [Reglas Risk](docs/reglas-risk.md)
- [Conversación de Slack](docs/hilo-slack.md)
- [Análisis inicial](docs/analisis-companero.md)
- [Decisiones acordadas](DECISIONES.md)
