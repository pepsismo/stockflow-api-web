const db = require('../config/db');
const { isNonEmptyString } = require('../middlewares/validate.middleware');

function validateCategoriaPayload(body) {
  const { nombre, descripcion } = body || {};
  const errors = [];

  if (!isNonEmptyString(nombre, 2, 100)) {
    errors.push('El nombre de la categoría es obligatorio (entre 2 y 100 caracteres).');
  }
  if (
    descripcion !== undefined &&
    descripcion !== null &&
    descripcion !== '' &&
    !isNonEmptyString(descripcion, 1, 255)
  ) {
    errors.push('La descripción no puede superar los 255 caracteres.');
  }

  return {
    errors,
    clean: {
      nombre: typeof nombre === 'string' ? nombre.trim() : '',
      descripcion:
        typeof descripcion === 'string' && descripcion.trim().length > 0
          ? descripcion.trim()
          : null,
    },
  };
}

async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    let sql = `
      SELECT c.id, c.nombre, c.descripcion, c.created_at, c.updated_at,
             COUNT(p.id) AS total_productos
      FROM categorias c
      LEFT JOIN productos p ON p.categoria_id = c.id
    `;
    const params = [];

    if (search) {
      sql += ' WHERE c.nombre LIKE ? OR c.descripcion LIKE ?';
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }

    sql += ' GROUP BY c.id ORDER BY c.nombre ASC';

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
    const [rows] = await db.execute(
      `SELECT c.id, c.nombre, c.descripcion, c.created_at, c.updated_at,
              COUNT(p.id) AS total_productos
       FROM categorias c
       LEFT JOIN productos p ON p.categoria_id = c.id
       WHERE c.id = ?
       GROUP BY c.id`,
      [req.parsedId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        message: `Categoría con id ${req.parsedId} no encontrada.`,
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
    const { errors, clean } = validateCategoriaPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para crear la categoría.',
        errors,
      });
    }

    const [result] = await db.execute(
      'INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)',
      [clean.nombre, clean.descripcion]
    );

    const [created] = await db.execute(
      'SELECT id, nombre, descripcion, created_at, updated_at FROM categorias WHERE id = ?',
      [result.insertId]
    );

    return res.status(201).json({
      ok: true,
      message: 'Categoría creada correctamente.',
      data: created[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const { errors, clean } = validateCategoriaPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para actualizar la categoría.',
        errors,
      });
    }

    const [result] = await db.execute(
      'UPDATE categorias SET nombre = ?, descripcion = ? WHERE id = ?',
      [clean.nombre, clean.descripcion, req.parsedId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        ok: false,
        message: `Categoría con id ${req.parsedId} no encontrada.`,
      });
    }

    const [updated] = await db.execute(
      'SELECT id, nombre, descripcion, created_at, updated_at FROM categorias WHERE id = ?',
      [req.parsedId]
    );

    return res.status(200).json({
      ok: true,
      message: 'Categoría actualizada correctamente.',
      data: updated[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const [result] = await db.execute('DELETE FROM categorias WHERE id = ?', [req.parsedId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        ok: false,
        message: `Categoría con id ${req.parsedId} no encontrada.`,
      });
    }

    return res.status(200).json({
      ok: true,
      message: 'Categoría eliminada correctamente.',
      data: { id: req.parsedId },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, create, update, remove };
