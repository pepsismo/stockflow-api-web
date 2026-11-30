/**
 * Cliente HTTP desacoplado basado en fetch.
 * Permite reutilizar la misma API REST desde web, PWA, Capacitor, React Native o desktop.
 */

const TOKEN_STORAGE_KEY = 'stockflow_access_token';
const USER_STORAGE_KEY = 'stockflow_user';

// Configurable si se aloja el frontend separado de la API (ej: 'https://api.midominio.com/api')
export const API_BASE_URL = window.STOCKFLOW_API_URL || '/api';

export function getToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body, params } = options;
  let url = `${API_BASE_URL}${endpoint}`;

  if (params && typeof params === 'object') {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        qs.append(key, String(value));
      }
    });
    const queryStr = qs.toString();
    if (queryStr) url += `?${queryStr}`;
  }

  const headers = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.message || `Error HTTP ${response.status}`;
    const errors = Array.isArray(payload?.errors) ? payload.errors : [];
    throw new ApiError(message, response.status, errors);
  }

  return payload;
}

export const api = {
  health: () => apiRequest('/health'),
  resumen: () => apiRequest('/resumen'),

  auth: {
    register: (data) => apiRequest('/auth/register', { method: 'POST', body: data }),
    login: (data) => apiRequest('/auth/login', { method: 'POST', body: data }),
    me: () => apiRequest('/auth/me'),
    logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  },

  categorias: {
    list: (params) => apiRequest('/categorias', { params }),
    get: (id) => apiRequest(`/categorias/${id}`),
    create: (data) => apiRequest('/categorias', { method: 'POST', body: data }),
    update: (id, data) => apiRequest(`/categorias/${id}`, { method: 'PUT', body: data }),
    remove: (id) => apiRequest(`/categorias/${id}`, { method: 'DELETE' }),
  },

  proveedores: {
    list: (params) => apiRequest('/proveedores', { params }),
    get: (id) => apiRequest(`/proveedores/${id}`),
    create: (data) => apiRequest('/proveedores', { method: 'POST', body: data }),
    update: (id, data) => apiRequest(`/proveedores/${id}`, { method: 'PUT', body: data }),
    remove: (id) => apiRequest(`/proveedores/${id}`, { method: 'DELETE' }),
  },

  productos: {
    list: (params) => apiRequest('/productos', { params }),
    get: (id) => apiRequest(`/productos/${id}`),
    create: (data) => apiRequest('/productos', { method: 'POST', body: data }),
    update: (id, data) => apiRequest(`/productos/${id}`, { method: 'PUT', body: data }),
    remove: (id) => apiRequest(`/productos/${id}`, { method: 'DELETE' }),
  },

  movimientos: {
    list: (params) => apiRequest('/movimientos', { params }),
    get: (id) => apiRequest(`/movimientos/${id}`),
    create: (data) => apiRequest('/movimientos', { method: 'POST', body: data }),
    update: (id, data) => apiRequest(`/movimientos/${id}`, { method: 'PUT', body: data }),
    remove: (id) => apiRequest(`/movimientos/${id}`, { method: 'DELETE' }),
  },
};
