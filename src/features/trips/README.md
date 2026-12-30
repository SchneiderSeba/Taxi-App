# Taxi-App · Viajes y reservas

Los conductores conservan el alta de viajes manuales. La aceptación y el rechazo pasan por una transición atómica en la base que valida rol, asignación, estado y tarifa. El estado interno legado `completed` todavía significa «aceptado»: separar aceptación de finalización sigue siendo un cambio del punto 2 de la revisión. Las nuevas tarifas de reservas de pasajeros se registran en ARS; no se convierte ni se presume la moneda de tarifas existentes.

La cuenta de pasajero se comprueba por sesión del servidor. Como invitado podés reservar y consultar la última solicitud durante 24 horas desde el mismo navegador; no se vinculan automáticamente los datos de la credencial antigua ni se borran reservas. El servidor guarda sólo una huella de la credencial aleatoria y no la coloca en URLs. Ante demasiadas reservas, se limita por identidad y conductor; un doble envío idéntico dentro de un minuto recupera la solicitud pendiente. El seguimiento GPS no forma parte de este cambio y no se expone a invitados.

## Ciclo de vida y lectura del conductor

- Solicitud → aceptación → en camino → llegada → en curso → finalización. Antes de iniciar existe cancelación; después de llegar se puede registrar un pasajero ausente. Una solicitud de pasajero sin respuesta vence en 30 minutos; las entradas manuales no vencen. Para salidas programadas, se puede marcar «en camino» desde una hora antes.
- El servidor bloquea el viaje, verifica al actor y el estado esperado y registra una sola transición por clave de idempotencia. Una restricción de base de datos impide dos viajes ocupando al mismo conductor. Una reserva futura aceptada también ocupa al conductor: este MVP no ofrece agenda paralela.
- La tarifa de una reserva se cotiza en ARS al aceptar. Tras aceptar queda fija: si era incorrecta, cancelá antes de iniciar y generá una nueva reserva. Una entrada manual guarda su tarifa en ARS al crearla. La tarifa no significa cobro.
- Los «completados» anteriores quedan como histórico sin verificar, con el dato original intacto. Los horarios históricos conservan su texto, sin inventar fecha.
- El panel carga activos y un historial de 25 por página, en orden por fecha e ID. Los eventos autorizados de `taxi_trip_activity` actualizan un viaje a la vez; una ráfaga o reconexión usa una lectura acotada. La consulta del conductor sólo pide los campos operativos; el evento no lleva datos de ruta, contacto ni tarifa.
- Para persistir la expiración y su evento, programá `select public.expire_taxi_requests();` una vez por minuto desde Supabase Cron (rol de servidor). La lectura y las transiciones respetan el vencimiento aun sin el job. El job procesa hasta 200 por ejecución.

## Presentación de estados e importes

Las acciones mostradas en móvil corresponden al siguiente estado (Aceptar, En camino,
Llegué, Iniciar o Finalizar). La transición autorizada siempre se valida en el
servidor, no a partir de la etiqueta. Tarjetas e historial usan el mismo
formato de moneda; una cotización histórica sin moneda no se etiqueta como ARS.

## Vehículo, puntos y seguimiento

Los viajes nuevos tienen un evento inicial, y al aceptar se conserva una
referencia al vehículo asignado si el operador cargó uno. El mismo viaje no
se reasigna retroactivamente cuando cambia el conductor o rastreador. Ver
[modelo y operación](../../../supabase/TRIP_MODEL.md) para el aprovisionamiento,
la privacidad de ubicación y las pruebas del piloto.

## Punto 9: operación diaria

Mis viajes pone primero las solicitudes por atender, luego llegadas, viajes en curso, en camino y aceptados. La tarjeta reúne origen, destino y hora antes de mostrar la acción siguiente. «Ir al historial con filtros» permite volver al perfil sin perder la búsqueda. «Ir a viajes activos» lleva el foco a esa sección. Las acciones de cancelar y marcar ausencia requieren confirmación explícita en un diálogo con teclado. No cambian las reglas de transición.

## Ventana de salida de reservas programadas

La tarjeta de una reserva aceptada muestra la hora de Buenos Aires y una
cuenta regresiva hasta que falten exactamente 60 minutos. Mientras la
ventana no esté abierta deshabilita «En camino», pero deja disponible la
cancelación. Al alcanzar la hora, sin recargar la página, habilita la acción;
al recuperar foco o visibilidad recalcula el tiempo absoluto. No se aplica
a viajes sin horario programado ni interpreta textos históricos como fechas.
La fecha UTC/offset del servidor establece el límite (independiente de la
zona local del dispositivo) y el RPC continúa siendo la autoridad de la
transición incluso ante un reloj desincronizado.
