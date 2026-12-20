# Taxi-App · Pagos del pasajero

El pago en línea pertenece a la cuenta que solicitó el viaje. No comienza para invitados, otros usuarios, reservas sin precio confirmado en ARS o cotizaciones anteriores sin moneda. Los invitados mantienen la reserva y pueden acordar el cobro con el conductor. El enlace «Estado del pago» abre el detalle de la reserva; el retorno de Mercado Pago no puede decidir si está aprobado. La pantalla consulta un estado verificado, con una espera limitada y actualización manual. No es un comprobante fiscal.

Para configurar el entorno o probar el circuito, ver [Edge Functions de pagos](../../../supabase/functions/README.md).

## Tarifa, servicio y cobro

El checkout en ARS sólo se habilita para una reserva autenticada con tarifa positiva y finalización verificada. La aceptación no inicia ni habilita un cobro. Los recibos ya existentes siguen consultables por su titular, pero los viajes históricos sin verificar no permiten iniciar un checkout nuevo.

El reporte usa el día en que terminó el servicio según Buenos Aires. Separa tarifa de servicios completados, cobro en línea verificado, devoluciones/contracargos y neto de devoluciones. No presume cobro en efectivo, no incluye comisiones ni usa transacciones en disputa/revisión como ingreso.

## Punto 9: resultado del pago

La pantalla separa estado, importe y reembolso. Mientras sigue pendiente o en verificación indica no pagar otra vez y deja volver a consultar. No cambia la integración ni se habilita el cobro en producción.
