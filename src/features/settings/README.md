# Configuración de gastos

La entidad existente PostgreSQL `public.usersettings` es la fuente de verdad: una fila por `owner_id` único, enlazado a `auth.users`, con políticas RLS de lectura, inserción y actualización únicamente del propietario. El primer acceso en línea sin fila inicializa los valores por defecto de la base sin reemplazar otra configuración concurrente. El guardado confirma la fila devuelta por la base.

La caché versionada únicamente contiene valores confirmados, separados por identificador de cuenta. No se leen ni importan valores antiguos sin propietario. Solo si no hay conectividad se consulta esa copia, en modo lectura; no se guarda configuración ni se registran cargas con valores de caché. Los errores SQL/permisos no se ocultan con caché. Al reconectar se consulta PostgreSQL nuevamente. Se requiere una sesión de conductor ya reconocida; no se habilita el inicio de sesión offline.

La configuración y el historial de gastos se consultan por separado y muestran indisponibilidad en lugar de simular importes cero. La pantalla no conserva datos ni formularios de otra cuenta.
