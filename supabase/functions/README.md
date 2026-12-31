# Taxi-App · Edge Functions de pagos

La app no genera un cobro hasta que `MP_CHECKOUT_ENABLED=true`. No cambies el valor hasta verificar el circuito en staging con Mercado Pago de prueba.

| Variable del servidor | Uso |
| --- | --- |
| `APP_URL` | Origen de la app (sin ruta), usado para CORS y retorno. |
| `MP_MODE` | `test` para sandbox o `live` para producción; no acepta valores implícitos. |
| `MP_ACCESS_TOKEN` | Token del mismo ambiente que `MP_MODE`. |
| `MP_COLLECTOR_ID` | Identificador de la cuenta receptora esperada. |
| `MP_WEBHOOK_SECRET` | Secreto de notificaciones Webhooks de esa misma integración. |
| `MP_CHECKOUT_ENABLED` | Permite crear nuevas preferencias; el webhook puede seguir conciliando aunque se desactive. |

El navegador nunca recibe credenciales de servidor. Ambos servicios mantienen el gateway sin verificación JWT: `create-preference-mp` autentica la sesión mediante Supabase Auth antes de llamar a operaciones privilegiadas; `mp-webhook` verifica la firma oficial y no confía en el cuerpo como evidencia de cobro. El estado se obtiene del proveedor y queda vinculado a la intención original, importe, moneda, ambiente y cuenta receptora. No se guarda la respuesta cruda nueva ni se envían nombres, direcciones ni identificadores de usuarios en metadata del proveedor. Las filas históricas de `payments` no se modifican.

Al instalar en staging, aplicar migraciones, desplegar las dos funciones, activar sólo notificaciones de pagos (Webhooks, no IPN) en el ambiente correcto y usar una nueva reserva autenticada con precio en ARS. Probar pendiente → aprobado, rechazo, reintento de notificación, reembolso, dos cuentas de cliente distintas y un regreso sin sesión. No publicar secretos ni usar pagos reales para probar. Las funciones registran categorías de fallo sin datos personales; revisar alertas/conciliar pagos desde el proveedor. Si una preferencia pudo crearse pero el resultado quedó incierto, **no crear otra** por defecto: revisar el estado con el operador, no vaciar la intención para probar. Desactivar el inicio de checkout si hay incidentes y mantener la recepción de notificaciones verificadas.

Fuente: [notificaciones de Checkout Pro](https://www.mercadopago.com.ar/developers/en/docs/checkout-pro-preferences/payment-notifications).
Prueba local de funciones puras: `deno test supabase/functions/_shared/payments_test.ts`.

## MyAdmin Cloud (opcional, separado de pagos)

[Edge Function y configuración de telemetría](myadmin-telemetry/README.md). Sólo agregados operativos autenticados, desactivada por defecto, sin cambios de checkout ni webhook.
