<div align="center">

# 🚖 Taxi App

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=white" alt="React"/>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase"/>
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind"/>
</p>

<p align="center">
  <strong>Aplicación completa para gestión de viajes de taxi</strong><br/>
  Conecta conductores con clientes de forma directa y eficiente
</p>

<p align="center">
  <a href="https://taxi-app-production.up.railway.app/driver" target="_blank">
    <img src="https://img.shields.io/badge/🚗_Demo_Conductor-Ver_App-10B981?style=for-the-badge" alt="Demo Conductor"/>
  </a>
  <a href="https://taxi-app-production.up.railway.app/customer" target="_blank">
    <img src="https://img.shields.io/badge/👤_Demo_Cliente-Ver_App-3B82F6?style=for-the-badge" alt="Demo Cliente"/>
  </a>
</p>

</div>

---

## 📌 Características principales

<table>
<tr>
<td width="50%" valign="top">

### 🚗 Para Conductores (Autenticados)

- ✨ **Autenticación con Google OAuth**  
  Inicio de sesión rápido y seguro
  
- 🚕 **Gestión completa de viajes**  
  Registro, aceptación y cancelación
  
- 💰 **Control de ingresos en tiempo real**  
  Seguimiento de ganancias por viaje
  
- 📉 **Registro de gastos operativos**  
  Combustible, mantenimiento, peajes
  
- 📊 **Dashboard con estadísticas**  
  Ganancias netas vs. gastos
  
- 👤 **Perfil personalizable**  
  Avatar, vehículo, disponibilidad
  
- 🔔 **Actualizaciones en tiempo real**  
  Supabase Realtime
  
- 📱 **Diseño responsive**  
  Móviles, tablets y desktop

</td>
<td width="50%" valign="top">

### 👥 Para Clientes

- 🔍 **Exploración de conductores**  
  Lista completa con información detallada
  
- 🚗 **Solicitud sin registro**  
  Sistema anónimo con ID único

- 🔐 **Cuenta de pasajero opcional**
  Login persistente y perfil sincronizado
  
- 📍 **Seguimiento en tiempo real**  
  Estado: pendiente/aceptado/cancelado
  
- 💵 **Precio transparente**  
  Ver costo al aprobar viaje
  
- 🌙 **Modo oscuro**  
  Interfaz adaptable
  
- 🔒 **Privacidad garantizada**  
  Sin necesidad de cuenta
  
- ⚡ **Experiencia rápida**  
  Sin complicaciones ni esperas
  
- 🎯 **Interfaz intuitiva**  
  Fácil de usar para todos

</td>
</tr>
</table>

---

<div align="center">

## 🛠️ Stack Tecnológico

</div>

<table align="center">
<tr>
<td align="center" width="96">
<img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/react/react-original.svg" width="48" height="48" alt="React" />
<br>React 18
</td>
<td align="center" width="96">
<img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/typescript/typescript-original.svg" width="48" height="48" alt="TypeScript" />
<br>TypeScript
</td>
<td align="center" width="96">
<img src="https://www.vectorlogo.zone/logos/tailwindcss/tailwindcss-icon.svg" width="48" height="48" alt="Tailwind" />
<br>Tailwind CSS
</td>
<td align="center" width="96">
<img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/supabase/supabase-original.svg" width="48" height="48" alt="Supabase" />
<br>Supabase
</td>
<td align="center" width="96">
<img src="https://vitejs.dev/logo.svg" width="48" height="48" alt="Vite" />
<br>Vite
</td>
</tr>
</table>

<div align="center">

| Tecnología | Uso |
|:----------:|:---:|
| **React 18 + Vite** | Interfaz de usuario moderna y rápida |
| **TypeScript** | Tipado estricto para mejor mantenimiento |
| **React Router DOM** | Navegación entre vistas |
| **Tailwind CSS** | Diseño responsive y modo oscuro |
| **Supabase Auth** | Google OAuth y Magic Link |
| **Supabase Database** | PostgreSQL con Row Level Security |
| **Supabase Realtime** | Actualizaciones en tiempo real (WebSockets) |
| **Lucide React** | Iconos modernos y optimizados |

</div>

---

## 📂 Estructura del proyecto

```
src/
├── components/
│   ├── Layout.tsx              # Header con navegación y dark mode
│   ├── Login.tsx               # Autenticación con Google OAuth
│   ├── CustomerLogin.tsx       # Registro e inicio de sesión del pasajero
│   ├── CustomerProfile.tsx     # Configuración del perfil del pasajero
│   ├── TripsView.tsx           # Dashboard de viajes del conductor
│   ├── TripCard.tsx            # Card individual de viaje
│   ├── ProfileView.tsx         # Gestión de perfil y configuración
│   ├── ProfileCard.tsx         # Visualización de datos del conductor
│   ├── CustomerView.tsx        # Interfaz pública para clientes
│   ├── AddTripModal.tsx        # Modal para agregar viajes
│   ├── EarningsReport.tsx      # Reporte de ganancias
│   └── ExpenseTracker.tsx      # Seguimiento de gastos
├── features/
│   ├── auth/                   # Sesiones, roles y rutas protegidas
│   ├── customer/               # Persistencia del perfil del pasajero
│   ├── profile/                # Perfil y finanzas del conductor
│   └── trips/                  # Estado y operaciones de viajes
├── supabase/
│   ├── client.ts               # Configuración de Supabase
│   └── database.types.ts       # Tipos generados de PostgreSQL
├── types/
│   └── index.ts                # Definiciones de tipos TypeScript
└── main.tsx                    # Punto de entrada de la app
```


---

## 🔐 Autenticación y Seguridad

### Para Conductores
Taxi App utiliza **Supabase Auth** con las siguientes opciones:

- **Google OAuth** - Inicio de sesión con cuenta de Google (principal)
- **Magic Link (email)** - Link de acceso directo sin contraseña
- **Email y contraseña** - Acceso para cuentas de conductor registradas

Cada conductor tiene un perfil único con:
- Nombre completo (obtenido de Google)
- Avatar/foto de perfil
- Modelo y patente del vehículo
- Estado de disponibilidad (disponible/no disponible)

### Para Clientes
- **Registro opcional** - Email y contraseña con sesión persistente
- **Perfil sincronizado** - Nombre y teléfono disponibles entre dispositivos
- **Modo invitado** - Sistema anónimo con customer ID almacenado en localStorage
- **Compatibilidad con privacidad** - Entrada manual si Google Places está bloqueado

### Seguridad de Datos
- **Row Level Security (RLS)** - Activo en todas las tablas públicas
- **Políticas por propietario** - Conductores y pasajeros solamente acceden a sus propias filas
- **Acceso anónimo por RPC** - `anon` no dispone de grants directos sobre tablas
- **Grants mínimos** - `authenticated` recibe únicamente las operaciones usadas por el frontend
- **Defaults seguros** - Las tablas, secuencias y funciones nuevas no se exponen automáticamente
- **Realtime con filtros** - Actualizaciones solo de datos autorizados

#### Matriz de acceso de la Data API

| Recurso | `anon` | `authenticated` |
|:--------|:-------|:----------------|
| Tablas públicas | Sin acceso directo | Acceso mínimo, sujeto a RLS por propietario |
| Conductores disponibles | RPC `list_available_drivers` | RPC `list_available_drivers` |
| Solicitar/consultar viaje | RPC limitadas | RPC limitadas y vinculadas a `auth.uid()` |
| Pagos | RPC `get_payment_result` | RPC `get_payment_result` |

Supabase Advisors puede indicar que las tablas con `SELECT` para `authenticated`
son descubribles mediante GraphQL. Esto es intencional mientras el frontend use
la Data API directamente; RLS continúa controlando las filas visibles. La tabla
`payments` permanece cerrada al acceso directo.

---

## Seguridad del MVP: reservas y cobros

- Las solicitudes de cuenta e invitado se validan y limitan en el servidor. El seguimiento de una solicitud de invitado dura 24 horas desde el mismo navegador. El checkout en línea requiere una cuenta de pasajero y una nueva tarifa confirmada en ARS.
- Ver [viajes y reservas](src/features/trips/README.md), [pagos del pasajero](src/features/payments/README.md), [configuración de Edge Functions](supabase/functions/README.md) y [revisión del MVP](REVISION_MVP.md).
- Las pruebas SQL en `supabase/tests/mvp-security.sql` necesitan una base desechable con todas las migraciones aplicadas (`psql -v ON_ERROR_STOP=1 -f supabase/tests/mvp-security.sql`). Las pruebas Deno no necesitan credenciales ni hacen cobros.

## 🧮 Funcionalidades técnicas destacadas

### Sistema de Viajes
- **Estados de viaje**: `pending` (pendiente), `completed` (aceptado), `cancelled` (cancelado)
- **Asociación conductor-cliente**: Cada viaje vincula `owner_id` (conductor) con `customer_id` (cliente)
- **Edición de precio**: Los conductores pueden establecer el precio al aceptar un viaje

### Actualizaciones en Tiempo Real
- **Supabase Realtime** para notificaciones instantáneas:
  - Conductores reciben nuevas solicitudes sin recargar
  - Clientes ven cambios de estado automáticamente
  - Lista de conductores se actualiza al cambiar disponibilidad
- **Optimización de costos**: Realtime en lugar de polling constante

### Gestión de Datos
- **Perfiles de usuario** automáticamente creados al primer login
- **Captura de metadata de Google**: nombre completo y avatar
- **Actualización inteligente**: Perfiles existentes se completan con datos faltantes
- **Estadísticas dinámicas**: Ganancias, gastos y balance calculados en tiempo real

### Experiencia Responsive
- **Mobile-first design** con Tailwind CSS
- **Touch targets** de 44px mínimo para accesibilidad
- **Breakpoints**: móvil (320px+), tablet (640px+), desktop (1024px+)
- **Dark mode** completo en toda la aplicación

---

## 🧭 Rutas de la aplicación

| Ruta | Acceso | Descripción |
|:-----|:-------|:------------|
| `/` | Pública | Redirige al área correspondiente según la sesión |
| `/customer` | Pública | Explorar conductores y solicitar viajes |
| `/customer/login` | Pública | Registro e inicio de sesión de pasajeros |
| `/customer/profile` | Pasajero autenticado | Configuración de datos personales |
| `/login` | Pública | Inicio de sesión de conductores |
| `/driver` | Conductor autenticado | Entrada al panel; redirige a `/driver/trips` |
| `/driver/trips` | Conductor autenticado | Gestión de solicitudes y viajes |
| `/driver/profile` | Conductor autenticado | Perfil, vehículo, gastos y configuración |
| `/payment` | Pública | Resultado del pago de un viaje |

Las rutas anteriores `/trips` y `/profile` se conservan como redirecciones hacia
`/driver/trips` y `/driver/profile` para mantener compatibilidad con enlaces existentes.

---

<div align="center">

## 🚧 Estado del Proyecto

<img src="https://img.shields.io/badge/Estado-Completado-10B981?style=for-the-badge" alt="Estado"/>
<img src="https://img.shields.io/badge/Versión-2.0-3B82F6?style=for-the-badge" alt="Versión"/>
<img src="https://img.shields.io/badge/Licencia-MIT-F59E0B?style=for-the-badge" alt="Licencia"/>

</div>

**✅ Versión 2.0 - Completada**  
Sistema completo de conductores y clientes, autenticación OAuth, actualizaciones en tiempo real y diseño responsive.

> 🔮 Próximas mejoras y optimizaciones se implementarán en futuras versiones.

---

<div align="center">

## 🎯 Casos de Uso

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🚗 Flujo del Conductor

```mermaid
graph TD
    A[Inicia sesión] --> B[Entra a /driver]
    B --> C[Configura perfil y vehículo]
    C --> D[Establece disponibilidad]
    D --> E[Recibe solicitudes en tiempo real]
    E --> F{Acepta viaje?}
    F -->|Sí| G[Establece precio]
    F -->|No| H[Rechaza solicitud]
    G --> I[Registra gastos]
    I --> J[Visualiza ganancias netas]
```

</td>
<td width="50%" valign="top">

### 👤 Flujo del Cliente

```mermaid
graph TD
    A[Abre la app] --> B[Explora conductores]
    B --> C[Selecciona conductor]
    C --> D[Completa formulario de viaje]
    D --> E[Envía solicitud]
    E --> F[Seguimiento en tiempo real]
    F --> G{Estado?}
    G -->|Aceptado| H[Ve precio y confirma]
    G -->|Rechazado| I[Intenta con otro conductor]
```

</td>
</tr>
</table>

1. Clonar el repositorio:
```
git clone https://github.com/SchneiderSeba/Taxi-App.git

cd taxi-app
```

2. Instalar dependencias:
```
npm i
```

3. Crear archivo `.env` con las claves de Supabase:

```env
VITE_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
VITE_PUBLIC_SUPABASE_KEY=xxxxx
VITE_PUBLIC_MERCADO_PAGO_KEY=xxxxx
VITE_PUBLIC_GOOGLEMAP_KEY=xxxxx
```

### 4️⃣ Configurar Google OAuth en Supabase

- Ir a **Authentication > Providers > Google**
- Configurar **Client ID** y **Client Secret**
- Agregar **redirect URL** autorizada

### 5️⃣ Aplicar el esquema de Supabase

El esquema no debe crearse copiando SQL manual desde el README. La fuente de
verdad está en `supabase/migrations/` e incluye tablas, claves foráneas, índices,
grants, RLS, políticas y RPC.

Para reconstruir una base local desde cero:

```bash
npx supabase start
npx supabase db reset
```

Para desplegar migraciones pendientes en un proyecto vinculado:

```bash
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push
```

Después de cualquier cambio de esquema se deben ejecutar Database Advisors y
regenerar `src/supabase/database.types.ts`.

### 6️⃣ Ejecutar en desarrollo

```bash
npm run dev
```

<div align="center">

**🎉 ¡Listo! La aplicación estará corriendo en `http://localhost:5173`**

</div>


---

## 🤝 Contribuciones

Las contribuciones son bienvenidas.  
Abrí un issue o PR si tenés ideas, correcciones o nuevas funcionalidades.

---

## 📄 Licencia

Este proyecto está bajo licencia MIT.  
Podés usarlo, modificarlo y distribuirlo libremente.

---

<div align="center">

## 🚀 Roadmap - Próximas Mejoras

</div>

<table>
<tr>
<td align="center" width="33%">

### 🔔 Notificaciones
- Push notifications
- Alertas en tiempo real
- Recordatorios

</td>
<td align="center" width="33%">

### 💳 Pagos
- Integración MercadoPago
- Pagos en línea
- Historial de transacciones

</td>
<td align="center" width="33%">

### 📊 Analytics
- Dashboard avanzado
- Gráficos de tendencias
- Reportes exportables

</td>
</tr>
<tr>
<td align="center">

### 🗺️ Mapas
- Google Maps
- Cálculo de rutas
- Estimación de distancias

</td>
<td align="center">

### ⭐ Calificaciones
- Sistema de rating
- Reviews de clientes
- Perfiles destacados

</td>
<td align="center">

### 📱 PWA
- App instalable
- Modo offline
- Notificaciones nativas

</td>
</tr>
</table>

---

<div align="center">

## 🤝 Contribuciones

<img src="https://img.shields.io/badge/Contribuciones-Bienvenidas-10B981?style=for-the-badge" alt="Contribuciones"/>

</div>

¿Quieres colaborar? ¡Genial! Sigue estos pasos:

<table>
<tr>
<td align="center" width="20%">

### 1️⃣
**Fork**  
🍴 Haz fork del proyecto

</td>
<td align="center" width="20%">

### 2️⃣
**Branch**  
🌿 Crea tu rama  
`feature/NewFeature`

</td>
<td align="center" width="20%">

### 3️⃣
**Commit**  
💾 Guarda cambios  
`git commit -m 'Add'`

</td>
<td align="center" width="20%">

### 4️⃣
**Push**  
🚀 Sube tu rama  
`git push origin`

</td>
<td align="center" width="20%">

### 5️⃣
**PR**  
📬 Abre Pull Request

</td>
</tr>
</table>

---

## 📄 Licencia

Este proyecto está bajo licencia MIT.  
Puedes usarlo, modificarlo y distribuirlo libremente.

---

<div align="center">

## 📧 Contacto

<p align="center">
  <a href="https://github.com/SchneiderSeba" target="_blank">
    <img src="https://img.shields.io/badge/GitHub-SchneiderSeba-181717?style=for-the-badge&logo=github" alt="GitHub"/>
  </a>
  <a href="https://github.com/SchneiderSeba/Taxi-App" target="_blank">
    <img src="https://img.shields.io/badge/Repositorio-Taxi--App-10B981?style=for-the-badge&logo=github" alt="Repo"/>
  </a>
</p>

**Desarrollador**: Schneider Sebastian

</div>

---

<div align="center">

### 💚 Gracias por utilizar **Taxi App**

*Hecha con dedicación para facilitar el trabajo de quienes mantienen nuestras ciudades en movimiento* 🚖

<br/>

**⭐ Si te gusta el proyecto, no olvides dejar una estrella en GitHub!**

<br/>

[![MIT License](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

</div>

### Verificar los puntos 2 y 3 del MVP

En una base **aislada**, aplicá las migraciones y corré `supabase/tests/mvp-lifecycle.sql` con `psql -v ON_ERROR_STOP=1`. La prueba aplica datos sintéticos en una transacción que revierte. `mvp-security.sql` es un test del contrato anterior: ejecutalo en una base migrada sólo hasta `20261220025139`. Para la interfaz: `npm run lint`, `npm run typecheck` y `npm run build`.

Probá en staging con dos sesiones: aceptar y completar un viaje, abrir un segundo viaje del mismo conductor, cancelar como pasajero, cortar la conexión y recuperar el estado, y navegar varias páginas del historial. Comprobá también que el mapa sólo se carga cuando lo abrís y que no recalcula la ruta cuando cambia sólo el estado. Usá credenciales, mapas y pagos de pruebas. En el despliegue, coordiná la migración con el frontend nuevo: las transiciones y la publicación Realtime anteriores no son compatibles. Aplicá y comprobá la migración y el proceso de expiración antes de abrir reservas y checkout.

## Verificación automática y staging

Con Node 24, ejecutá:

```bash
npm ci
npm run lint && npm run typecheck && npm run build
npm test && npm run test:db
npx playwright install chromium --only-shell
npm run test:browser
```

La CI ejecuta esos controles sin credenciales de producción. Las pruebas SQL
levantan PostgreSQL aislado (PGlite), aplican todas las migraciones desde cero
y comprueban los contratos de seguridad, viajes, pagos y alta administrativa.
La prueba de navegador simula Supabase para comprobar la reserva, los estados,
la cancelación y el teclado sin crear viajes reales. No certifica Auth,
Realtime, Maps ni cobros con proveedores reales.

Para dar de alta a un conductor, seguí el
[procedimiento administrativo](src/features/auth/README.md#alta-administrativa-primero-en-staging).
La [lista de verificación de staging](supabase/tests/STAGING.md) cubre el flujo hasta
el cobro de prueba, sin usar datos de producción.

### Historial y modelo de viaje

En **Perfil del conductor → Historial** podés combinar estados y búsqueda
parcial sobre todos tus viajes. Para desplegar los nuevos contratos, aplicar
primero la [migración y guía de operación](supabase/TRIP_MODEL.md) en staging.
La asignación y el seguimiento tienen pruebas sintéticas; no hay captura GPS
ni uso de Traccar habilitados en la web.

## Interfaz

Pasajero y conductor comparten el estilo gris/pizarra y esmeralda anterior al punto 9, con superficies translúcidas y modo claro/oscuro. Consultá [la guía de componentes](src/shared/ui/README.md) para mantener los estilos y patrones accesibles. En **Perfil → Historial** del conductor, la búsqueda y el estado se conservan al ir a viajes activos y volver.

## Monitoreo operativo opcional

[Integración con MyAdmin Cloud](supabase/functions/myadmin-telemetry/README.md): telemetría agregada desde una Edge Function de Supabase, desactivada por defecto y separada de pagos; no requiere secretos en el navegador.
