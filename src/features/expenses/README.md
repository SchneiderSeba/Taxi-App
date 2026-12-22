# Gastos

Los gastos nuevos registran la fecha de operación en Buenos Aires. Las fechas históricas no se reescriben y la moneda de los gastos sin identificar no se presupone. El reporte los muestra aparte de tarifas y cobros.

## Punto 9: registro de combustible

Configuración muestra por separado gasto y cargas registradas hoy, y un mensaje cuando no hay cargas. El diálogo presenta el costo configurado antes de registrar, permite cancelar con Escape y muestra el error si falla el registro. «Hoy» se calcula con el mismo día operativo de Buenos Aires que usa el registro y el reporte: a las 21:00 locales no cambia de fecha aunque ya sea medianoche UTC. No se modifican los gastos existentes ni la regla de costo.

La configuración del costo se confirma en PostgreSQL por conductor antes de registrar una carga. La copia offline es de solo lectura y no autoriza nuevos gastos.
