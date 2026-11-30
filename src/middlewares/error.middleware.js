const env = require('../config/env');

function notFoundHandler(req, res) {
  return res.status(404).json({
    ok: false,
    message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // JSON malformado en el cuerpo de la petición
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      ok: false,
      message: 'El cuerpo de la petición contiene JSON inválido.',
    });
  }

  // Errores conocidos de PostgreSQL (Supabase)
  if (err.code === '23505') {
    return res.status(400).json({
      ok: false,
      message: 'Ya existe un registro con ese valor único (duplicado).',
    });
  }

  if (err.code === '23503') {
    const isDeleteConflict =
      typeof err.detail === 'string' && err.detail.toLowerCase().includes('is still referenced');
    return res.status(400).json({
      ok: false,
      message: isDeleteConflict
        ? 'No se puede eliminar este registro porque tiene elementos relacionados.'
        : 'Referencia inválida: el registro relacionado (clave foránea) no existe.',
    });
  }

  if (err.code === '23514') {
    return res.status(400).json({
      ok: false,
      message: 'Los datos incumplen una restricción de validación en la base de datos.',
    });
  }

  if (err.code === '22P02') {
    return res.status(400).json({
      ok: false,
      message: 'Formato de dato inválido para la consulta.',
    });
  }

  if (env.nodeEnv !== 'test') {
    console.error('[API Error]', err);
  }

  return res.status(err.statusCode || 500).json({
    ok: false,
    message: err.statusCode ? err.message : 'Error interno del servidor.',
  });
}

module.exports = { notFoundHandler, errorHandler };
