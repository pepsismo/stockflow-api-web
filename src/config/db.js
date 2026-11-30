const mysql = require('mysql2/promise');
const env = require('./env');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
});

const db = {
  pool,
  execute(sql, params = []) {
    return this.pool.execute(sql, params);
  },
  getConnection() {
    return this.pool.getConnection();
  },
};

module.exports = db;
