const db = require('../config/db');
const { isNonEmptyString, parsePositiveInt } = require('../middlewares/validate.middleware');

const VALID_TIPOS = ['ENTRADA', 'SALIDA', 'AJUSTE'];

const SELECT_MOVIMIENTO_BASE = `
  SELECT m.id, m.producto_id, p.codigo AS producto_codigo, p.nombre AS producto_nombre,
         m.usuario_id, u.nombre AS usuario_nombre,
         m.tipo, m.cantidad, m.motivo, m.fecha
  FROM movimientos_inventario m
  INNER JOIN productos p ON p.id = m.producto_id
  LEFT JOIN usuarios u ON u.id = m.usuario_id
`;

function validateMovimientoPayload(body) {
  const { producto_id, tipo, cantidad, motivo } = body || {};
  const errors = [];

  const parsedProductoId = parsePositiveInt(producto_id);
  if (!parsedProductoId) {
    errors.push('Debe indicar un producto_id entero positivo válido.');
  }

  const normalizedTipo = typeof tipo === 'string' ? tipo.trim().toUpperCase() : '';
  if (!VALID_TIPOS.includes(normalizedTipo)) {
    errors.push(`El tipo debe ser uno de los siguientes valores: ${VALID_TIPOS.join(', ')}.`);
  }

  const parsedCantidad = parsePositiveInt(cantidad);
  if (!parsedCantidad) {
    errors.push('La cantidad es obligatoria y debe ser un entero positivo mayor a 0.');
  }

  if (!isNonEmptyString(motivo, 3, 255)) {
    errors.push('El motivo es obligatorio y debe tener entre 3 y 255 caracteres.');
  }

  return {
    errors,
    clean: {
      producto_id: parsedProductoId,
      tipo: normalizedTipo,
      cantidad: parsedCantidad,
      motivo: typeof motivo === 'string' ? motivo.trim() : '',
    },
  };
}

function stockDelta(tipo, cantidad) {
  if (tipo === 'SALIDA') return -cantidad;
  return cantidad; // ENTRADA y AJUSTE suman stock positivo (o ajuste de reposición)
}

async function list(req, res, next) {
  try {
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (req.query.producto_id !== undefined && req.query.producto_id !== '') {
      const prodId = parsePositiveInt(req.query.producto_id);
      if (!prodId) {
        return res.status(400).json({
          ok: false,
          message: 'El filtro producto_id debe ser un entero positivo.',
        });
      }
      conditions.push(`m.producto_id = $${paramIndex}`);
      params.push(prodId);
      paramIndex += 1;
    }

    if (req.query.tipo !== undefined && req.query.tipo !== '') {
      const tipo = String(req.query.tipo).trim().toUpperCase();
      if (!VALID_TIPOS.includes(tipo)) {
        return res.status(400).json({
          ok: false,
          message: `El filtro tipo debe ser uno de: ${VALID_TIPOS.join(', ')}.`,
        });
      }
      conditions.push(`m.tipo = $${paramIndex}`);
      params.push(tipo);
      paramIndex += 1;
    }

    let sql = SELECT_MOVIMIENTO_BASE;
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }
    sql += ' ORDER BY m.fecha DESC, m.id DESC';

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
    const { rows } = await db.query(`${SELECT_MOVIMIENTO_BASE} WHERE m.id = $1`, [req.parsedId]);

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        message: `Movimiento con id ${req.parsedId} no encontrado.`,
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
  const { errors, clean } = validateMovimientoPayload(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      ok: false,
      message: 'Datos inválidos para registrar el movimiento.',
      errors,
    });
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const { rows: prodRows } = await client.query(
      'SELECT id, stock FROM productos WHERE id = $1 FOR UPDATE',
      [clean.producto_id]
    );

    if (prodRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        ok: false,
        message: `El producto con id ${clean.producto_id} no existe.`,
      });
    }

    const currentStock = Number(prodRows[0].stock);
    const nextStock =
      clean.tipo === 'AJUSTE' ? clean.cantidad : currentStock + stockDelta(clean.tipo, clean.cantidad);

    if (nextStock < 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        ok: false,
        message: `Stock insuficiente. Stock actual: ${currentStock}, salida solicitada: ${clean.cantidad}.`,
      });
    }

    await client.query('UPDATE productos SET stock = $1 WHERE id = $2', [
      nextStock,
      clean.producto_id,
    ]);

    const { rows: inserted } = await client.query(
      `INSERT INTO movimientos_inventario (producto_id, usuario_id, tipo, cantidad, motivo)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [clean.producto_id, req.user.id, clean.tipo, clean.cantidad, clean.motivo]
    );

    await client.query('COMMIT');

    const { rows: created } = await db.query(`${SELECT_MOVIMIENTO_BASE} WHERE m.id = $1`, [
      inserted[0].id,
    ]);

    return res.status(201).json({
      ok: true,
      message: 'Movimiento registrado y stock actualizado correctamente.',
      data: created[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

async function update(req, res, next) {
  const { errors, clean } = validateMovimientoPayload(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      ok: false,
      message: 'Datos inválidos para actualizar el movimiento.',
      errors,
    });
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const { rows: existingRows } = await client.query(
      'SELECT id, producto_id, tipo, cantidad FROM movimientos_inventario WHERE id = $1 FOR UPDATE',
      [req.parsedId]
    );

    if (existingRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        ok: false,
        message: `Movimiento con id ${req.parsedId} no encontrado.`,
      });
    }

    const oldMov = existingRows[0];

    // Verificar existencia del producto destino
    const { rows: targetProdRows } = await client.query(
      'SELECT id, stock FROM productos WHERE id = $1 FOR UPDATE',
      [clean.producto_id]
    );

    if (targetProdRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        ok: false,
        message: `El producto con id ${clean.producto_id} no existe.`,
      });
    }

    // Revertir impacto del movimiento anterior si no era AJUSTE absoluto
    if (oldMov.tipo !== 'AJUSTE') {
      const { rows: oldProdRows } = await client.query(
        'SELECT id, stock FROM productos WHERE id = $1 FOR UPDATE',
        [oldMov.producto_id]
      );
      if (oldProdRows.length > 0) {
        const revertedStock =
          Number(oldProdRows[0].stock) - stockDelta(oldMov.tipo, Number(oldMov.cantidad));
        if (revertedStock < 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            ok: false,
            message: 'No se puede modificar este movimiento porque dejaría el stock negativo.',
          });
        }
        await client.query('UPDATE productos SET stock = $1 WHERE id = $2', [
          revertedStock,
          oldMov.producto_id,
        ]);
      }
    }

    // Recalcular stock con el nuevo valor
    const { rows: freshTargetRows } = await client.query(
      'SELECT stock FROM productos WHERE id = $1 FOR UPDATE',
      [clean.producto_id]
    );
    const currentStock = Number(freshTargetRows[0].stock);
    const nextStock =
      clean.tipo === 'AJUSTE' ? clean.cantidad : currentStock + stockDelta(clean.tipo, clean.cantidad);

    if (nextStock < 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        ok: false,
        message: `Stock insuficiente tras la modificación. Disponible: ${currentStock}.`,
      });
    }

    await client.query('UPDATE productos SET stock = $1 WHERE id = $2', [
      nextStock,
      clean.producto_id,
    ]);

    await client.query(
      `UPDATE movimientos_inventario
       SET producto_id = $1, tipo = $2, cantidad = $3, motivo = $4
       WHERE id = $5`,
      [clean.producto_id, clean.tipo, clean.cantidad, clean.motivo, req.parsedId]
    );

    await client.query('COMMIT');

    const { rows: updated } = await db.query(`${SELECT_MOVIMIENTO_BASE} WHERE m.id = $1`, [
      req.parsedId,
    ]);

    return res.status(200).json({
      ok: true,
      message: 'Movimiento actualizado correctamente.',
      data: updated[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

async function remove(req, res, next) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const { rows: existingRows } = await client.query(
      'SELECT id, producto_id, tipo, cantidad FROM movimientos_inventario WHERE id = $1 FOR UPDATE',
      [req.parsedId]
    );

    if (existingRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        ok: false,
        message: `Movimiento con id ${req.parsedId} no encontrado.`,
      });
    }

    const mov = existingRows[0];

    if (mov.tipo !== 'AJUSTE') {
      const { rows: prodRows } = await client.query(
        'SELECT stock FROM productos WHERE id = $1 FOR UPDATE',
        [mov.producto_id]
      );
      if (prodRows.length > 0) {
        const revertedStock =
          Number(prodRows[0].stock) - stockDelta(mov.tipo, Number(mov.cantidad));
        if (revertedStock < 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            ok: false,
            message: 'No se puede eliminar el movimiento porque dejaría el stock negativo.',
          });
        }
        await client.query('UPDATE productos SET stock = $1 WHERE id = $2', [
          revertedStock,
          mov.producto_id,
        ]);
      }
    }

    await client.query('DELETE FROM movimientos_inventario WHERE id = $1', [req.parsedId]);
    await client.query('COMMIT');

    return res.status(200).json({
      ok: true,
      message: 'Movimiento eliminado correctamente.',
      data: { id: req.parsedId },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

module.exports = { list, getById, create, update, remove };
