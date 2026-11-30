const db = require('../config/db');
const { isNonEmptyString, isValidEmail } = require('../middlewares/validate.middleware');

function validateProveedorPayload(body) {
  const { nombre, cuit, email, telefono, direccion } = body || {};
  const errors = [];

  if (!isNonEmptyString(nombre, 2, 120)) {
    errors.push('El nombre del proveedor es obligatorio (entre 2 y 120 caracteres).');
  }
  if (!isNonEmptyString(cuit, 6, 20)) {
    errors.push('El CUIT/identificación fiscal es obligatorio (entre 6 y 20 caracteres).');
  }
  if (!isValidEmail(email)) {
    errors.push('Debe ingresar un correo electrónico válido para el proveedor.');
  }
  if (
    telefono !== undefined &&
    telefono !== null &&
    telefono !== '' &&
    !isNonEmptyString(telefono, 4, 40)
  ) {
    errors.push('El teléfono debe tener entre 4 y 40 caracteres.');
  }
  if (
    direccion !== undefined &&
    direccion !== null &&
    direccion !== '' &&
    !isNonEmptyString(direccion, 3, 200)
  ) {
    errors.push('La dirección debe tener entre 3 y 200 caracteres.');
  }

  return {
    errors,
    clean: {
      nombre: typeof nombre === 'string' ? nombre.trim() : '',
      cuit: typeof cuit === 'string' ? cuit.trim() : '',
      email: typeof email === 'string' ? email.trim().toLowerCase() : '',
      telefono:
        typeof telefono === 'string' && telefono.trim().length > 0 ? telefono.trim() : null,
      direccion:
        typeof direccion === 'string' && direccion.trim().length > 0 ? direccion.trim() : null,
    },
  };
}

async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    let sql = `
      SELECT pr.id, pr.nombre, pr.cuit, pr.email, pr.telefono, pr.direccion,
             pr.created_at, pr.updated_at,
             COUNT(p.id) AS total_productos
      FROM proveedores pr
      LEFT JOIN productos p ON p.proveedor_id = pr.id
    `;
    const params = [];

    if (search) {
      sql += ' WHERE pr.nombre ILIKE $1 OR pr.cuit ILIKE $2 OR pr.email ILIKE $3';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    sql += ' GROUP BY pr.id ORDER BY pr.nombre ASC';

    const { rows } = await db.query(sql, params);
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
    const { rows } = await db.query(
      `SELECT pr.id, pr.nombre, pr.cuit, pr.email, pr.telefono, pr.direccion,
              pr.created_at, pr.updated_at,
              COUNT(p.id) AS total_productos
       FROM proveedores pr
       LEFT JOIN productos p ON p.proveedor_id = pr.id
       WHERE pr.id = $1
       GROUP BY pr.id`,
      [req.parsedId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        message: `Proveedor con id ${req.parsedId} no encontrado.`,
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
    const { errors, clean } = validateProveedorPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para crear el proveedor.',
        errors,
      });
    }

    const { rows: inserted } = await db.query(
      `INSERT INTO proveedores (nombre, cuit, email, telefono, direccion)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [clean.nombre, clean.cuit, clean.email, clean.telefono, clean.direccion]
    );

    const { rows: created } = await db.query(
      `SELECT id, nombre, cuit, email, telefono, direccion, created_at, updated_at
       FROM proveedores WHERE id = $1`,
      [inserted[0].id]
    );

    return res.status(201).json({
      ok: true,
      message: 'Proveedor creado correctamente.',
      data: created[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const { errors, clean } = validateProveedorPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos inválidos para actualizar el proveedor.',
        errors,
      });
    }

    const result = await db.query(
      `UPDATE proveedores
       SET nombre = $1, cuit = $2, email = $3, telefono = $4, direccion = $5
       WHERE id = $6`,
      [clean.nombre, clean.cuit, clean.email, clean.telefono, clean.direccion, req.parsedId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: `Proveedor con id ${req.parsedId} no encontrado.`,
      });
    }

    const { rows: updated } = await db.query(
      `SELECT id, nombre, cuit, email, telefono, direccion, created_at, updated_at
       FROM proveedores WHERE id = $1`,
      [req.parsedId]
    );

    return res.status(200).json({
      ok: true,
      message: 'Proveedor actualizado correctamente.',
      data: updated[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const result = await db.query('DELETE FROM proveedores WHERE id = $1', [req.parsedId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: `Proveedor con id ${req.parsedId} no encontrado.`,
      });
    }

    return res.status(200).json({
      ok: true,
      message: 'Proveedor eliminado correctamente.',
      data: { id: req.parsedId },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, create, update, remove };
