const path = require('path');
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');

const app = express();

// CORS habilitado para aplicaciones web, móviles (Flutter, React Native, Capacitor) o desktop
const corsOrigins =
  env.corsOrigin === '*'
    ? '*'
    : env.corsOrigin.split(',').map((origin) => origin.trim());

app.use(
  cors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// API REST desacoplada bajo /api
app.use('/api', apiRoutes);
app.use('/api', notFoundHandler);

// Interfaz web estática (HTML, CSS y JS con fetch)
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

// Fallback SPA para rutas del frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use(errorHandler);

module.exports = app;
