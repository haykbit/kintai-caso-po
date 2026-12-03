# Caso Kintai · monitorización documental

## Frontend para entrevistas

**Acceso web:** [Abrir la cartera Kintai](https://haykbit.github.io/kintai-caso-po/).

El frontend ofrece una vista de cartera con 1.353 fichas, estados Risk y motivos, configuración documental e historial de subidas y revisiones. Permite buscar, filtrar y ordenar la cartera, cambiar a la lista de trabajo de Customer Success y consultar por separado el seguimiento de Legal. Las tres vistas muestran las acciones y las incidencias del corte; las fichas se relacionan por `company_id`.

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

### Resultados y entrgables

Los datos originales están en [`datos/`](datos/): clientes, configuración de monitorización, documentos y la fecha del export.

En [`resultados/`](resultados/) están los CSV entregables:

- [`estado_clientes.csv`](resultados/estado_clientes.csv): una fila por cada una de las 1.353 fichas, con su estado Risk y el motivo. Incluye los documentos vencidos o próximos a vencer y las incidencias relevantes para interpretar el estado.
- [`lista_empresas_cs.csv`](resultados/lista_empresas_cs.csv): lista de trabajo para Customer Success, con los clientes que requieren seguimiento, los documentos afectados, el motivo y la próxima acción. Se puede abrir en una hoja de cálculo y usar para organizar el trabajo del lunes. Los casos de `Legal collection` están excluidos.
- [`seguimiento_legal.csv`](resultados/seguimiento_legal.csv): casos separados para que Legal gestione su seguimiento y cualquier comunicación.

[`DECISIONES.md`](DECISIONES.md) resume las decisiones y sus motivos, las preguntas pendientes para cada equipo, lo que se decidió no hacer y cómo se comprobaron los resultados. También registra el tiempo y el coste estimado de IA.

El export completo de la conversación con IA, sin editar, está en [`docs/ai-chat-history-original.md`](docs/ai-chat-history-original.md). También incluyo una versión seleccionada en [`docs/ai-chat-history.md`](docs/ai-chat-history.md), que conserva los prompts y las respuestas de la IA y omite las trazas de herramientas, comandos y comprobaciones del navegador para facilitar su lectura.

### Código y cálculo

`frontend/` contiene la interfaz React y la configuración de publicación estática. `generador/generar_salidas.py` lee los originales de `datos/`, escribe las tres salidas en `resultados/` y valida sus filas. Los documentos del caso están agrupados en `docs/`; `DECISIONES.md` permanece en la raíz y no se modifica durante la reorganización.

## Materiales de referencia

- [Enunciado](docs/ENUNCIADO.md)
- [Reglas Risk](docs/reglas-risk.md)
- [Conversación de Slack](docs/hilo-slack.md)
- [Análisis inicial](docs/analisis-companero.md)
- [Decisiones acordadas](DECISIONES.md)
