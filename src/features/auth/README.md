# Identidad y alta de conductores

La sesión de Supabase Auth acredita identidad, no concede el rol conductor. Al
iniciar, la app comprueba si el UUID autenticado tiene un perfil existente en
`public."UsersProfile"`. Sin ese perfil, el usuario entra como pasajero. La UI
no reutiliza el tipo de la cuenta anterior mientras resuelve una nueva sesión.

## Alta administrativa (primero en staging)

1. Verificá en **Authentication → Users** la cuenta aprobada por el operador y
   copiá su UUID. No tomes el identificador de datos editables del usuario.
2. Como administrador del proyecto, en **Table Editor → UsersProfile**, creá
   una fila con `owner_id` igual a ese UUID, `username`, el `email` de la
   cuenta verificada, `carModel`, `carPlate` y `available = false`. No
   reemplaces un perfil existente: revisá el dueño y la matrícula primero.
3. Pedile al conductor que cierre y vuelva a iniciar sesión; probá
   `/driver/trips` con esa cuenta y confirmá que ve sólo sus viajes. Revisá
   que con una cuenta pasajera no se pueda entrar al panel ni insertar un
   perfil en UsersProfile. Usá sólo datos ficticios en staging.
4. Al aprobar la salida al catálogo, el operador o el conductor habilita
   disponibilidad. Antes de habilitarla confirmá qué campos públicos se muestran
   y que no se exponen datos privados.

No concedas permisos de INSERT sobre la tabla a usuarios autenticados ni uses
el registro público como alta de conductores. `npm run test:db` prueba el
contrato de permisos con dos cuentas sintéticas; no reemplaza la comprobación
del login real de staging.

## Punto 9: acceso y tema

Los accesos de pasajeros y conductores comparten estilos, campos etiquetados y un selector de tema persistente para todas las rutas. No cambia la autenticación ni la redirección después del acceso.

## Recuperación de la consulta de perfil

Si la sesión está autenticada pero la consulta de perfil falla, el tipo de
cuenta queda sin confirmar: no se presupone que sea pasajero ni se cambia la
URL solicitada. La pantalla de recuperación permite volver a consultar el
perfil sin iniciar sesión otra vez o cerrar la sesión. Al recuperar la
conexión, la app reintenta automáticamente una consulta fallida. Sólo al
confirmar el perfil se habilita el espacio correspondiente. No se modifican
las políticas de Supabase ni se usa un rol de metadatos o de caché. Los
resultados obsoletos se descartan al cambiar de cuenta.
