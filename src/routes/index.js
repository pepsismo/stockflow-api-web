const express = require('express');
const db = require('../config/db');
const authRoutes = require('./auth.routes');
const categoriasRoutes = require('./categorias.routes');
const proveedoresRoutes = require('./proveedores.routes');
const productosRoutes = require('./productos.routes');
const movimientosRoutes = require('./movimientos.routes');

const router = express.Router();

router.get('/health', async (req, res) => {
  try {
    await db.query('SELECT 1 AS ok');
    return res.status(200).json({
      ok: true,
      service: 'StockFlow REST API',
      status: 'up',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      service: 'StockFlow REST API',
      status: 'degraded',
      database: 'disconnected',
      message: 'No se pudo conectar a la base de datos PostgreSQL (Supabase).',
    });
  }
});

router.get('/resumen', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM productos) AS total_productos,
        (SELECT COUNT(*) FROM productos WHERE stock <= stock_minimo) AS productos_stock_bajo,
        (SELECT COALESCE(SUM(stock), 0) FROM productos) AS unidades_en_stock,
        (SELECT COALESCE(SUM(precio * stock), 0) FROM productos) AS valor_inventario,
        (SELECT COUNT(*) FROM categorias) AS total_categorias,
        (SELECT COUNT(*) FROM proveedores) AS total_proveedores,
        (SELECT COUNT(*) FROM movimientos_inventario) AS total_movimientos
    `);

    return res.status(200).json({
      ok: true,
      data: rows[0],
    });
  } catch (err) {
    return next(err);
  }
});

router.use('/auth', authRoutes);
router.use('/categorias', categoriasRoutes);
router.use('/proveedores', proveedoresRoutes);
router.use('/productos', productosRoutes);
router.use('/movimientos', movimientosRoutes);

module.exports = router;
