-- ============================================================================
-- StockFlow - Sistema Web y API REST de Gestión de Inventario
-- Base de datos MySQL (6 tablas relacionadas mediante PK y FK)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS stockflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE stockflow_db;

-- ----------------------------------------------------------------------------
-- 1. Tabla: roles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  descripcion VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Tabla: usuarios (FK -> roles)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol_id INT UNSIGNED NOT NULL DEFAULT 2,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_usuarios_rol
    FOREIGN KEY (rol_id) REFERENCES roles(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. Tabla: categorias (CRUD #1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categorias (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  descripcion VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. Tabla: proveedores (CRUD #2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS proveedores (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  cuit VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL,
  telefono VARCHAR(40) DEFAULT NULL,
  direccion VARCHAR(200) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 5. Tabla: productos (CRUD #3 - FKs -> categorias, proveedores, usuarios)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS productos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(150) NOT NULL,
  descripcion TEXT DEFAULT NULL,
  precio DECIMAL(12, 2) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  stock_minimo INT NOT NULL DEFAULT 5,
  categoria_id INT UNSIGNED NOT NULL,
  proveedor_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_productos_categoria (categoria_id),
  INDEX idx_productos_proveedor (proveedor_id),
  INDEX idx_productos_nombre (nombre),
  CONSTRAINT chk_productos_precio CHECK (precio >= 0),
  CONSTRAINT chk_productos_stock CHECK (stock >= 0),
  CONSTRAINT chk_productos_stock_minimo CHECK (stock_minimo >= 0),
  CONSTRAINT fk_productos_categoria
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_productos_proveedor
    FOREIGN KEY (proveedor_id) REFERENCES proveedores(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_productos_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. Tabla: movimientos_inventario (CRUD #4 - FKs -> productos, usuarios)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS movimientos_inventario (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  producto_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED DEFAULT NULL,
  tipo ENUM('ENTRADA', 'SALIDA', 'AJUSTE') NOT NULL,
  cantidad INT NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_movimientos_producto (producto_id),
  INDEX idx_movimientos_fecha (fecha),
  CONSTRAINT chk_movimientos_cantidad CHECK (cantidad > 0),
  CONSTRAINT fk_movimientos_producto
    FOREIGN KEY (producto_id) REFERENCES productos(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_movimientos_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================================
-- Datos iniciales (Seed)
-- ============================================================================

INSERT IGNORE INTO roles (id, nombre, descripcion) VALUES
  (1, 'ADMIN', 'Administrador del sistema con acceso completo'),
  (2, 'OPERADOR', 'Usuario autenticado con permisos de gestión de inventario');

INSERT IGNORE INTO categorias (id, nombre, descripcion) VALUES
  (1, 'Electrónica', 'Dispositivos electrónicos, periféricos y accesorios'),
  (2, 'Oficina', 'Insumos de escritorio, papelería y mobiliario'),
  (3, 'Redes y Conectividad', 'Routers, switches, cables y adaptadores de red');

INSERT IGNORE INTO proveedores (id, nombre, cuit, email, telefono, direccion) VALUES
  (1, 'TecnoSur S.A.', '30-71234567-8', 'ventas@tecnosur.com.ar', '+54 11 4555-1020', 'Av. Corrientes 1450, CABA'),
  (2, 'Distribuidora Norte SRL', '30-70987654-3', 'contacto@disnorte.com.ar', '+54 351 422-8890', 'Bv. San Juan 820, Córdoba'),
  (3, 'NetLink Mayorista', '30-71555666-9', 'pedidos@netlink.com.ar', '+54 341 440-3311', 'Av. Pellegrini 1900, Rosario');

INSERT IGNORE INTO productos (id, codigo, nombre, descripcion, precio, stock, stock_minimo, categoria_id, proveedor_id, usuario_id) VALUES
  (1, 'ELEC-001', 'Teclado Mecánico RGB', 'Teclado mecánico compacto switch táctil USB-C', 68500.00, 18, 5, 1, 1, NULL),
  (2, 'ELEC-002', 'Mouse Inalámbrico Ergonómico', 'Mouse óptico 2.4GHz y Bluetooth recargable', 29900.00, 4, 6, 1, 1, NULL),
  (3, 'OFIC-001', 'Silla Ergonómica Mesh', 'Respaldo respirable con soporte lumbar regulable', 185000.00, 7, 3, 2, 2, NULL),
  (4, 'RED-001', 'Router Wi-Fi 6 Dual Band', 'Velocidad AX1800 con 4 puertos Gigabit', 94000.00, 12, 4, 3, 3, NULL);

INSERT IGNORE INTO movimientos_inventario (id, producto_id, usuario_id, tipo, cantidad, motivo) VALUES
  (1, 1, NULL, 'ENTRADA', 20, 'Compra inicial a TecnoSur S.A.'),
  (2, 1, NULL, 'SALIDA', 2, 'Pedido interno #104'),
  (3, 2, NULL, 'ENTRADA', 10, 'Reposición trimestral'),
  (4, 2, NULL, 'SALIDA', 6, 'Despacho a sucursal centro');
