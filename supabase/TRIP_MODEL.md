# Entidades de viaje: despliegue y operación

La migración `20261220033056_trip_entities_and_driver_search.sql` es aditiva:
no reescribe viajes ni pagos existentes. Aplicala en staging antes del frontend
de esta rama. El frontend antiguo sigue usando las funciones existentes. Los
viajes previos no reciben trayectorias, asignaciones ni eventos inventados.

- `trip_place_refs` guarda la referencia de Google de cada extremo cuando se
  elige una sugerencia. La dirección visible se conserva y es la alternativa
  si no hay referencia o si no se puede resolver. `trip_vehicle` guarda la
  matrícula y etiqueta del vehículo al aceptar; nunca se reemplazan por una
  reasignación posterior.
- Las tablas privadas no son accesibles desde el navegador. El operador de la
  base aprovisiona `taxi_private.vehicles` y `taxi_private.tracking_devices`.
  Un servidor autorizado usa `taxi_assign_vehicle`, `taxi_assign_device` y
  `taxi_revoke_device` con el UUID verificado del operador. Pasar vehículo
  nulo termina una asignación sin borrar su historial. Nunca incluir la
  referencia técnica de un rastreador en la UI, logs o analítica.
- El conductor asignado puede consentir y parar una sesión durante «En
  camino». Sólo el servidor admite una lectura, de la sesión y fuente
  vigentes. Se conserva una posición y las horas de medición y recepción,
  no un recorrido. Un punto atrasado o duplicado no mueve el marcador.
  Sólo el pasajero autenticado de la reserva puede ver una lectura reciente
  (30 segundos), y la lectura deja de estar disponible al llegar, cancelar,
  parar, revocar o vencer el consentimiento (máximo una hora). No se
  comparte ubicación con reservas invitadas.
- Antes de conectar una fuente real en staging, programar cada minuto
  `select public.taxi_purge_location_sessions();` con un rol de servidor.
  Elimina coordenadas almacenadas con más de cinco minutos sin lectura
  actual y cierra las sesiones cuyo consentimiento venció incluso si se
  pierde conexión. La ruta estimada de la web no lee esa API todavía.
- Las intenciones y eventos de Mercado Pago siguen el contrato ya existente;
  esta migración no activa checkout ni cambia reglas de cobro.
- Verificar con `npm run test:db` y una base aislada. El GPS real y Traccar
  se validan en el piloto del punto 8, no en esta entrega.
