# Verificación de reserva a cobro en staging

Esta verificación se ejecuta en un proyecto Supabase y despliegue aislados, no
en producción. No usar usuarios, matrículas, direcciones ni dinero reales.

- Aplicar las migraciones, desplegar las dos Edge Functions y programar la
  expiración. Mantener el proyecto de producción separado.
- Crear dos cuentas ficticias, dar de alta al conductor según
  [Auth](../../src/features/auth/README.md) y comprobar permiso, logout y
  nuevo login. El pasajero no debe acceder al panel de conductor.
- Habilitar checkout **sólo en staging** con los valores de prueba de
  [Edge Functions](../functions/README.md). Usar el vendedor y comprador de
  prueba del proveedor, una URL HTTPS de staging y el webhook de ese entorno.
  No copiar credenciales al frontend, Git, CI ni al chat.
- Con una cuenta pasajera, reservar y ver «Solicitado». Como conductor,
  aceptar una tarifa ARS, marcar salida, llegada, inicio y finalización.
  Comprobar que la página del pasajero se actualiza y que una segunda cuenta
  no ve ese viaje ni su comprobante. No debe ofrecerse checkout antes de
  finalizar, ni a invitados.
- Completar un pago **de prueba**; la redirección no basta para considerarlo
  cobrado. Tras el webhook verificado, contrastar comprobante y reporte:
  cobro bruto y neto por separado, sin sumar la tarifa de un viaje impago.
  Verificar que repetir la confirmación no duplica el importe.
- Registrar resultados sin publicar credenciales ni datos de usuarios.
