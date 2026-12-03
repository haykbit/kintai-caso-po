# Caso práctico · Product Owner Builder · Kintai

## Contexto

Kintai da financiación de circulante a pymes. Un cliente con línea tiene que mantener al día unos documentos:
facturas, certificados de Seguridad Social y de Hacienda, libro diario, CIRBE, impuestos (modelo 303) y extractos bancarios.
Cada documento caduca cada cierto tiempo. Si un cliente tiene papeles vencidos, Risk no puede seguir financiándole con seguridad.

Hoy Customer Success revisa a mano, cliente por cliente, qué falta. Tarda horas y se le escapan cosas.

## La petición

Nerea, responsable de Customer Success, escribió el jueves:

> «El lunes a las 9:00 quiero que mi equipo sepa qué clientes tienen papeles vencidos y cuáles,
> para ir a reclamarlos.»

Eres el Product Owner de esta área. El problema es tuyo.

## Lo que tienes

| Fichero | Qué es |
| --- | --- |
| `datos/clientes.csv` | Fichas de empresa de la plataforma |
| `datos/configuracion_monitorizacion.csv` | Cada cuánto se pide cada documento a cada cliente, y su margen |
| `datos/documentos.csv` | Documentos que han subido los clientes y su estado de revisión |
| `datos/LEEME.txt` | Información del export |
| `reglas-risk.md` | Cómo calcula Risk el vencimiento de cada documento |
| `hilo-slack.md` | La conversación del canal sobre esto |
| `analisis-companero.md` | Un primer análisis que hizo ayer un compañero |

Todos los datos son inventados. Puedes subirlos a cualquier herramienta o modelo de IA.

## Qué entregas

Envía a **roberto.quintero@kintai.com** y a **montse.ortega@kintai.com** un repositorio git (enlace o zip, con su historial de commits) que contenga:

1. **El estado de cada cliente** en un CSV, con el motivo.
2. **Algo que el equipo de Customer Success pueda usar el lunes.** Tú decides qué.
3. **`DECISIONES.md`, una página como máximo:**
   - qué has decidido y por qué;
   - qué preguntarías, y a quién, antes de enseñarlo el lunes;
   - qué has decidido **no** hacer, y por qué;
   - cómo sabes que el resultado está bien;
   - cuánto te ha costado: horas y, si lo sabes, coste de IA.
4. **El registro de tu trabajo con la IA:** el export de las conversaciones o las transcripciones del agente (Claude Code, Cursor,
   Codex, ChatGPT o lo que uses), sin editar. No penalizamos usar mucha IA. Sí penalizamos no enseñar cómo la has usado.

## Reglas

- Tienes **48 horas** desde que recibes este correo. Dedícale **2 horas como máximo** y dinos cuántas has usado.
- Usa las herramientas que quieras.
- Si algo no está claro, decide, escríbelo en `DECISIONES.md` y sigue.

## Después

Una sesión de **30 minutos** por videollamada, con tu ordenador y tus herramientas:
- 10 minutos: nos enseñas lo que has hecho;
- 20 minutos: preguntas y un cambio en directo sobre tu propia entrega.
