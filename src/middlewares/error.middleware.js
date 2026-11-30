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

  // Errores conocidos de MySQL
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(400).json({
      ok: false,
      message: 'Ya existe un registro con ese valor único (duplicado).',
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({
      ok: false,
      message: 'Referencia inválida: el registro relacionado (clave foránea) no existe.',
    });
  }

  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(400).json({
      ok: false,
      message: 'No se puede eliminar este registro porque tiene elementos relacionados.',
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
