## Lo que decidí y por qué

Para calcular los estados seguí las reglas de Risk v1.2 y usé la fecha del export: 2 de noviembre de 2026 a las 06:00. Solo conté documentos validados y respeté el margen configurado para cada cliente.

1. **Las empresas que aún no han recibido un anticipo quedan fuera del cálculo de Risk.** Nerea pidió incluir también a las que están empezando el proceso, pero sus documentos no se pueden llamar “vencidos” según estas reglas. Las marqué como “Documentación pendiente de activación”.

2. **No junté las fichas que parecen tener el mismo CIF.** Hay tres pares con CIF coincidente al quitar espacios, guiones y diferencias entre mayúsculas y minúsculas. Las relacioné por `company_id` y las señalé para que Risk confirme si son la misma empresa.

3. **Dejé señalada para revisión la fecha de 2062 del documento `51842`.** No cambié el dato original ni lo usé para declarar al cliente al día. Si otros documentos ya están vencidos, mantuve el estado rojo; si no, marqué el caso para revisión manual.

4. **Interpreté las fechas con barras como día/mes/año.** Es el formato que encaja con los datos del caso. Conservé los CSV originales para que se pueda revisar esta interpretación.

5. **No hice que el campo `sii` cambiara los documentos que se piden.** Las reglas de Risk no explican que ese campo cree una excepción, así que seguí la configuración de monitorización de cada ficha.

6. **Separé los documentos pendientes y rechazados del cálculo de documentos validados.** Si un documento está pendiente, CS no debe volver a pedírselo al cliente mientras Operaciones lo revisa. Si aparece rechazado, CS espera a que Operaciones confirme el rechazo antes de pedir una corrección.

7. **Dejé los casos de `Legal collection` fuera de la lista de Customer Success.** Las instrucciones dicen que solo Legal puede comunicarse con esos clientes, así que los puse en un archivo separado para Legal.

8. **Dejé la aplicación como herramienta local de análisis.** No la presenté como una herramienta compartida con permisos para el equipo. Para Customer Success preparé un archivo con su lista de trabajo.

## Preguntas que plantearía antes de enseñarlo

No he hablado con ningún equipo. En una puesta en uso real, plantearía estas preguntas:

- **A Nerea y Customer Success:** ¿Les sirve el archivo con la lista de clientes o necesitan una hoja o HubSpot? ¿Quieren otra lista para las empresas que están empezando y qué documentos debería incluir? ¿Quién actualizaría la lista cuando haya un nuevo export?
- **A Risk:** ¿Los tres pares con CIF repetido son la misma empresa? ¿Qué hacemos con la fecha de 2062 del documento `51842`? ¿El campo `sii` cambia alguna regla?
- **A Sistemas o a quien prepara los datos:** ¿Es correcto interpretar las fechas con barras como día/mes/año? ¿La fecha de 2062 es un error? ¿Quién facilitaría los próximos archivos y confirmaría su fecha de corte?
- **A Operaciones:** ¿Los documentos marcados como rechazados tienen ya un rechazo confirmado? ¿Quién avisa a Customer Success cuando puede pedir una corrección? ¿Quién revisa los documentos pendientes?
- **A Legal:** ¿Quién debe recibir y guardar el archivo separado de `Legal collection`? ¿Puede Customer Success ver esos casos?

## Lo que decidí no hacer

- No cambiaria los márgenes ni las reglas de Risk.
- No marcaría como vencidos los documentos de empresas sin anticipo.
- No juntaría las fichas con CIF repetido.
- No corregiría por mi cuenta la fecha de 2062.
- No pediría otra vez un documento que sigue pendiente de revisión.
- No pediría una corrección por un rechazo antes de que Operaciones lo confirme.
- No incluiría `Legal collection` en la lista de Customer Success.
- No enviaría emails automáticos a los clientes.

## Cómo comprobé el resultado

El 3 de diciembre de 2026 volví a generar los archivos. El programa comprobó que hubiera una fila por ficha y que las listas de Customer Success y Legal respetaran las exclusiones.

- El archivo de estados tiene 1.353 fichas: 41 rojas, 18 amarillas, 31 verdes, 1 para revisión manual, 1 suspendida, 5 bajas y 1.256 pendientes de activación.
- La lista de Customer Success tiene 37 fichas: 10 con una solicitud directa, 19 que requieren confirmar antes el rechazo y 8 que están esperando a Operaciones.
- El archivo separado de Legal tiene 8 fichas.
- La compilación de la aplicación terminó correctamente con `npm run build`. El historial de trabajo también recoge una revisión visual de la aplicación local.

## Tiempo y coste de IA

He dedicado unas 2 h 30 min en total: aproximadamente 1 h 36 min de ejecución de Codex y entre 45 y 60 min para leer, decidir y escribir los mensajes. El coste de IA atribuible a la tarea es de unos 2 €, prorrateando la suscripción de 200 €/mes sobre 160 horas mensuales.