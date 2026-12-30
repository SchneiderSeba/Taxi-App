# Vista del pasajero

- Se admite una reserva activa por cuenta o credencial de invitado. El pasajero puede cancelarla antes de que el conductor salga hacia el origen.
- El horario opcional se interpreta en Buenos Aires y se guarda como fecha/hora real más zona operativa. La UI separa creación de actualización. Las cuentas pueden programar hasta 90 días hacia adelante; el invitado puede hacerlo dentro de las próximas 23 horas y su acceso dura 24 horas desde la solicitud.
- El catálogo se actualiza cada 90 segundos si la página está visible y en línea. Sin reserva activa no hay sondeo periódico de viajes. Una cuenta suscribe el identificador de su reserva activa a Postgres Changes con permisos por fila, y vuelve a leer al recuperar la conexión. Un invitado no tiene acceso Realtime y usa consultas por reserva activa (10 s, retroceso hasta 60 s al fallar). Se reconcilia al recuperar conexión/visibilidad.
- El mapa de ruta sólo se abre a pedido. El autocompletado de direcciones es independiente.

## Estado y accesibilidad

La vista separa identidad, catálogo, reserva y formulario. Cambiar de cuenta
descarta la vista anterior y sus respuestas tardías; el catálogo público no
depende de la sesión. La ficha muestra las etapas y el último estado; junto al
mapa indica la hora disponible y aclara que no es ubicación en vivo. Los
errores de lectura admiten reintento.

El diálogo se abre en el primer campo, cierra con Escape y devuelve el foco.
El origen y el destino se pueden escribir sin Google Places; las sugerencias
son opcionales y se pueden elegir con el teclado. El botón «Fondo animado»
recuerda la preferencia del navegador y, sin preferencia explícita, respeta
la configuración de movimiento reducido del sistema.

Si elegís una sugerencia, la reserva conserva la referencia del lugar y la
dirección que viste. Si corregís el texto, se descarta esa referencia. Puede
reservarse con texto manual y abrir la ruta sin referencias. La ficha de una
reserva aceptada muestra el vehículo de ese momento si fue asignado.

## Punto 9: interfaz del pasajero

Directorio, acceso y perfil comparten los dos temas con el panel del conductor. La búsqueda local del directorio acepta coincidencias parciales sin distinguir mayúsculas ni tildes; se puede limpiar cuando no encuentra coincidencias. La solicitud explica dónde esperar confirmación, utiliza las mismas etiquetas de estado que el conductor y distingue la ruta estimada de un seguimiento en vivo, que no está habilitado. Cancelar requiere confirmación explícita.

## Caducidad de acceso del invitado

El servidor limita el acceso a 24 horas desde la creación. Una respuesta
exitosa sin reserva elimina únicamente la ficha consultada y detiene su
sondeo; un fallo de transporte conserva el último dato confirmado. Al
cumplirse las 24 horas se descarta también localmente cualquier ficha de
invitado (incluidas las finalizadas o mientras el dispositivo está sin
conexión). Las respuestas tardías de la ficha anterior no pueden eliminar
una reserva recién creada ni recuperar la información descartada. La cuenta
autenticada mantiene su acceso según las reglas del servidor.

## Reintentos de detalles y ruta

La ficha consulta referencias de origen/destino y vehículo según la reserva
e identidad actual, cuando se abre el mapa o al aceptar/cambiar el estado
del viaje. Un error de red se muestra por separado de una respuesta sin
detalles. El pasajero puede reintentar sin cambiar de reserva; al recuperar
la conexión o reabrir el mapa se reintenta una consulta fallida. Si había
datos confirmados de esa misma reserva se conservan, identificando que
pueden estar desactualizados. Una respuesta exitosa sin fila elimina esos
detalles. Las respuestas abortadas de otra identidad o reserva no se
muestran. El mapa usa las referencias confirmadas cuando existen y la
dirección manual solamente cuando la fila válida no trae referencias.

## Disponibilidad provisional durante la actualización del catálogo

La primera lectura distingue carga, error y catálogo confirmado vacío. Las
siguientes consultas (cada 90 s, al recuperar foco/visibilidad o conexión)
conservan el último listado y filtro visibles mientras se actualizan.
Si la consulta falla o el navegador se desconecta, el listado y el número de
disponibles quedan identificados como última consulta, sin confirmar.
El botón de reserva y la confirmación de un formulario ya abierto se bloquean
hasta recibir una respuesta nueva que confirme ese conductor como disponible;
no se pierde el borrador del formulario. Una respuesta exitosa sin conductores
reemplaza el catálogo anterior. Reintentar hace una consulta nueva, descartando
respuestas anteriores; las reservas existentes mantienen su consulta propia.
El servidor sigue verificando la disponibilidad al enviar la solicitud.
