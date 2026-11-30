const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');

async function startServer() {
  try {
    await db.query('SELECT 1');
    const target = env.db.connectionString
      ? 'Supabase PostgreSQL (DATABASE_URL)'
      : `${env.db.host}:${env.db.port}/${env.db.database}`;
    console.log(`[PostgreSQL] Conectado a ${target}`);
  } catch (err) {
    console.warn(
      `[PostgreSQL] Advertencia: no se pudo verificar la conexión al iniciar (${err.message}). Verifique su .env (DATABASE_URL) y ejecute "npm run db:init".`
    );
  }

  app.listen(env.port, () => {
    console.log(`[StockFlow] Servidor ejecutándose en http://localhost:${env.port}`);
    console.log(`[StockFlow] API REST disponible en http://localhost:${env.port}/api`);
  });
}

startServer();
