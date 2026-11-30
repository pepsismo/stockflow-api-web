const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * Middleware de autenticación JWT.
 * Protege rutas de alta (POST), modificación (PUT) y baja (DELETE),
 * y cualquier ruta privada (ej. /api/auth/me).
 * Compatible tanto con navegador web como con aplicaciones móviles/desktop.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      message: 'Acceso denegado. Debe iniciar sesión y enviar un token Bearer válido.',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      ok: false,
      message: 'Token de autenticación vacío.',
    });
  }

  try {
    const payload = jwt.verify(token, env.jwt.secret);
    req.user = {
      id: payload.id,
      email: payload.email,
      nombre: payload.nombre,
      rol: payload.rol,
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      ok: false,
      message:
        err.name === 'TokenExpiredError'
          ? 'La sesión ha expirado. Inicie sesión nuevamente.'
          : 'Token de autenticación inválido.',
    });
  }
}

module.exports = { requireAuth };
