const { Pool, types } = require('pg');
const env = require('./env');

// Parsear INT8 (COUNT, SUM enteros) y NUMERIC/DECIMAL a Number para mantener consistencia JSON
types.setTypeParser(types.builtins.INT8, (val) => (val === null ? null : parseInt(val, 10)));
types.setTypeParser(types.builtins.NUMERIC, (val) => (val === null ? null : parseFloat(val)));

const sslConfig = env.db.ssl ? { rejectUnauthorized: false } : false;

const poolConfig = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ssl: sslConfig,
      max: 10,
      idleTimeoutMillis: 30000,
    }
  : {
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      ssl: sslConfig,
      max: 10,
      idleTimeoutMillis: 30000,
    };

const pool = new Pool(poolConfig);

const db = {
  pool,
  query(sql, params = []) {
    return this.pool.query(sql, params);
  },
  getClient() {
    return this.pool.connect();
  },
};

module.exports = db;
