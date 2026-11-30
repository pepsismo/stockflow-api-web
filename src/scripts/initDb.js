const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const env = require('../config/env');

async function initDb() {
  const schemaPath = path.join(__dirname, '..', '..', 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const sslConfig = env.db.ssl ? { rejectUnauthorized: false } : false;
  const clientConfig = env.db.connectionString
    ? { connectionString: env.db.connectionString, ssl: sslConfig }
    : {
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        database: env.db.database,
        ssl: sslConfig,
      };

  const client = new Client(clientConfig);
  await client.connect();

  try {
    console.log('Ejecutando database/schema.sql en Supabase PostgreSQL...');
    await client.query(schemaSql);

    // Crear usuario demo con contraseña hasheada con bcrypt
    const demoEmail = 'admin@stockflow.com';
    const existing = await client.query('SELECT id FROM usuarios WHERE email = $1', [demoEmail]);

    if (existing.rows.length === 0) {
      const passwordHash = await bcrypt.hash('Admin123!', 10);
      await client.query(
        'INSERT INTO usuarios (nombre, email, password_hash, rol_id, activo) VALUES ($1, $2, $3, $4, $5)',
        ['Administrador Demo', demoEmail, passwordHash, 1, true]
      );
      console.log('Usuario demo creado: admin@stockflow.com / Admin123!');
    } else {
      console.log('Usuario demo admin@stockflow.com ya existe.');
    }

    console.log('Base de datos inicializada correctamente.');
  } finally {
    await client.end();
  }
}

initDb().catch((err) => {
  console.error('Error al inicializar la base de datos:', err.message);
  process.exit(1);
});
