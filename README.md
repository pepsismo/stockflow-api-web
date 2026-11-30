# StockFlow — Sistema Web y API REST Adaptable a Aplicaciones

Sistema completo de gestión de inventario desarrollado con **Node.js (Express)**, **PostgreSQL (Supabase)**, **JWT + bcrypt** y un frontend en **HTML5, CSS3 y JavaScript (fetch)**.

La API REST está diseñada bajo el patrón stateless (`Authorization: Bearer <token>`) con CORS configurable y respuestas JSON uniformes, por lo que puede consumirse directamente tanto desde el cliente web incluido como desde aplicaciones móviles (Flutter, React Native, Android, iOS, Ionic/Capacitor) o de escritorio.

---

## Cumplimiento de Requerimientos

1. **Base de datos PostgreSQL en Supabase (6 tablas relacionadas con PK y FK)**:
   - `roles` (`id` PK)
   - `usuarios` (`id` PK, `rol_id` FK -> `roles.id`)
   - `categorias` (`id` PK)
   - `proveedores` (`id` PK)
   - `productos` (`id` PK, `categoria_id` FK -> `categorias.id`, `proveedor_id` FK -> `proveedores.id`, `usuario_id` FK -> `usuarios.id`)
   - `movimientos_inventario` (`id` PK, `producto_id` FK -> `productos.id`, `usuario_id` FK -> `usuarios.id`)
2. **Autenticación con `bcrypt` y JWT**:
   - Registro (`POST /api/auth/register`) e inicio de sesión (`POST /api/auth/login`) con contraseñas encriptadas mediante `bcrypt`.
   - Todas las rutas de **alta (`POST`)**, **modificación (`PUT`)** y **baja (`DELETE`)** requieren sesión iniciada (token Bearer válido; devuelven `401` si falta o es inválido).
3. **4 CRUDs completos** (supera el mínimo de 3):
   - Categorías (`/api/categorias`)
   - Proveedores (`/api/proveedores`)
   - Productos (`/api/productos`)
   - Movimientos de inventario (`/api/movimientos`, con actualización transaccional del stock)
4. **API REST robusta en Express**:
   - Consultas parametrizadas con `pg` (`$1, $2, ...`).
   - Validación estricta de tipos, rangos, formatos y claves foráneas.
   - Códigos HTTP semánticos: `200`, `201`, `400`, `401`, `404`, `500`.
5. **Interfaz web (HTML, CSS y JS con `fetch`)**:
   - Dashboard con KPIs, alertas de stock bajo, gestión de sesión y CRUDs interactivos sin dependencias externas.
6. **Colección de Postman**:
   - Archivo [`postman/StockFlow_API.postman_collection.json`](postman/StockFlow_API.postman_collection.json) con todos los endpoints, scripts de prueba automáticos y casos de error (`400`, `401`, `404`).

---

## Instalación y Puesta en Marcha

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Copiá `.env.example` a `.env` y pegá tu `DATABASE_URL` de Supabase (recomendado: **Session Pooler** en *Supabase Dashboard → Connect*):

```bash
copy .env.example .env
```

### 3. Crear la base de datos y cargar datos iniciales

**Opción A (automática con Node.js):**

```bash
npm run db:init
```

Esto ejecuta `database/schema.sql` en tu proyecto de Supabase y crea el usuario administrador demo:
- **Email:** `admin@stockflow.com`
- **Contraseña:** `Admin123!`

**Opción B (manual en Supabase SQL Editor):**
Pegá y ejecutá el contenido de `database/schema.sql` en el **SQL Editor** de Supabase y luego registrá un usuario desde la web o `POST /api/auth/register`.

### 4. Iniciar el servidor

```bash
npm start
# o con recarga automática:
npm run dev
```

- **Interfaz Web:** `http://localhost:3000`
- **API REST Base:** `http://localhost:3000/api`
- **Healthcheck:** `http://localhost:3000/api/health`

---

## Endpoints de la API REST

### Autenticación y Estado
| Método | Ruta | Sesión | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Pública | Verifica estado del servidor y conexión a Supabase PostgreSQL |
| `GET` | `/api/resumen` | Pública | KPIs para dashboard web o app móvil |
| `POST` | `/api/auth/register` | Pública | Registro de usuario (hash `bcrypt`) -> `201` |
| `POST` | `/api/auth/login` | Pública | Login con verificación `bcrypt` y entrega de JWT -> `200` |
| `GET` | `/api/auth/me` | Requerida | Perfil del usuario autenticado -> `200` |
| `POST` | `/api/auth/logout` | Requerida | Cierre de sesión -> `200` |

### CRUDs (`/api/categorias`, `/api/proveedores`, `/api/productos`, `/api/movimientos`)
| Método | Ruta | Sesión | Códigos HTTP |
| --- | --- | --- | --- |
| `GET` | `/api/<recurso>` | Pública | `200`, `400`, `500` |
| `GET` | `/api/<recurso>/:id` | Pública | `200`, `400`, `404`, `500` |
| `POST` | `/api/<recurso>` | **Requerida** | `201`, `400`, `401`, `404`, `500` |
| `PUT` | `/api/<recurso>/:id` | **Requerida** | `200`, `400`, `401`, `404`, `500` |
| `DELETE` | `/api/<recurso>/:id` | **Requerida** | `200`, `400`, `401`, `404`, `500` |

---

## Cómo adaptar el cliente a una App Móvil o Externa

1. Configurar `CORS_ORIGIN` en `.env` con el origen de tu app (o `*` en desarrollo).
2. Hacer `POST /api/auth/login` y guardar `data.access_token` en el almacenamiento seguro del dispositivo (SecureStore / Keychain / SharedPreferences).
3. Enviar el header `Authorization: Bearer <token>` en cada petición `POST`, `PUT`, `DELETE` y `GET /api/auth/me`.
4. En el cliente web (`public/js/api.js`), si se aloja el frontend por separado, basta definir `window.STOCKFLOW_API_URL = 'https://tu-servidor/api'`.

---

## Pruebas

### Pruebas automatizadas de la API (sin requerir conexión a Supabase)

```bash
npm test
```

### Pruebas con Postman

1. Abrí Postman -> **Import** -> seleccioná `postman/StockFlow_API.postman_collection.json`.
2. Asegurate de tener el servidor corriendo (`npm start`) y `DATABASE_URL` apuntando a Supabase (`npm run db:init` si aún no cargaste el esquema).
3. Ejecutá la colección completa con **Collection Runner** o request por request (el login guarda automáticamente la variable `{{token}}`).
