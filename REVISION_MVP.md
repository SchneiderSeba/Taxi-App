# Taxi-App · Revisión del MVP

**Fecha:** 20 de diciembre de 2026 · **Base:** [`37b3c73`](https://github.com/SchneiderSeba/Taxi-App/tree/37b3c733ecfdfc1fac35cc3fb0cc5cea25b56364)

## Decisión de producto

**Primero cerraría el flujo de reserva, viaje y cobro. Después, probaría Traccar para que el pasajero vea llegar su taxi.** La app ya ofrece una base útil para un conductor independiente o una pequeña central: solicitud desde el cliente, panel del conductor, mapas, gastos e integración de pagos. La próxima entrega debería completar ese recorrido de punta a punta, no añadir despacho automático ni otro backend general.

**Alcance:** revisión estática del frontend React/Vite, servicios Supabase, Edge Functions, migraciones y documentación del commit indicado. Los hallazgos describen el código versionado, no una prueba de vulnerabilidad ni el estado de producción. No se consultaron datos privados, se ejecutaron cobros, se probaron dispositivos ni se modificó infraestructura. Las rutas de demo no se pudieron verificar con la consulta web. La evidencia histórica en [TODO.md](TODO.md) no se toma como resultado nuevo de CI, Advisor ni auditoría de dependencias.

## 1. Seguridad, privacidad y continuidad

| Prioridad | Hallazgo y evidencia | Mejora y criterio de aceptación |
| --- | --- | --- |
| P0 | El retorno muestra «Pago aprobado» a partir del estado de navegación, sin esperar al resultado verificado. La consulta de resultado no comprueba que quien consulta sea el pasajero de ese viaje. [Pantalla](src/components/Payment.tsx#L12-L53), [conciliación SQL](supabase/migrations/20261007201929_reconcile_production_security_and_schema.sql#L166-L187). | Mostrar «verificando» hasta que el servidor confirme estado y pertenencia. Ligar el retorno a una intención interna con acceso por sesión o permiso temporal de alcance mínimo. Un retorno inconcluso no genera recibo; otro usuario no puede ver el resultado. |
| P0 | Las funciones de cobro tienen controles incompletos. El webhook consulta a Mercado Pago y hace upsert por identificador, dos buenas bases, pero no verifica la autenticidad de la notificación ni concilia los datos recibidos con una intención de pago interna. La creación de preferencias tampoco comprueba una sesión o permiso de pago dedicado. [Preferencia](supabase/functions/create-preference-mp/index.ts), [webhook](supabase/functions/mp-webhook/index.ts), [configuración](supabase/config.toml). | Verificar notificaciones con el mecanismo oficial del proveedor y ligar cobro, reserva, pasajero, importe y moneda del servidor. Aplicar límites de uso, registrar sólo datos necesarios y manejar reenvíos y devoluciones. Probar en sandbox que una notificación inválida no escribe, que los reintentos no duplican el cobro y que los importes discrepantes quedan en revisión. [Mercado Pago: Webhooks y firma](https://www.mercadopago.com.ar/developers/en/news/2024/01/11/Webhooks-Notifications-Simulator-and-Secret-Signature). |
| P0 antes de GPS | La cuenta de cliente ya existe, pero el flujo invitado guarda su identificador en el navegador; la reserva y la consulta de la última solicitud no tienen una sesión invitada independiente del identificador. El catálogo no necesita publicar la posición del vehículo. [Cliente](src/components/CustomerView.tsx#L67-L95), [RPC de clientes](supabase/migrations/20261003093013_add_customer_accounts_and_secure_profiles.sql#L56-L142). | Para el primer piloto, exigir cliente autenticado para ver ubicación o historial detallado. Si se conserva invitado, emitir permisos revocables por reserva, separar identidad de credencial, limitar solicitudes y validar entradas en servidor. Probar invitado, pasajero dueño, otro pasajero y conductor asignado; nunca convertir un identificador de dispositivo o viaje en permiso. |
| P1 | La conciliación ya activa RLS, quita acceso a tablas para `anon` y deja RPC explícitas. El rol de conductor que usa el frontend proviene de la existencia del perfil; las reglas de escritura sobre viajes necesitan además proteger actor, columnas y transiciones en base de datos. [AuthProvider](src/features/auth/AuthProvider.tsx#L41-L73), [políticas y permisos](supabase/migrations/20261007201929_reconcile_production_security_and_schema.sql#L57-L66). | Probar el aislamiento con perfiles y sesiones distintos, no sólo con pantallas. Concentrar cambios sensibles en operaciones con autorización por rol y reserva, y retirar las escrituras directas correspondientes cuando migren todos los clientes. |

No habilitar pagos reales hasta pasar un recorrido sandbox completo. Si se implementa GPS, informar cuándo se comparte, permitir parar, definir borrado y retención, y excluir coordenadas, teléfonos y tokens de logs y analítica. Preparar una demo separada con datos ficticios. El mismo aislamiento vale para suscripciones en vivo, no sólo para consultas HTTP.

**Implementación del punto 1:** [reservas](src/features/trips/README.md), [confirmación de pagos](src/features/payments/README.md) y [permisos y conciliación del webhook](supabase/functions/README.md). Se cubren autenticación, aislamiento, límites, transiciones y verificación del cobro en código y pruebas locales. La activación en staging con credenciales sandbox y la verificación con el proveedor siguen siendo puertas de salida; no se habilita el cobro real. El GPS y su política de retención no se incorporan en este punto.

## 2. Integridad de los datos y lógica del negocio

| Prioridad | Evidencia | Cambio verificable |
| --- | --- | --- |
| P0 | Aceptar escribe `completed`; los reportes lo suman como ingreso y pagos lo usa como condición. La UI dice USD y la preferencia envía ARS. [Tarjeta del conductor](src/components/TripCard.tsx#L65-L88), [campo de tarifa](src/components/TripCard.tsx#L162-L169), [reporte](src/components/EarningsReport.tsx#L12-L45), [preferencia](supabase/functions/create-preference-mp/index.ts#L30-L55). | Separar solicitud, aceptación, en camino, llegada, viaje en curso, finalización y cancelación/no presentación. Diferenciar tarifa cotizada, servicio prestado, cobrado y reembolsado; elegir moneda por operación y usarla en UI, recibo y reportes. No convertir todos los `completed` históricos en viajes realizados: conservar origen legado y migrar sólo con evidencia. |
| P0 | El servicio cambia estado y tarifa con un UPDATE directo y la validación del formulario no controla carreras. [Servicio](src/features/trips/trip.service.ts#L33-L50), [esquema](supabase/migrations/20260926000302_initial_schema.sql#L15-L29). | Usar una transición transaccional con actor, estado esperado, clave de idempotencia e historial. Aceptación y ocupación deben quedar en una operación; dos acciones simultáneas incompatibles no pueden prosperar. Definir cancelación y expiración, y cuándo se puede corregir una tarifa. |
| P1 | El horario solicitado sigue siendo texto; el cliente rotula como «Última actualización» la fecha de creación, y los reportes mezclan cortes UTC y calendario local. [Solicitud](src/features/drivers/driver.service.ts#L67-L78), [tarjeta](src/components/CustomerTripCard.tsx#L75-L79), [reporte](src/components/EarningsReport.tsx#L27-L76). | Guardar fecha programada, zona operativa y tiempos por transición. Mostrar «solicitado» y «actualizado» por separado. Cubrir medianoche, cambio de mes y horario de verano; si un horario legado es ambiguo, no inventar una fecha. |

**✅ Implementado en la rama de revisión:** ciclo transaccional, auditoría, ocupación, vencimiento, horarios de Buenos Aires y tarifa en ARS separada del servicio y cobro. No se reclasificaron viajes históricos ambiguos. Ver [viajes](src/features/trips/README.md) y [pagos](src/features/payments/README.md).

## 3. Rendimiento y eficiencia

| Orden | Cambio | Cómo medirlo |
| --- | --- | --- |
| 1 | La vista cliente consulta conductores cada 30 s y la última solicitud cada 10 s cuando tiene identificador, aun sin solicitud activa. Mantener el listado con actualización de baja frecuencia y activar la suscripción privada sólo por reserva activa, con recarga inicial/al reconectar, retroceso progresivo si falla y pausa cuando corresponda. [Cliente](src/components/CustomerView.tsx#L123-L154), [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization). | En reposo no hay consulta periódica de viaje inexistente. En un corte y reconexión se recupera el último estado y no aparece el de otra reserva. |
| 2 | Cada cambio Realtime del conductor refresca toda la lista; la consulta usa todas las columnas sin paginación explícita. Proyectar campos, separar activas de historial paginado por fecha e ID y aplicar cambios puntuales o invalidaciones acotadas. [Provider](src/features/trips/TripsProvider.tsx#L14-L40), [servicio](src/features/trips/trip.service.ts#L8-L15). | Medir solicitudes, filas y bytes por cambio con un historial sintético grande; verificar que la paginación no omita ni repita filas. |
| 3 | Cargar mapa y librerías sólo donde aportan valor, reutilizar la instancia mientras la vista siga abierta y separar consulta de ruta de movimiento del marcador. [Mapa](src/components/Maps/GoogleMainMap.tsx#L16-L62), [cargador](src/lib/GoogleMapsServices.ts). | Medir peso por ruta, cantidad de consultas a Maps y rendimiento móvil. Un punto GPS nuevo no debe disparar otra consulta de ruta por sí solo. Definir cuotas y alertas antes de activar ETA. |

**✅ Implementado en la rama de revisión:** suscripción por reserva activa y fallback, historial con cursor y proyección, y mapa a demanda. Pendiente medir WebSockets reales, rendimiento móvil y consumo de Maps en un entorno de prueba. Ver [pasajero](src/features/customer/README.md) y [mapas](src/components/Maps/README.md).

## 4. Legibilidad, duplicación y responsabilidades

1. ✅ **Cliente:** separamos identidad, catálogo, reserva y formulario. El estado se aísla por sesión y conserva [NewTripForm](src/components/NewTripForm.tsx).
2. ✅ **Viajes y finanzas:** contrato compartido de estados e importes, totales comprobables por moneda verificada y gastos manuales por separado.
3. ✅ **Interfaz:** estados de carga, error y reintento; próxima acción visible en móvil, línea de tiempo para el pasajero, estado y hora junto al mapa, foco y Escape, y fondo animado opcional.
4. ✅ **Pruebas y documentación:** CI, migraciones desde cero, pruebas de permisos/contratos SQL y navegador con API simulada. [Alta administrativa](src/features/auth/README.md) documentada. **Pendiente en staging:** alta con Auth real y flujo completo de cobro sandbox siguiendo la [lista de verificación](supabase/tests/STAGING.md).

## 5. Entidades, relaciones y campos

| Entidad | Estado y alcance |
| --- | --- |
| Reserva, puntos y eventos | ✅ Modelo y contrato: origen/destino explícitos con referencia del lugar cuando se elige una sugerencia. Se conserva texto manual/histórico; al aceptar se captura el vehículo asignado y se agrega el evento inicial para reservas nuevas. |
| Intenciones, pagos y eventos | ✅ Se reutiliza el modelo verificado de los puntos 1–2: una intención, distintos intentos y eventos auditados. Siguen separados moneda, monto, devoluciones y gastos; sin activar cobros reales. |
| Vehículo y dispositivo | ✅ Asignaciones temporales privadas, exclusivas y auditadas; se puede cerrar una asignación o revocar un dispositivo sin cambiar el vehículo documentado en viajes previos. Aprovisionamiento por operaciones de servidor, no desde el catálogo público. |
| Seguimiento y vista del pasajero | ✅ Base para un piloto: sesión voluntaria durante la aproximación, última ubicación separada del resto de los datos, hora de medición y recepción. Sólo el pasajero autenticado de ese viaje puede consultar una lectura reciente. Se retira al detener, llegar o revocar; sin trayectoria pública. **Pendiente del punto 8:** conectar el origen de GPS, configurar el borrado en staging y validar el piloto. |

## 6. Negocio e infraestructura

- **Piloto propuesto:** un conductor o una pequeña central, una zona y una moneda de operación, con uno o dos conductores de prueba. Definir cuándo se cobra y qué pasa si se cancela. Medir reservas terminadas, cancelaciones, contactos «¿dónde está el taxi?» y tiempo para resolver discrepancias de cobro. No intentar competir por cantidad de conductores antes de validar ese flujo.
- **Mantener pocas piezas:** Vite como frontend estático, Supabase como autoridad de identidad/reserva/pagos y Maps para rutas. El script `start` usa Vite preview; si sigue siendo el servidor de operación, pasar a hosting estático o un servidor apropiado con fallback de SPA para enlaces directos. Separar ambiente de prueba, credenciales y datos.
- **Recuperación:** el [runbook](RECUPERAR_PRODUCCION.md#L1-L14) referencia una migración que no figura en el árbol revisado. El [README](README.md#L363-L384) apunta a la cadena de migraciones. Usar esa cadena como fuente, verificar configuración de Realtime en staging, ensayar restauración y documentar salud/alertas y rollback. El TODO contiene un conflicto histórico sobre `get_payment_result`: su definición sí aparece versionada; el despliegue actual no fue comprobado. Repetir auditoría de dependencias sobre el lockfile antes de decidir versiones, en vez de tratar los avisos históricos como vigentes.

## 7. IA: sólo si mejora una métrica

No la pondría en el camino de reservas, GPS, cobros o asignaciones del primer MVP. Con suficiente historial confirmado podría probarse una calibración de ETA contra el estimador de Maps, separando horas pico y zonas y midiendo error absoluto mediano y p90. Para soporte, probar antes un resumen determinista de cambios de estado. No enviar trazas, medios de contacto ni datos de pago a un modelo.

## 8. Traccar: viable, con alcance acotado

**Sí. Sirve para obtener la posición real de un taxi, recuperar lecturas recogidas durante cortes de red si el dispositivo las guarda, y detectar entradas en una zona.** No reemplaza Supabase ni el motor de rutas. El mapa actual traza una ruta **entre dos direcciones**; no muestra dónde está el taxi ni calcula cuánto tarda desde su posición actual. [Mapa actual](src/components/Maps/GoogleMainMap.tsx#L22-L46), [API de Traccar](https://www.traccar.org/traccar-api/), [reenvío](https://www.traccar.org/forward/), [buffer del cliente](https://www.traccar.org/client-configuration/).

| Alternativa | Cuándo conviene | Límite |
| --- | --- | --- |
| GPS del navegador + Supabase | Validar primero el valor del marcador con conductor en primer plano, sin incorporar infraestructura. | No prometer seguimiento con pantalla bloqueada o en segundo plano. |
| Traccar Client o rastreador dedicado + Traccar | Si el piloto necesita operación fiable durante el recorrido, recuperación tras cortes o equipos montados en vehículos. **Es la opción que probaría si el taxi debe seguir visible con pantalla bloqueada.** | Requiere aprovisionamiento y operación. Medir en teléfonos/modelos reales; el buffer sólo recupera puntos que el dispositivo logró capturar. |
| App móvil nativa propia | Cuando el uso real justifique unir estados, navegación y GPS en una sola app del conductor. | Mayor coste de desarrollo, permisos, batería y mantenimiento; no es requisito para el piloto. |

### Primera entrega: «Ver llegar mi taxi»

```text
Teléfono del conductor o rastreador → Traccar
  → adaptador privado (identidad, deduplicación, permisos por viaje)
  → Supabase (última posición autorizada / canal privado)
  → pasajero de esa reserva: marcador + antigüedad + ETA si hay señal reciente
                                   ↘ motor de rutas: posición actual → recogida
```

1. Al pasar a **en camino**, habilitar el seguimiento sólo al pasajero de la reserva. Empezar con un dispositivo y datos ficticios. Deshabilitarlo cuando el taxi llegue a la recogida, se cancele o venza el permiso; extenderlo al viaje en curso sólo si un piloto demuestra valor y se vuelve a evaluar el alcance de privacidad. No emitir ubicación en el listado público, fuera del viaje o en el turno privado del conductor. Si el dispositivo transmite al servidor fuera de un viaje, definir y verificar que no se retengan datos innecesarios en ese servidor, no sólo en Supabase.
2. Validar asignación vigente, coordenadas y fechas; deduplicar por fuente y evento/posición, conservar el momento de medición y no mover el marcador hacia atrás por eventos tardíos. Verificar revocación en servidor y que un canal ya abierto deje de recibir datos al finalizar. Traccar y sus credenciales quedan detrás del adaptador; si un dispositivo físico necesita un puerto público, exponer sólo la ingesta necesaria. Mantener el último punto con hora y aviso de atraso, no inventar una trayectoria durante un hueco. Reconciliar fallos de entrega cuando sea necesario: el reenvío tiene reintentos acotados.
3. Calcular ETA desde una lectura reciente hasta la recogida, con cadencia y presupuesto propios. Empezar, por ejemplo, con un refresco GPS cada 5–10 s y recalcular ETA cada 30–60 s o ante un cambio material; son valores a medir, no garantías. Ante señal vieja, retirar el ETA en vivo y ofrecer el estado manual. Una geocerca puede sugerir «cerca de la recogida», pero no confirma que se recogió al pasajero ni dispara un cobro. [Google Routes](https://developers.google.com/maps/documentation/routes/compute-route-over), [geocercas de Traccar](https://www.traccar.org/geofences/).
4. **Criterio para avanzar:** en staging, hacer un viaje simulado y uno con teléfono de prueba, con pantalla bloqueada, pérdida de red, reconexión, duplicados y cancelación. Medir latencia visible (mediana/p95), huecos, error del ETA, batería y costo por viaje. Como metas iniciales: posición visible en menos de 15 s en p95 con red normal, aviso si no hay señal reciente en 30 s, ningún punto nuevo visible tras llegar/cancelar y ninguna ubicación accesible por otra cuenta. El conductor debe poder avanzar manualmente aunque Traccar esté caído.

**Qué reutilizar de FleetTrack:** la separación entre telemetría y reglas del producto, eventos tardíos y deduplicación. No copiar toda su infraestructura de flotas ni su reconstrucción al MVP de Taxi-App. Reconstruir trayectos históricos o despachar al conductor más cercano son proyectos posteriores; el primero requiere tratar lo estimado como estimado y el segundo necesita disponibilidad y asignación operativas.

## 9. Sistema visual y usabilidad

**Objetivo:** que el pasajero y el chofer puedan reconocer las mismas acciones y señales en reservas, viajes, perfil, gastos, reportes y pagos sin tener que aprender cada pantalla por separado. Mantener el verde actual y los modos claro y oscuro; no rediseñar la marca.

1. ✅ **Base visual compartida.** Definir tokens para fondo, paneles, campos, texto, borde, acento verde y estados. Reusar las mismas variantes de botones, tarjetas, etiquetas, diálogos, búsquedas, barras de filtros y mensajes de error. Una acción principal por vista; las secundarias y las destructivas no compiten con ella.
2. ✅ **Jerarquía del chofer.** Dar prioridad al viaje que necesita una acción. Mostrar origen, destino y hora juntos y permitir ir de historial a gestión sin perder el contexto. ✅ En Perfil → Historial: Todos, Pendientes y en curso, Finalizados y Otros cierres; búsqueda parcial por nombre, ruta o número, indiferente a acentos y mayúsculas; limpiar, reintentar y paginar.
3. ✅ **Orientación del pasajero.** Usar las mismas etiquetas para cada estado, indicar qué pasa después de reservar y distinguir «ruta estimada», «sin señal reciente» y «posición medida» cuando el piloto GPS esté activo. En pagos, separar estado de importe y decir qué puede hacer el pasajero si queda en verificación.
4. ✅ **Microinteracciones.** Conservar filtros al volver de un detalle, mostrar un estado vacío distinto de un error, colocar confirmaciones junto a la acción, etiquetar iconos y ofrecer un acceso rápido de regreso al viaje activo. En móvil el orden de tabulación tiene que coincidir con el orden visual; los filtros se apilan antes de comprimir el texto.
5. **Criterios de aceptación.** Revisar pantallas principales en claro y oscuro a 360 px y escritorio sin desbordamientos. Navegar los flujos principales sólo con teclado, comprobar foco/Escape y verificar que ningún estado dependa sólo del color. Probar con datos ficticios: hallar un viaje antiguo por texto parcial, ver los pendientes, volver de un detalle sin perder filtros y recuperar una vista tras un fallo de red.

**Entrega:** tokens y uso en [el sistema visual](src/shared/ui/README.md); pantallas de pasajero y conductor, viajes, perfiles, costos, reportes y pagos. Los filtros se conservan al volver dentro de la sesión, sin persistir texto personal en URLs ni almacenamiento. El mapa se identifica como estimación hasta que se habilite el piloto: los estados de GPS en vivo quedan en el punto 8.

## Orden recomendado

1. **Cerrar estados, moneda y cobros verificables**; reparar la documentación de recuperación y establecer verificaciones mínimas de release.
2. **Entregar el ciclo de reserva completo**: aceptación, cancelación, expiración e historial, con aislamiento y pruebas de concurrencia.
3. **Probar «Ver llegar mi taxi»** con el camino más simple; pasar a Traccar cuando se confirme que el segundo plano o un dispositivo dedicado hace diferencia.
4. **Optimizar después de medir**: ajuste del ETA, notificaciones de llegada y costos de operación. Los puntos anteriores no se marcan implementados por haberlos descrito aquí.
