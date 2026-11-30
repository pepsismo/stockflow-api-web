const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const { isNonEmptyString, isValidEmail } = require('../middlewares/validate.middleware');

const BCRYPT_ROUNDS = 10;

function signUserToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      nombre: user.nombre,
      rol: user.rol,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

async function register(req, res, next) {
  try {
    const { nombre, email, password } = req.body || {};
    const errors = [];

    if (!isNonEmptyString(nombre, 2, 100)) {
      errors.push('El nombre es obligatorio y debe tener entre 2 y 100 caracteres.');
    }
    if (!isValidEmail(email)) {
      errors.push('Debe ingresar un correo electrónico válido.');
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      errors.push('La contraseña es obligatoria y debe tener entre 6 y 72 caracteres.');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos de registro inválidos.',
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cleanNombre = nombre.trim();

    const { rows: existing } = await db.query('SELECT id FROM usuarios WHERE email = $1', [
      normalizedEmail,
    ]);
    if (existing.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Ya existe una cuenta registrada con ese correo electrónico.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Rol 2 = OPERADOR por defecto
    const { rows: inserted } = await db.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol_id, activo) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [cleanNombre, normalizedEmail, passwordHash, 2, true]
    );

    const user = {
      id: inserted[0].id,
      nombre: cleanNombre,
      email: normalizedEmail,
      rol: 'OPERADOR',
    };

    const accessToken = signUserToken(user);

    return res.status(201).json({
      ok: true,
      message: 'Usuario registrado correctamente.',
      data: {
        user,
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: env.jwt.expiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const errors = [];

    if (!isValidEmail(email)) {
      errors.push('Debe ingresar un correo electrónico válido.');
    }
    if (typeof password !== 'string' || password.length === 0) {
      errors.push('La contraseña es obligatoria.');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Datos de inicio de sesión inválidos.',
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { rows } = await db.query(
      `SELECT u.id, u.nombre, u.email, u.password_hash, u.activo, r.nombre AS rol
       FROM usuarios u
       INNER JOIN roles r ON r.id = u.rol_id
       WHERE u.email = $1`,
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        ok: false,
        message: 'Credenciales inválidas.',
      });
    }

    const userRow = rows[0];
    if (!userRow.activo) {
      return res.status(401).json({
        ok: false,
        message: 'La cuenta de usuario se encuentra deshabilitada.',
      });
    }

    const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        ok: false,
        message: 'Credenciales inválidas.',
      });
    }

    const user = {
      id: userRow.id,
      nombre: userRow.nombre,
      email: userRow.email,
      rol: userRow.rol,
    };

    const accessToken = signUserToken(user);

    return res.status(200).json({
      ok: true,
      message: 'Inicio de sesión exitoso.',
      data: {
        user,
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: env.jwt.expiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const { rows } = await db.query(
      `SELECT u.id, u.nombre, u.email, u.activo, u.created_at, r.nombre AS rol
       FROM usuarios u
       INNER JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        message: 'Usuario no encontrado.',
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

function logout(req, res) {
  return res.status(200).json({
    ok: true,
    message: 'Sesión cerrada correctamente. Elimine el token en el cliente.',
  });
}

module.exports = { register, login, me, logout };
