const db = require('../config/db');
const {
  isNonEmptyString,
  parsePositiveInt,
  parseNonNegativeInt,
  parseNonNegativeNumber,
} = require('../middlewares/validate.middleware');

const SELECT_PRODUCT_BASE = `
  SELECT p.id, p.codigo, p.nombre, p.descripcion, p.precio, p.stock, p.stock_minimo,
         p.categoria_id, c.nombre AS categoria_nombre,
         p.proveedor_id, pr.nombre AS proveedor_nombre,
         p.usuario_id, u.nombre AS usuario_nombre,
         p.created_at, p.updated_at
  FROM productos p
  INNER JOIN categorias c ON c.id = p.categoria_id
  INNER JOIN proveedores pr ON pr.id = p.proveedor_id
  LEFT JOIN usuarios u ON u.id = p.usuario_id
`;

function validateProductoPayload(body) {
  const {
    codigo,
    nombre,
    descripcion,
    precio,
    stock,
    stock_minimo = 5,
    categoria_id,
    proveedor_id,
  } = body || {};
  const errors = [];

  if (!isNonEmptyString(codigo, 2, 40)) {
    errors.push('El código del producto es obligatorio (entre 2 y 40 caracteres).');
  }
  if (!isNonEmptyString(nombre, 2, 150)) {
    errors.push('El nombre del producto es obligatorio (entre 2 y 150 caracteres).');
  }
  if (
    descripcion !== undefined &&
    descripcion !== null &&
    descripcion !== '' &&
    !isNonEmptyString(descripcion, 1, 1000)
  ) {
    errors.push('La descripción no puede superar los 1000 caracteres.');
  }

  const parsedPrecio = parseNonNegativeNumber(precio);
  if (parsedPrecio === null) {
    errors.push('El precio es obligatorio y debe ser un número mayor o igual a 0.');
  }

  const parsedStock = parseNonNegativeInt(stock);
  if (parsedStock === null) {
    errors.push('El stock es obligatorio y debe ser un entero mayor o igual a 0.');
  }

  const parsedStockMinimo = parseNonNegativeInt(stock_minimo);
  if (parsedStockMinimo === null) {
    errors.push('El stock mínimo debe ser un entero mayor o igual a 0.');
  }

  const parsedCategoriaId = parsePositiveInt(categoria_id);
  if (!parsedCategoriaId) {
    errors.push('Debe indicar un categoria_id entero positivo válido.');
  }

  const parsedProveedorId = parsePositiveInt(proveedor_id);
  if (!parsedProveedorId) {
    errors.push('Debe indicar un proveedor_id entero positivo válido.');
  }

  return {
    errors,
    clean: {
      codigo: typeof codigo === 'string' ? codigo.trim().toUpperCase() : '',
      nombre: typeof nombre === 'string' ? nombre.trim() : '',
      descripcion:
        typeof descripcion === 'string' && descripcion.trim().length > 0
          ? descripcion.trim()
          : null,
      precio: parsedPrecio,
      stock: parsedStock,
      stock_minimo: parsedStockMinimo,
      categoria_id: parsedCategoriaId,
      proveedor_id: parsedProveedorId,
    },
  };
}

async function list(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const pattern = `%${req.query.search.trim()}%`;
      conditions.push('(p.nombre LIKE ? OR p.codigo LIKE ? OR p.descripcion LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    if (req.query.categoria_id !== undefined && req.query.categoria_id !== '') {
      const catId = parsePositiveInt(req.query.categoria_id);
      if (!catId) {
        return res.status(400).json({
          ok: false,
          message: 'El filtro categoria_id debe ser un entero positivo.',
        });
      }
      conditions.push('p.categoria_id = ?');
      params.push(catId);
    }

    if (req.query.proveedor_id !== undefined && req.query.proveedor_id !== '') {
      const provId = parsePositiveInt(req.query.proveedor_id);
      if (!provId) {
        return res.status(400).json({
          ok: false,
          message: 'El filtro proveedor_id debe ser un entero positivo.',
        });
      }
      conditions.push('p.proveedor_id = ?');
      params.push(provId);
    }

    if (req.query.stock_bajo === 'true') {
      conditions.push('p.stock <= p.stock_minimo');
    }

    let sql = SELECT_PRODUCT_BASE;
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }
    sql += ' ORDER BY p.id DESC';

    const [rows] = await db.execute(sql, params);
    return res.status(200).json({
      ok: true,
      data: rows,
      meta: { total: rows.length },
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const [rows] = await db.execute(`${SELECT_PRODUCT_BASE} WHERE p.id = ?`, [req.parsedId]);

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        message: `Producto con id ${req.parsedId} no encontrado.`,
      });
    }

    return res.status(200).json({
      ok: true,
      data: rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const { errors, clean } = validateProductoPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para crear el producto.',
        errors,
      });
    }

    const [result] = await db.execute(
      `INSERT INTO productos
        (codigo, nombre, descripcion, precio, stock, stock_minimo, categoria_id, proveedor_id, usuario_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clean.codigo,
        clean.nombre,
        clean.descripcion,
        clean.precio,
        clean.stock,
        clean.stock_minimo,
        clean.categoria_id,
        clean.proveedor_id,
        req.user.id,
      ]
    );

    const [created] = await db.execute(`${SELECT_PRODUCT_BASE} WHERE p.id = ?`, [
      result.insertId,
    ]);

    return res.status(201).json({
      ok: true,
      message: 'Producto creado correctamente.',
      data: created[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const { errors, clean } = validateProductoPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para actualizar el producto.',
        errors,
      });
    }

    const [result] = await db.execute(
      `UPDATE productos
       SET codigo = ?, nombre = ?, descripcion = ?, precio = ?, stock = ?,
           stock_minimo = ?, categoria_id = ?, proveedor_id = ?
       WHERE id = ?`,
      [
        clean.codigo,
        clean.nombre,
        clean.descripcion,
        clean.precio,
        clean.stock,
        clean.stock_minimo,
        clean.categoria_id,
        clean.proveedor_id,
        req.parsedId,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        ok: false,
        message: `Producto con id ${req.parsedId} no encontrado.`,
      });
    }

    const [updated] = await db.execute(`${SELECT_PRODUCT_BASE} WHERE p.id = ?`, [req.parsedId]);

    return res.status(200).json({
      ok: true,
      message: 'Producto actualizado correctamente.',
      data: updated[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const [result] = await db.execute('DELETE FROM productos WHERE id = ?', [req.parsedId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        ok: false,
        message: `Producto con id ${req.parsedId} no encontrado.`,
      });
    }

    return res.status(200).json({
      ok: true,
      message: 'Producto eliminado correctamente.',
      data: { id: req.parsedId },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, create, update, remove };
