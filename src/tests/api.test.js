process.env.NODE_ENV = 'test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/db');
const app = require('../app');

// Base de datos en memoria para probar todos los endpoints, validaciones,
// autenticación JWT/bcrypt, transacciones y códigos HTTP (200, 201, 400, 401, 404, 500)
// de forma determinista y sin depender de conexión externa a Supabase.
function createInMemoryDbMock() {
  const store = {
    nextIds: { usuarios: 1, categorias: 2, proveedores: 2, productos: 2, movimientos: 1 },
    roles: [
      { id: 1, nombre: 'ADMIN' },
      { id: 2, nombre: 'OPERADOR' },
    ],
    usuarios: [],
    categorias: [
      { id: 1, nombre: 'Electrónica', descripcion: 'Periféricos', created_at: new Date(), updated_at: new Date() },
    ],
    proveedores: [
      {
        id: 1,
        nombre: 'TecnoSur S.A.',
        cuit: '30-71234567-8',
        email: 'ventas@tecnosur.com.ar',
        telefono: '+54 11 4555-1020',
        direccion: 'Av. Corrientes 1450',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ],
    productos: [
      {
        id: 1,
        codigo: 'ELEC-001',
        nombre: 'Teclado Mecánico',
        descripcion: 'Switch táctil',
        precio: 68500,
        stock: 10,
        stock_minimo: 3,
        categoria_id: 1,
        proveedor_id: 1,
        usuario_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ],
    movimientos: [],
    forceError: false,
  };

  async function query(sql, params = []) {
    if (store.forceError) {
      throw new Error('Simulated DB failure');
    }

    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }

    if (q === 'SELECT 1 AS ok' || q === 'SELECT 1') {
      return { rows: [{ ok: 1 }], rowCount: 1 };
    }

    if (q.includes('AS total_productos') && q.includes('AS total_movimientos')) {
      return {
        rows: [
          {
            total_productos: store.productos.length,
            productos_stock_bajo: store.productos.filter((p) => p.stock <= p.stock_minimo).length,
            unidades_en_stock: store.productos.reduce((acc, p) => acc + p.stock, 0),
            valor_inventario: store.productos.reduce((acc, p) => acc + p.precio * p.stock, 0),
            total_categorias: store.categorias.length,
            total_proveedores: store.proveedores.length,
            total_movimientos: store.movimientos.length,
          },
        ],
        rowCount: 1,
      };
    }

    // --- USUARIOS / AUTH ---
    if (q.startsWith('SELECT id FROM usuarios WHERE email = $1')) {
      const rows = store.usuarios.filter((u) => u.email === params[0]).map((u) => ({ id: u.id }));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('INSERT INTO usuarios')) {
      const [nombre, email, password_hash, rol_id, activo] = params;
      const id = store.nextIds.usuarios++;
      store.usuarios.push({ id, nombre, email, password_hash, rol_id, activo, created_at: new Date() });
      return { rows: [{ id }], rowCount: 1 };
    }
    if (q.includes('FROM usuarios u') && q.includes('WHERE u.email = $1')) {
      const u = store.usuarios.find((x) => x.email === params[0]);
      if (!u) return { rows: [], rowCount: 0 };
      const rol = store.roles.find((r) => r.id === u.rol_id)?.nombre || 'OPERADOR';
      return { rows: [{ ...u, rol }], rowCount: 1 };
    }
    if (q.includes('FROM usuarios u') && q.includes('WHERE u.id = $1')) {
      const u = store.usuarios.find((x) => x.id === params[0]);
      if (!u) return { rows: [], rowCount: 0 };
      const rol = store.roles.find((r) => r.id === u.rol_id)?.nombre || 'OPERADOR';
      const { password_hash, ...safe } = u;
      return { rows: [{ ...safe, rol }], rowCount: 1 };
    }

    // --- CATEGORIAS ---
    if (q.includes('FROM categorias c') && q.includes('WHERE c.id = $1')) {
      const c = store.categorias.find((x) => x.id === params[0]);
      if (!c) return { rows: [], rowCount: 0 };
      const total_productos = store.productos.filter((p) => p.categoria_id === c.id).length;
      return { rows: [{ ...c, total_productos }], rowCount: 1 };
    }
    if (q.includes('FROM categorias c')) {
      const rows = store.categorias.map((c) => ({
        ...c,
        total_productos: store.productos.filter((p) => p.categoria_id === c.id).length,
      }));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT id, nombre, descripcion, created_at, updated_at FROM categorias WHERE id = $1')) {
      const c = store.categorias.find((x) => x.id === params[0]);
      return { rows: c ? [c] : [], rowCount: c ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO categorias')) {
      const [nombre, descripcion] = params;
      if (store.categorias.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase())) {
        const err = new Error('Duplicate');
        err.code = '23505';
        throw err;
      }
      const id = store.nextIds.categorias++;
      store.categorias.push({ id, nombre, descripcion, created_at: new Date(), updated_at: new Date() });
      return { rows: [{ id }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE categorias SET')) {
      const [nombre, descripcion, id] = params;
      const idx = store.categorias.findIndex((c) => c.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.categorias[idx] = { ...store.categorias[idx], nombre, descripcion, updated_at: new Date() };
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM categorias WHERE id = $1')) {
      const idx = store.categorias.findIndex((c) => c.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.categorias.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // --- PROVEEDORES ---
    if (q.includes('FROM proveedores pr') && q.includes('WHERE pr.id = $1')) {
      const pr = store.proveedores.find((x) => x.id === params[0]);
      if (!pr) return { rows: [], rowCount: 0 };
      const total_productos = store.productos.filter((p) => p.proveedor_id === pr.id).length;
      return { rows: [{ ...pr, total_productos }], rowCount: 1 };
    }
    if (q.includes('FROM proveedores pr')) {
      const rows = store.proveedores.map((pr) => ({
        ...pr,
        total_productos: store.productos.filter((p) => p.proveedor_id === pr.id).length,
      }));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT id, nombre, cuit, email')) {
      const pr = store.proveedores.find((x) => x.id === params[0]);
      return { rows: pr ? [pr] : [], rowCount: pr ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO proveedores')) {
      const [nombre, cuit, email, telefono, direccion] = params;
      const id = store.nextIds.proveedores++;
      store.proveedores.push({ id, nombre, cuit, email, telefono, direccion, created_at: new Date(), updated_at: new Date() });
      return { rows: [{ id }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE proveedores SET')) {
      const [nombre, cuit, email, telefono, direccion, id] = params;
      const idx = store.proveedores.findIndex((p) => p.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.proveedores[idx] = { ...store.proveedores[idx], nombre, cuit, email, telefono, direccion };
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM proveedores WHERE id = $1')) {
      const idx = store.proveedores.findIndex((p) => p.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.proveedores.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // --- PRODUCTOS ---
    const hydrateProduct = (p) => ({
      ...p,
      categoria_nombre: store.categorias.find((c) => c.id === p.categoria_id)?.nombre || '',
      proveedor_nombre: store.proveedores.find((pr) => pr.id === p.proveedor_id)?.nombre || '',
      usuario_nombre: store.usuarios.find((u) => u.id === p.usuario_id)?.nombre || null,
    });

    if (q.includes('FROM productos p') && q.includes('WHERE p.id = $1')) {
      const p = store.productos.find((x) => x.id === params[0]);
      return { rows: p ? [hydrateProduct(p)] : [], rowCount: p ? 1 : 0 };
    }
    if (q.includes('FROM productos p')) {
      const rows = store.productos.map(hydrateProduct);
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT id, stock FROM productos WHERE id = $1') || q.startsWith('SELECT stock FROM productos WHERE id = $1')) {
      const p = store.productos.find((x) => x.id === params[0]);
      return { rows: p ? [{ id: p.id, stock: p.stock }] : [], rowCount: p ? 1 : 0 };
    }
    if (q.startsWith('UPDATE productos SET stock = $1 WHERE id = $2')) {
      const p = store.productos.find((x) => x.id === params[1]);
      if (p) p.stock = params[0];
      return { rows: [], rowCount: p ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO productos')) {
      const [codigo, nombre, descripcion, precio, stock, stock_minimo, categoria_id, proveedor_id, usuario_id] = params;
      const id = store.nextIds.productos++;
      store.productos.push({
        id,
        codigo,
        nombre,
        descripcion,
        precio,
        stock,
        stock_minimo,
        categoria_id,
        proveedor_id,
        usuario_id,
        created_at: new Date(),
        updated_at: new Date(),
      });
      return { rows: [{ id }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE productos SET codigo = $1')) {
      const [codigo, nombre, descripcion, precio, stock, stock_minimo, categoria_id, proveedor_id, id] = params;
      const idx = store.productos.findIndex((p) => p.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.productos[idx] = {
        ...store.productos[idx],
        codigo,
        nombre,
        descripcion,
        precio,
        stock,
        stock_minimo,
        categoria_id,
        proveedor_id,
      };
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM productos WHERE id = $1')) {
      const idx = store.productos.findIndex((p) => p.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.productos.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // --- MOVIMIENTOS ---
    const hydrateMovimiento = (m) => {
      const p = store.productos.find((x) => x.id === m.producto_id);
      const u = store.usuarios.find((x) => x.id === m.usuario_id);
      return {
        ...m,
        producto_codigo: p?.codigo || '',
        producto_nombre: p?.nombre || '',
        usuario_nombre: u?.nombre || null,
      };
    };

    if (q.includes('FROM movimientos_inventario m') && q.includes('WHERE m.id = $1')) {
      const m = store.movimientos.find((x) => x.id === params[0]);
      return { rows: m ? [hydrateMovimiento(m)] : [], rowCount: m ? 1 : 0 };
    }
    if (q.includes('FROM movimientos_inventario m')) {
      const rows = store.movimientos.map(hydrateMovimiento);
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT id, producto_id, tipo, cantidad FROM movimientos_inventario WHERE id = $1')) {
      const m = store.movimientos.find((x) => x.id === params[0]);
      return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO movimientos_inventario')) {
      const [producto_id, usuario_id, tipo, cantidad, motivo] = params;
      const id = store.nextIds.movimientos++;
      store.movimientos.push({ id, producto_id, usuario_id, tipo, cantidad, motivo, fecha: new Date() });
      return { rows: [{ id }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE movimientos_inventario SET')) {
      const [producto_id, tipo, cantidad, motivo, id] = params;
      const idx = store.movimientos.findIndex((m) => m.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.movimientos[idx] = { ...store.movimientos[idx], producto_id, tipo, cantidad, motivo };
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM movimientos_inventario WHERE id = $1')) {
      const idx = store.movimientos.findIndex((m) => m.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      store.movimientos.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unmocked SQL query: ${q}`);
  }

  return {
    store,
    query,
    async getClient() {
      return {
        query,
        release() {},
      };
    },
  };
}

describe('StockFlow REST API - Pruebas integrales de Auth, CRUDs y Códigos HTTP', () => {
  let server;
  let baseUrl;
  let token;
  let mock;

  before(async () => {
    mock = createInMemoryDbMock();
    db.query = mock.query;
    db.getClient = mock.getClient;

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  async function req(path, { method = 'GET', body, auth = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  it('GET /api/health responde 200 OK', async () => {
    const { status, json } = await req('/health');
    assert.equal(status, 200);
    assert.equal(json.ok, true);
    assert.equal(json.database, 'connected');
  });

  it('Auth: registro con bcrypt (201), login (200), perfil /me (200) y errores (400/401)', async () => {
    // 400 datos inválidos
    const badReg = await req('/auth/register', {
      method: 'POST',
      body: { nombre: 'A', email: 'mal-email', password: '123' },
    });
    assert.equal(badReg.status, 400);
    assert.ok(Array.isArray(badReg.json.errors));

    // 201 registro válido
    const reg = await req('/auth/register', {
      method: 'POST',
      body: { nombre: 'Ana Prueba', email: 'ana@stockflow.com', password: 'Password123' },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.data.access_token);
    assert.notEqual(mock.store.usuarios[0].password_hash, 'Password123');
    assert.ok(mock.store.usuarios[0].password_hash.startsWith('$2b$'));

    // 401 contraseña incorrecta
    const badLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'ana@stockflow.com', password: 'Incorrecta' },
    });
    assert.equal(badLogin.status, 401);

    // 200 login válido
    const login = await req('/auth/login', {
      method: 'POST',
      body: { email: 'ana@stockflow.com', password: 'Password123' },
    });
    assert.equal(login.status, 200);
    token = login.json.data.access_token;

    // 401 /me sin token
    const noAuthMe = await req('/auth/me');
    assert.equal(noAuthMe.status, 401);

    // 200 /me con token
    const me = await req('/auth/me', { auth: true });
    assert.equal(me.status, 200);
    assert.equal(me.json.data.email, 'ana@stockflow.com');
  });

  it('CRUD Categorías: 401 sin sesión, 400 inválido, 201 crear, 200 listar/ver/editar/borrar, 404 inexistente', async () => {
    assert.equal(
      (await req('/categorias', { method: 'POST', body: { nombre: 'Sin Auth' } })).status,
      401
    );
    assert.equal(
      (await req('/categorias', { method: 'POST', auth: true, body: { nombre: '' } })).status,
      400
    );

    const created = await req('/categorias', {
      method: 'POST',
      auth: true,
      body: { nombre: 'Audio', descripcion: 'Sonido profesional' },
    });
    assert.equal(created.status, 201);
    const id = created.json.data.id;

    assert.equal((await req('/categorias')).status, 200);
    assert.equal((await req(`/categorias/${id}`)).status, 200);

    const updated = await req(`/categorias/${id}`, {
      method: 'PUT',
      auth: true,
      body: { nombre: 'Audio Pro', descripcion: 'Actualizada' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.data.nombre, 'Audio Pro');

    assert.equal((await req(`/categorias/${id}`, { method: 'DELETE', auth: true })).status, 200);
    assert.equal((await req(`/categorias/${id}`)).status, 404);
    assert.equal((await req('/categorias/abc')).status, 400);
  });

  it('CRUD Proveedores: ciclo completo y casos de error', async () => {
    assert.equal(
      (await req('/proveedores', { method: 'POST', body: { nombre: 'Sin Auth' } })).status,
      401
    );
    assert.equal(
      (await req('/proveedores', { method: 'POST', auth: true, body: { nombre: 'X', cuit: '1', email: 'mal' } })).status,
      400
    );

    const created = await req('/proveedores', {
      method: 'POST',
      auth: true,
      body: {
        nombre: 'Andina S.A.',
        cuit: '30-71998877-5',
        email: 'ventas@andina.com',
        telefono: '11-5555-0000',
        direccion: 'Calle Falsa 123',
      },
    });
    assert.equal(created.status, 201);
    const id = created.json.data.id;

    assert.equal((await req(`/proveedores/${id}`)).status, 200);
    assert.equal(
      (
        await req(`/proveedores/${id}`, {
          method: 'PUT',
          auth: true,
          body: { nombre: 'Andina Editada', cuit: '30-71998877-5', email: 'hola@andina.com' },
        })
      ).status,
      200
    );
    assert.equal((await req(`/proveedores/${id}`, { method: 'DELETE', auth: true })).status, 200);
    assert.equal((await req('/proveedores/99999')).status, 404);
  });

  it('CRUD Productos: ciclo completo y casos de error', async () => {
    assert.equal(
      (await req('/productos', { method: 'POST', body: { codigo: 'X' } })).status,
      401
    );
    assert.equal(
      (await req('/productos', { method: 'POST', auth: true, body: { precio: -10 } })).status,
      400
    );

    const created = await req('/productos', {
      method: 'POST',
      auth: true,
      body: {
        codigo: 'MON-01',
        nombre: 'Monitor 27',
        descripcion: 'IPS QHD',
        precio: 250000,
        stock: 12,
        stock_minimo: 3,
        categoria_id: 1,
        proveedor_id: 1,
      },
    });
    assert.equal(created.status, 201);
    const id = created.json.data.id;

    assert.equal((await req(`/productos/${id}`)).status, 200);
    assert.equal(
      (
        await req(`/productos/${id}`, {
          method: 'PUT',
          auth: true,
          body: {
            codigo: 'MON-01',
            nombre: 'Monitor 27 Pro',
            precio: 270000,
            stock: 15,
            stock_minimo: 4,
            categoria_id: 1,
            proveedor_id: 1,
          },
        })
      ).status,
      200
    );
    assert.equal((await req(`/productos/${id}`, { method: 'DELETE', auth: true })).status, 200);
    assert.equal((await req('/productos/99999')).status, 404);
  });

  it('CRUD Movimientos: actualiza y revierte stock, valida stock insuficiente y errores', async () => {
    const stockInicial = mock.store.productos[0].stock; // 10

    assert.equal(
      (await req('/movimientos', { method: 'POST', body: { producto_id: 1 } })).status,
      401
    );
    assert.equal(
      (
        await req('/movimientos', {
          method: 'POST',
          auth: true,
          body: { producto_id: 1, tipo: 'SALIDA', cantidad: 999, motivo: 'Excede stock' },
        })
      ).status,
      400
    );

    const created = await req('/movimientos', {
      method: 'POST',
      auth: true,
      body: { producto_id: 1, tipo: 'ENTRADA', cantidad: 5, motivo: 'Compra reposición' },
    });
    assert.equal(created.status, 201);
    assert.equal(mock.store.productos[0].stock, stockInicial + 5);

    const id = created.json.data.id;
    const updated = await req(`/movimientos/${id}`, {
      method: 'PUT',
      auth: true,
      body: { producto_id: 1, tipo: 'ENTRADA', cantidad: 8, motivo: 'Corrección remito' },
    });
    assert.equal(updated.status, 200);
    assert.equal(mock.store.productos[0].stock, stockInicial + 8);

    const deleted = await req(`/movimientos/${id}`, { method: 'DELETE', auth: true });
    assert.equal(deleted.status, 200);
    assert.equal(mock.store.productos[0].stock, stockInicial);

    assert.equal((await req('/movimientos/99999')).status, 404);
  });

  it('Manejo global de errores: ruta inexistente (404) y falla inesperada de DB (500)', async () => {
    const unknown = await req('/ruta-que-no-existe');
    assert.equal(unknown.status, 404);

    mock.store.forceError = true;
    try {
      const serverErr = await req('/categorias');
      assert.equal(serverErr.status, 500);
      assert.equal(serverErr.json.ok, false);
    } finally {
      mock.store.forceError = false;
    }
  });
});
