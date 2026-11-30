require('dotenv').config();

const sslRaw = process.env.DB_SSL;
const useSsl = sslRaw === undefined ? true : sslRaw !== 'false' && sslRaw !== '0';

const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    connectionString: process.env.DATABASE_URL || '',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'postgres',
    ssl: useSsl,
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'stockflow_dev_secret_key_change_me',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
};

module.exports = env;
