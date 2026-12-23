# Mapa de la reserva

El componente y las bibliotecas de mapa/rutas se cargan al pulsar «Ver ruta». Mientras esté abierto el mapa y el renderizador se reutilizan. Se consulta una ruta al cambiar origen o destino, no al recibir un estado distinto del viaje. El autocompletado usa Places de forma independiente. No hay seguimiento en vivo ni ETA recalculado.

Antes de habilitar ETA por GPS, configurar explícitamente cuotas y alertas de consumo en Google Cloud, revisar restricciones de clave por dominio/API y medir tiempos en móvil con una clave de pruebas. Ver [uso y facturación de Google Maps](https://developers.google.com/maps/documentation/javascript/usage-and-billing).

La ficha del pasajero muestra el estado del viaje y la hora de actualización
también fuera del mapa. Una vista de ruta sólo describe un trayecto estimado,
no la posición ni el seguimiento de un vehículo en vivo.

Para reservas nuevas con una sugerencia seleccionada, la ruta intenta resolver
el identificador del lugar; si falla, usa la dirección guardada. No se
confunden estos puntos de la reserva con posiciones GPS del vehículo.

## Punto 9: ruta estimada

El panel usa las superficies y mensajes del sistema visual. La ruta que muestra sigue siendo una estimación; no indica la posición real del vehículo. Distancia y duración estimada se muestran sólo si llegaron resultados.

## Recuperación de errores

Si falla la carga inicial de las bibliotecas, «Reintentar mapa» reinicia esa
carga sin recargar la reserva. Si se recupera la conexión mientras ese error
está visible, el mapa reintenta automáticamente. No se repiten rutas ni se
reinicia un mapa que ya está listo por un evento de conexión. Tras cargar las
bibliotecas, «Reintentar ruta» vuelve a consultar el trayecto con la misma
instancia. Un error de configuración permanente sigue mostrándose, sin
reintentos en bucle.
