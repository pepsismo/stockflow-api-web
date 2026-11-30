const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const env = require('../config/env');

async function initDb() {
  const schemaPath = path.join(__dirname, '..', '..', 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    console.log('Ejecutando database/schema.sql...');
    await connection.query(schemaSql);
    await connection.query(`USE \`${env.db.database}\``);

    // Crear usuario demo con contraseña hasheada con bcrypt
    const demoEmail = 'admin@stockflow.com';
    const [existing] = await connection.execute(
      'SELECT id FROM usuarios WHERE email = ?',
      [demoEmail]
    );

    if (existing.length === 0) {
      const passwordHash = await bcrypt.hash('Admin123!', 10);
      await connection.execute(
        'INSERT INTO usuarios (nombre, email, password_hash, rol_id, activo) VALUES (?, ?, ?, ?, ?)',
        ['Administrador Demo', demoEmail, passwordHash, 1, 1]
      );
      console.log('Usuario demo creado: admin@stockflow.com / Admin123!');
    } else {
      console.log('Usuario demo admin@stockflow.com ya existe.');
    }

    console.log('Base de datos inicializada correctamente.');
  } finally {
    await connection.end();
  }
}

initDb().catch((err) => {
  console.error('Error al inicializar la base de datos:', err.message);
  process.exit(1);
});
