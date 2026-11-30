const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');

async function startServer() {
  try {
    await db.execute('SELECT 1');
    console.log(`[MySQL] Conectado a ${env.db.host}:${env.db.port}/${env.db.database}`);
  } catch (err) {
    console.warn(
      `[MySQL] Advertencia: no se pudo verificar la conexión al iniciar (${err.message}). Verifique su .env y ejecute "npm run db:init".`
    );
  }

  app.listen(env.port, () => {
    console.log(`[StockFlow] Servidor ejecutándose en http://localhost:${env.port}`);
    console.log(`[StockFlow] API REST disponible en http://localhost:${env.port}/api`);
  });
}

startServer();
