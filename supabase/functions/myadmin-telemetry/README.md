# Telemetría de Taxi-App para MyAdmin Cloud

Edge Function de lectura, desactivada por defecto. No hay código de telemetría ni
secretos nuevos en React/Vite. No crea viajes, modifica estados ni consulta
pagos, personas, identificadores, direcciones o coordenadas.

## Datos publicados

Un GET autorizado devuelve el sobre MyAdmin Cloud v1, ámbito
`taxi-app / backend / <ambiente>`, hora real de captura en PostgreSQL, y tres gauges:

- `active_trips`: viajes aceptados, en camino, llegados o en progreso.
- `pending_trip_requests`: solicitudes de pasajero no expiradas; no suma los
  registros manuales del conductor ni las solicitudes que ya vencieron.
- `available_drivers`: perfiles con el indicador de disponibilidad activo.
  No significa conexión en tiempo real ni garantiza que no tengan un viaje.
- `dependencies.supabase`: `up` sólo si la consulta agregada se completó.

La RPC usa una única vista MVCC, es `SECURITY INVOKER` y sólo `service_role`
tiene permiso de ejecución. Cada conteo tiene un límite de 100 000 resultados
y falla si no puede proporcionar un total completo. Los clientes normales no
acceden a esta RPC; no se modifican sus grants ni políticas de RLS.

No se inventan latencias, tráfico ni contadores globales de un runtime Edge
efímero. `counter_mode=cumulative` identifica el formato de pull; un UUID v4
por isolate permite reconocer cambios de instancia. Las tres métricas son
gauges, no se suman ni se convierten en tasas. Ante error de Supabase devuelve
503; el colector conserva la última captura y su fecha original. La caché
de cinco segundos sólo deduplica solicitudes cercanas por isolate y conserva
el mismo batch ID y timestamp; no se usa un resultado viejo para ocultar fallos.

## Instalación supervisada

En un proyecto **staging** separado, aplicar la migración nueva y desplegar sólo
la función `myadmin-telemetry` mediante el procedimiento habitual de Supabase.
No desplegar ni cambiar funciones de pago. Configurar como **secrets de Edge**
(no como variables VITE ni en Git):

| Variable | Valor/función |
|---|---|
| `MYADMIN_TELEMETRY_ENABLED` | `true` únicamente tras aprobar pruebas; ausente o cualquier otro valor desactiva la función. |
| `MYADMIN_TELEMETRY_READ_TOKEN` | Token aleatorio URL-safe de 32–256 caracteres, exclusivamente para este servicio. Distinto del token de ingestión y de lectura del colector, y de claves Supabase. |
| `MYADMIN_TELEMETRY_ENV` | `staging`, `development` o `production`, idéntico al ámbito registrado en el colector. |
| `MYADMIN_TELEMETRY_INTERVAL_SECONDS` | Cadencia esperada de 30–3600 s (predeterminado 60); mantener igual al registro pull. |
| `MYADMIN_TELEMETRY_VERSION`, `MYADMIN_TELEMETRY_COMMIT` | Etiquetas públicas de build opcionales; sin configurar se indica `unknown`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Variables server-side provistas por Supabase, nunca remitidas al colector. |

El gateway tiene `verify_jwt=false` **sólo para esta función** porque el
colector no presenta un JWT de usuario. La función verifica su Bearer
dedicado en tiempo constante antes de iniciar cualquier RPC; ni el JWT
normal del usuario ni una solicitud sin credencial dan acceso. No concede
CORS, no admite rutas extra y no devuelve errores internos.

En MyAdmin Cloud registrar el ámbito, sólo las métricas indicadas y
dependencia `supabase`. Configurar el destino estático
`https://<project-ref>.supabase.co/functions/v1/myadmin-telemetry` con el
token privado correspondiente (la allowlist exacta necesita la PR del
colector). El frontend nunca debe solicitar este endpoint. A intervalo 60 s,
se esperan hasta 1.440 consultas al día; ajustar tras revisar las cuotas
del proyecto. No se crea un servidor facturable adicional.

Para detener la integración: desactivar `MYADMIN_TELEMETRY_ENABLED` y retirar
el destino del registro pull. No borra ningún viaje ni historial.

## Verificación sin producción

- `node --test supabase/functions/myadmin-telemetry/handler_test.ts`: credenciales,
  desactivación, errores, formato, anonimización, deduplicación, cache/frescura.
- `npm run test:db` utiliza la base aislada existente y añade
  `supabase/tests/myadmin-telemetry.sql` con roles y registros sintéticos.
- En staging comprobar 404 desactivado, 401 sin token, 405 otros métodos,
  200 con autorización y 503 ante dependencia indisponible. No usar secretos
  reales ni datos de producción en pruebas. Ver la
  [documentación de autenticación de Edge Functions](https://supabase.com/docs/guides/functions/auth).
