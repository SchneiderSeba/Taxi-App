# Vista del pasajero

- Se admite una reserva activa por cuenta o credencial de invitado. El pasajero puede cancelarla antes de que el conductor salga hacia el origen.
- El horario opcional se interpreta en Buenos Aires y se guarda como fecha/hora real más zona operativa. La UI separa creación de actualización. Las cuentas pueden programar hasta 90 días hacia adelante; el invitado puede hacerlo dentro de las próximas 23 horas y su acceso dura 24 horas desde la solicitud.
- El catálogo se actualiza cada 90 segundos si la página está visible y en línea. Sin reserva activa no hay sondeo periódico de viajes. Una cuenta suscribe el identificador de su reserva activa a Postgres Changes con permisos por fila, y vuelve a leer al recuperar la conexión. Un invitado no tiene acceso Realtime y usa consultas por reserva activa (10 s, retroceso hasta 60 s al fallar). Se reconcilia al recuperar conexión/visibilidad.
- El mapa de ruta sólo se abre a pedido. El autocompletado de direcciones es independiente.
