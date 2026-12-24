# Perfil del conductor

El historial del perfil muestra los 10 viajes cerrados más recientes de la vista cargada y enlaza al historial paginado completo. El reporte de servicios y cobros consulta totales diarios en el servidor, independientemente de las páginas de historial cargadas. Usa la fecha de finalización en Buenos Aires; gastos registrados y costos mensuales de referencia aparecen aparte, sin convertirlos a ARS ni restarlos del cobro verificado.

## Cálculos del reporte

La consulta queda ligada al conductor y al rango activo. Los cálculos de
pantalla separan viajes finalizados, tarifa del servicio, cobro en línea
verificado, devolución y neto. Los importes verificados se agregan en centavos
dentro de la moneda que garantiza el contrato actual (ARS); los gastos manuales
sin moneda verificada no se restan del neto. Cambiar de rango no muestra
respuestas atrasadas y el error de consulta ofrece un reintento.

## Historial del chofer

**Perfil → Historial** es la primera sección del perfil. Permite buscar por
fragmento de nombre, origen, destino o número de viaje, sin distinguir acentos
ni mayúsculas. Se puede combinar el texto con el estado: Todos, Pendientes y
en curso, Finalizados u Otros cierres (cancelados, ausentes, vencidos e
históricos sin verificar). No mezcla históricos sin verificar con finalizados.
La consulta aplica los filtros en la base antes de paginar y sólo devuelve los
viajes del conductor autenticado. La interfaz incluye limpiar filtros, recuento
de filas mostradas, cargar más y reintentar.

## Punto 9: navegación del perfil

El perfil abre en Historial. Los filtros se conservan al ir a viajes activos o a otra sección del perfil y volver, sólo en memoria y para la cuenta del chofer en esa sesión de la app. El texto buscado no viaja en la URL ni se guarda en el navegador. Configuración de costos, cargas de combustible y datos personales usan los mismos controles; las ediciones y confirmaciones devuelven el foco al cerrar con Escape.

## Finanzas
Los ajustes de gastos proceden de la entidad PostgreSQL por conductor. Si el servicio de gastos o ajustes falla, se muestran estados independientes; la caché de ajustes es únicamente para lectura sin conexión. Ver [Configuración](../settings/README.md).

Los gastos del reporte se agregan en PostgreSQL para el rango elegido y se
presentan con historial paginado independiente de los cobros. El indicador de
combustible consulta el total del día operativo de Buenos Aires en la base,
no el historial cargado. Los errores de consulta no se confunden con cero.
Ver [Gastos](../expenses/README.md).

La confirmación de combustible conserva un identificador de operación por
cuenta y pestaña hasta que PostgreSQL responde de forma definitiva. Un fallo
de red permite resolver el mismo intento sin duplicar la carga; no se
registran gastos en segundo plano ni sin conexión. Ver [Gastos](../expenses/README.md).
