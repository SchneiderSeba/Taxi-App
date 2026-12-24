# Gastos

Los gastos nuevos registran la fecha de operación en Buenos Aires. Las fechas históricas no se reescriben y la moneda de los gastos sin identificar no se presupone. El reporte los muestra aparte de tarifas y cobros.

## Punto 9: registro de combustible

Configuración muestra por separado gasto y cargas registradas hoy, y un mensaje cuando no hay cargas. El diálogo presenta el costo configurado antes de registrar, permite cancelar con Escape y muestra el error si falla el registro. «Hoy» se calcula con el mismo día operativo de Buenos Aires que usa el registro y el reporte: a las 21:00 locales no cambia de fecha aunque ya sea medianoche UTC. No se modifican los gastos existentes ni la regla de costo.

La configuración del costo se confirma en PostgreSQL por conductor antes de registrar una carga. La copia offline es de solo lectura y no autoriza nuevos gastos.

## Totales completos e historial acotado

Desde Ganancias, la base calcula cantidad e importe exactos de todos los gastos
del período inclusivo (máximo 371 días), sin sumar una página REST truncada.
La historia presenta 25 registros por página mediante cursor fecha/ID
descendente. En Configuración se consulta separadamente el día operativo
actual y el tipo combustible: los indicadores incluyen todas las cargas, no
sólo las filas visibles. Guardar una carga invalida la lectura y vuelve a
consultar PostgreSQL. Un error o desconexión muestra información no disponible,
nunca un cero inventado. Cambiar de cuenta/rango descarta respuestas anteriores.
Migración aditiva `driver_expense_read_models`: aplicar antes de desplegar la UI,
sin reescribir gastos ni alterar permisos existentes de RLS.

## Registro de combustible idempotente

La carga usa un UUID por intención y conserva su costo y día operativo desde
la primera confirmación explícita. PostgreSQL verifica la cuenta/RLS y el
costo configurado en la base antes de crear un registro; el índice único
`(owner_id,request_id)` y la RPC devuelven el mismo registro al repetir una
solicitud aceptada. Cambiar el importe o la fecha de un UUID ya confirmado se
rechaza; una carga intencional nueva lleva otro UUID. Se preserva el día de una
intención explícita al reintentar tras cambiar de jornada. No se alteran gastos
históricos.

Si se pierde la respuesta, el navegador retiene únicamente la intención de
esa cuenta en sessionStorage, incluso al cerrar el diálogo o recargar esa
pestaña. «Resolver carga pendiente» reintenta con la misma identidad y no
permite empezar otra hasta una respuesta definitiva. No hay reenvíos
automáticos, ni escrituras offline, ni caché de costos como autoridad. Si se
cierra la pestaña y se pierde la intención, revisar primero el historial antes
de registrar otra carga. Aplicar la migración aditiva `fuel_expense_idempotency`
después de la de totales e historial y antes de desplegar la UI; la ruta
anterior permanece compatible, pero no ofrece la garantía de idempotencia.
