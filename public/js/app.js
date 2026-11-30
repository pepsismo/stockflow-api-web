import { api, ApiError, clearSession, getStoredUser, getToken, setSession } from './api.js';

const state = {
  user: getStoredUser(),
  activeSection: 'dashboard',
  categorias: [],
  proveedores: [],
  productos: [],
  movimientos: [],
};

const SECTION_META = {
  dashboard: {
    title: 'Resumen General',
    subtitle: 'Indicadores clave y alertas del inventario',
  },
  productos: {
    title: 'Gestión de Productos',
    subtitle: 'Alta, baja, modificación y consulta de artículos',
  },
  categorias: {
    title: 'Categorías',
    subtitle: 'Clasificación de productos del sistema',
  },
  proveedores: {
    title: 'Proveedores',
    subtitle: 'Directorio de proveedores y contactos comerciales',
  },
  movimientos: {
    title: 'Movimientos de Inventario',
    subtitle: 'Entradas, salidas y ajustes con actualización automática de stock',
  },
};

// Elementos del DOM
const els = {
  sidebar: document.getElementById('sidebar'),
  mobileMenuBtn: document.getElementById('mobileMenuBtn'),
  pageTitle: document.getElementById('pageTitle'),
  pageSubtitle: document.getElementById('pageSubtitle'),
  authHeaderArea: document.getElementById('authHeaderArea'),
  guestBanner: document.getElementById('guestBanner'),
  bannerLoginBtn: document.getElementById('bannerLoginBtn'),
  apiStatus: document.getElementById('apiStatus'),
  modalBackdrop: document.getElementById('modalBackdrop'),
  modalTitle: document.getElementById('modalTitle'),
  modalBody: document.getElementById('modalBody'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  toastContainer: document.getElementById('toastContainer'),
};

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDate(isoStr) {
  if (!isoStr) return '—';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function openModal(title, htmlContent) {
  els.modalTitle.textContent = title;
  els.modalBody.innerHTML = htmlContent;
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  els.modalBackdrop.classList.add('hidden');
  els.modalBody.innerHTML = '';
}

function renderFormError(container, err) {
  if (!container) return;
  const list =
    err instanceof ApiError && err.errors.length > 0
      ? `<ul>${err.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`
      : '';
  container.innerHTML = `<strong>${escapeHtml(err.message || 'Error inesperado')}</strong>${list}`;
  container.classList.remove('hidden');
}

function requireSessionOrPrompt() {
  if (state.user && getToken()) return true;
  showToast('Debés iniciar sesión para crear, modificar o eliminar registros.', 'error');
  openLoginModal();
  return false;
}

// ============================================================================
// Autenticación
// ============================================================================

function renderAuthHeader() {
  if (state.user && getToken()) {
    els.authHeaderArea.innerHTML = `
      <span class="user-pill">● ${escapeHtml(state.user.nombre)} (${escapeHtml(state.user.rol)})</span>
      <button class="btn btn-secondary btn-sm" id="btnLogout">Cerrar sesión</button>
    `;
    els.guestBanner.classList.add('hidden');
    document.getElementById('btnLogout').addEventListener('click', handleLogout);
  } else {
    els.authHeaderArea.innerHTML = `
      <button class="btn btn-secondary btn-sm" id="btnOpenLogin">Iniciar sesión</button>
      <button class="btn btn-primary btn-sm" id="btnOpenRegister">Registrarse</button>
    `;
    els.guestBanner.classList.remove('hidden');
    document.getElementById('btnOpenLogin').addEventListener('click', openLoginModal);
    document.getElementById('btnOpenRegister').addEventListener('click', openRegisterModal);
  }
}

async function verifySavedSession() {
  if (!getToken()) {
    state.user = null;
    renderAuthHeader();
    return;
  }
  try {
    const res = await api.auth.me();
    state.user = res.data;
    setSession(getToken(), res.data);
  } catch {
    clearSession();
    state.user = null;
  }
  renderAuthHeader();
}

async function handleLogout() {
  try {
    await api.auth.logout();
  } catch {
    // El cierre es stateless en el cliente
  }
  clearSession();
  state.user = null;
  renderAuthHeader();
  showToast('Sesión cerrada correctamente.', 'info');
}

function openLoginModal() {
  openModal(
    'Iniciar sesión',
    `
    <form id="loginForm" class="form-grid">
      <div class="form-error hidden" id="authErrorBox"></div>
      <div class="form-group">
        <label for="loginEmail">Correo electrónico</label>
        <input id="loginEmail" type="email" class="input" required placeholder="admin@stockflow.com" />
      </div>
      <div class="form-group">
        <label for="loginPassword">Contraseña</label>
        <input id="loginPassword" type="password" class="input" required placeholder="••••••••" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">Ingresar</button>
      </div>
      <div class="auth-switch">
        ¿No tenés cuenta? <button type="button" id="switchToRegister">Crear cuenta nueva</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('switchToRegister').addEventListener('click', openRegisterModal);

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('authErrorBox');
    errorBox.classList.add('hidden');
    try {
      const res = await api.auth.login({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value,
      });
      setSession(res.data.access_token, res.data.user);
      state.user = res.data.user;
      renderAuthHeader();
      closeModal();
      showToast(`Bienvenido/a, ${res.data.user.nombre}`, 'success');
    } catch (err) {
      renderFormError(errorBox, err);
    }
  });
}

function openRegisterModal() {
  openModal(
    'Crear cuenta de usuario',
    `
    <form id="registerForm" class="form-grid">
      <div class="form-error hidden" id="authErrorBox"></div>
      <div class="form-group">
        <label for="regNombre">Nombre completo</label>
        <input id="regNombre" type="text" class="input" required minlength="2" placeholder="Ej: Ana Gómez" />
      </div>
      <div class="form-group">
        <label for="regEmail">Correo electrónico</label>
        <input id="regEmail" type="email" class="input" required placeholder="ana@ejemplo.com" />
      </div>
      <div class="form-group">
        <label for="regPassword">Contraseña (mínimo 6 caracteres)</label>
        <input id="regPassword" type="password" class="input" required minlength="6" placeholder="Mínimo 6 caracteres" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">Registrarme</button>
      </div>
      <div class="auth-switch">
        ¿Ya tenés cuenta? <button type="button" id="switchToLogin">Iniciar sesión</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('switchToLogin').addEventListener('click', openLoginModal);

  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('authErrorBox');
    errorBox.classList.add('hidden');
    try {
      const res = await api.auth.register({
        nombre: document.getElementById('regNombre').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
      });
      setSession(res.data.access_token, res.data.user);
      state.user = res.data.user;
      renderAuthHeader();
      closeModal();
      showToast('Cuenta creada e inicio de sesión exitoso.', 'success');
    } catch (err) {
      renderFormError(errorBox, err);
    }
  });
}

// ============================================================================
// Navegación & Salud de la API
// ============================================================================

async function checkApiHealth() {
  try {
    const res = await api.health();
    els.apiStatus.className = 'api-status online';
    els.apiStatus.innerHTML = `<span class="status-dot"></span><span>API Online (${escapeHtml(res.database)})</span>`;
  } catch {
    els.apiStatus.className = 'api-status offline';
    els.apiStatus.innerHTML = `<span class="status-dot"></span><span>API / MySQL sin conexión</span>`;
  }
}

function navigateTo(section) {
  state.activeSection = section;
  els.sidebar.classList.remove('open');

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `section-${section}`);
  });

  const meta = SECTION_META[section];
  els.pageTitle.textContent = meta.title;
  els.pageSubtitle.textContent = meta.subtitle;

  refreshCurrentSection();
}

async function refreshCurrentSection() {
  try {
    if (state.activeSection === 'dashboard') {
      await loadDashboard();
    } else if (state.activeSection === 'productos') {
      await Promise.all([loadCatalogRefs(), loadProductos()]);
    } else if (state.activeSection === 'categorias') {
      await loadCategorias();
    } else if (state.activeSection === 'proveedores') {
      await loadProveedores();
    } else if (state.activeSection === 'movimientos') {
      await Promise.all([loadProductosCatalogOnly(), loadMovimientos()]);
    }
  } catch (err) {
    showToast(err.message || 'No se pudieron cargar los datos.', 'error');
  }
}

// ============================================================================
// Dashboard
// ============================================================================

async function loadDashboard() {
  const [resumenRes, lowStockRes, movsRes] = await Promise.all([
    api.resumen(),
    api.productos.list({ stock_bajo: 'true' }),
    api.movimientos.list(),
  ]);

  const d = resumenRes.data;
  document.getElementById('kpiProductos').textContent = d.total_productos;
  document.getElementById('kpiUnidades').textContent = `${d.unidades_en_stock} unidades en stock`;
  document.getElementById('kpiValor').textContent = formatCurrency(d.valor_inventario);
  document.getElementById('kpiStockBajo').textContent = d.productos_stock_bajo;
  document.getElementById('kpiEntidades').textContent = `${d.total_categorias} cat. / ${d.total_proveedores} prov.`;
  document.getElementById('kpiMovimientosSub').textContent = `${d.total_movimientos} movimientos registrados`;

  const lowBody = document.getElementById('lowStockTableBody');
  if (lowStockRes.data.length === 0) {
    lowBody.innerHTML = '<tr><td colspan="4" class="empty-cell">Sin alertas de stock bajo.</td></tr>';
  } else {
    lowBody.innerHTML = lowStockRes.data
      .slice(0, 6)
      .map(
        (p) => `
        <tr>
          <td><span class="code-tag">${escapeHtml(p.codigo)}</span></td>
          <td>${escapeHtml(p.nombre)}</td>
          <td><span class="badge badge-danger">${p.stock}</span></td>
          <td>${p.stock_minimo}</td>
        </tr>`
      )
      .join('');
  }

  const movBody = document.getElementById('recentMovsTableBody');
  if (movsRes.data.length === 0) {
    movBody.innerHTML = '<tr><td colspan="4" class="empty-cell">No hay movimientos registrados.</td></tr>';
  } else {
    movBody.innerHTML = movsRes.data
      .slice(0, 6)
      .map(
        (m) => `
        <tr>
          <td>${escapeHtml(m.producto_nombre)}</td>
          <td>${renderTipoBadge(m.tipo)}</td>
          <td><strong>${m.cantidad}</strong></td>
          <td>${escapeHtml(m.motivo)}</td>
        </tr>`
      )
      .join('');
  }
}

function renderTipoBadge(tipo) {
  const cls =
    tipo === 'ENTRADA' ? 'badge-ok' : tipo === 'SALIDA' ? 'badge-danger' : 'badge-info';
  return `<span class="badge ${cls}">${escapeHtml(tipo)}</span>`;
}

// ============================================================================
// CRUD 1: Categorías
// ============================================================================

async function loadCategorias() {
  const search = document.getElementById('catSearch').value.trim();
  const res = await api.categorias.list({ search });
  state.categorias = res.data;
  renderCategoriasTable();
}

function renderCategoriasTable() {
  const tbody = document.getElementById('categoriasTableBody');
  if (state.categorias.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No se encontraron categorías.</td></tr>';
    return;
  }

  tbody.innerHTML = state.categorias
    .map(
      (c) => `
      <tr>
        <td>#${c.id}</td>
        <td><strong>${escapeHtml(c.nombre)}</strong></td>
        <td>${escapeHtml(c.descripcion || '—')}</td>
        <td><span class="badge badge-info">${c.total_productos}</span></td>
        <td class="actions-col">
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" data-edit-cat="${c.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-del-cat="${c.id}">Eliminar</button>
          </div>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!requireSessionOrPrompt()) return;
      const item = state.categorias.find((c) => c.id === Number(btn.dataset.editCat));
      if (item) openCategoriaModal(item);
    });
  });

  tbody.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.addEventListener('click', () => deleteCategoria(Number(btn.dataset.delCat)));
  });
}

function openCategoriaModal(item = null) {
  const isEdit = Boolean(item);
  openModal(
    isEdit ? 'Editar Categoría' : 'Nueva Categoría',
    `
    <form id="categoriaForm" class="form-grid">
      <div class="form-error hidden" id="formErrorBox"></div>
      <div class="form-group">
        <label for="catNombre">Nombre *</label>
        <input id="catNombre" class="input" required minlength="2" maxlength="100" value="${escapeHtml(item?.nombre || '')}" />
      </div>
      <div class="form-group">
        <label for="catDescripcion">Descripción</label>
        <textarea id="catDescripcion" rows="3" maxlength="255">${escapeHtml(item?.descripcion || '')}</textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear categoría'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('categoriaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('formErrorBox');
    errorBox.classList.add('hidden');
    const payload = {
      nombre: document.getElementById('catNombre').value,
      descripcion: document.getElementById('catDescripcion').value,
    };

    try {
      if (isEdit) {
        await api.categorias.update(item.id, payload);
        showToast('Categoría actualizada.', 'success');
      } else {
        await api.categorias.create(payload);
        showToast('Categoría creada.', 'success');
      }
      closeModal();
      await loadCategorias();
    } catch (err) {
      if (err.status === 401) handleUnauthorizedError();
      renderFormError(errorBox, err);
    }
  });
}

async function deleteCategoria(id) {
  if (!requireSessionOrPrompt()) return;
  if (!window.confirm('¿Seguro que deseás eliminar esta categoría?')) return;
  try {
    await api.categorias.remove(id);
    showToast('Categoría eliminada.', 'success');
    await loadCategorias();
  } catch (err) {
    if (err.status === 401) handleUnauthorizedError();
    showToast(err.message, 'error');
  }
}

// ============================================================================
// CRUD 2: Proveedores
// ============================================================================

async function loadProveedores() {
  const search = document.getElementById('provSearch').value.trim();
  const res = await api.proveedores.list({ search });
  state.proveedores = res.data;
  renderProveedoresTable();
}

function renderProveedoresTable() {
  const tbody = document.getElementById('proveedoresTableBody');
  if (state.proveedores.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No se encontraron proveedores.</td></tr>';
    return;
  }

  tbody.innerHTML = state.proveedores
    .map(
      (pr) => `
      <tr>
        <td><strong>${escapeHtml(pr.nombre)}</strong></td>
        <td><span class="code-tag">${escapeHtml(pr.cuit)}</span></td>
        <td>${escapeHtml(pr.email)}</td>
        <td>${escapeHtml(pr.telefono || '—')}</td>
        <td>${escapeHtml(pr.direccion || '—')}</td>
        <td><span class="badge badge-info">${pr.total_productos}</span></td>
        <td class="actions-col">
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" data-edit-prov="${pr.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-del-prov="${pr.id}">Eliminar</button>
          </div>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-edit-prov]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!requireSessionOrPrompt()) return;
      const item = state.proveedores.find((p) => p.id === Number(btn.dataset.editProv));
      if (item) openProveedorModal(item);
    });
  });

  tbody.querySelectorAll('[data-del-prov]').forEach((btn) => {
    btn.addEventListener('click', () => deleteProveedor(Number(btn.dataset.delProv)));
  });
}

function openProveedorModal(item = null) {
  const isEdit = Boolean(item);
  openModal(
    isEdit ? 'Editar Proveedor' : 'Nuevo Proveedor',
    `
    <form id="proveedorForm" class="form-grid">
      <div class="form-error hidden" id="formErrorBox"></div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="provNombre">Razón social / Nombre *</label>
          <input id="provNombre" class="input" required minlength="2" maxlength="120" value="${escapeHtml(item?.nombre || '')}" />
        </div>
        <div class="form-group">
          <label for="provCuit">CUIT *</label>
          <input id="provCuit" class="input" required minlength="6" maxlength="20" placeholder="30-71234567-8" value="${escapeHtml(item?.cuit || '')}" />
        </div>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="provEmail">Email *</label>
          <input id="provEmail" type="email" class="input" required value="${escapeHtml(item?.email || '')}" />
        </div>
        <div class="form-group">
          <label for="provTelefono">Teléfono</label>
          <input id="provTelefono" class="input" maxlength="40" value="${escapeHtml(item?.telefono || '')}" />
        </div>
      </div>
      <div class="form-group">
        <label for="provDireccion">Dirección</label>
        <input id="provDireccion" class="input" maxlength="200" value="${escapeHtml(item?.direccion || '')}" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear proveedor'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('proveedorForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('formErrorBox');
    errorBox.classList.add('hidden');
    const payload = {
      nombre: document.getElementById('provNombre').value,
      cuit: document.getElementById('provCuit').value,
      email: document.getElementById('provEmail').value,
      telefono: document.getElementById('provTelefono').value,
      direccion: document.getElementById('provDireccion').value,
    };

    try {
      if (isEdit) {
        await api.proveedores.update(item.id, payload);
        showToast('Proveedor actualizado.', 'success');
      } else {
        await api.proveedores.create(payload);
        showToast('Proveedor creado.', 'success');
      }
      closeModal();
      await loadProveedores();
    } catch (err) {
      if (err.status === 401) handleUnauthorizedError();
      renderFormError(errorBox, err);
    }
  });
}

async function deleteProveedor(id) {
  if (!requireSessionOrPrompt()) return;
  if (!window.confirm('¿Seguro que deseás eliminar este proveedor?')) return;
  try {
    await api.proveedores.remove(id);
    showToast('Proveedor eliminado.', 'success');
    await loadProveedores();
  } catch (err) {
    if (err.status === 401) handleUnauthorizedError();
    showToast(err.message, 'error');
  }
}

// ============================================================================
// CRUD 3: Productos
// ============================================================================

async function loadCatalogRefs() {
  const [catRes, provRes] = await Promise.all([api.categorias.list(), api.proveedores.list()]);
  state.categorias = catRes.data;
  state.proveedores = provRes.data;

  const filterSelect = document.getElementById('prodFilterCategoria');
  const previousValue = filterSelect.value;
  filterSelect.innerHTML =
    '<option value="">Todas las categorías</option>' +
    state.categorias
      .map((c) => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`)
      .join('');
  filterSelect.value = previousValue;
}

async function loadProductosCatalogOnly() {
  const res = await api.productos.list();
  state.productos = res.data;
}

async function loadProductos() {
  const search = document.getElementById('prodSearch').value.trim();
  const categoria_id = document.getElementById('prodFilterCategoria').value;
  const stock_bajo = document.getElementById('prodFilterLowStock').checked ? 'true' : '';

  const res = await api.productos.list({ search, categoria_id, stock_bajo });
  state.productos = res.data;
  renderProductosTable();
}

function renderProductosTable() {
  const tbody = document.getElementById('productosTableBody');
  if (state.productos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No se encontraron productos.</td></tr>';
    return;
  }

  tbody.innerHTML = state.productos
    .map((p) => {
      const isLow = Number(p.stock) <= Number(p.stock_minimo);
      const stockBadge = isLow
        ? `<span class="badge badge-danger">${p.stock} (mín. ${p.stock_minimo})</span>`
        : `<span class="badge badge-ok">${p.stock}</span>`;

      return `
        <tr>
          <td><span class="code-tag">${escapeHtml(p.codigo)}</span></td>
          <td>
            <strong>${escapeHtml(p.nombre)}</strong>
            ${p.descripcion ? `<div class="muted">${escapeHtml(p.descripcion)}</div>` : ''}
          </td>
          <td>${escapeHtml(p.categoria_nombre)}</td>
          <td>${escapeHtml(p.proveedor_nombre)}</td>
          <td><strong>${formatCurrency(p.precio)}</strong></td>
          <td>${stockBadge}</td>
          <td class="actions-col">
            <div class="row-actions">
              <button class="btn btn-secondary btn-sm" data-edit-prod="${p.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-prod="${p.id}">Eliminar</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');

  tbody.querySelectorAll('[data-edit-prod]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!requireSessionOrPrompt()) return;
      const item = state.productos.find((p) => p.id === Number(btn.dataset.editProd));
      if (item) openProductoModal(item);
    });
  });

  tbody.querySelectorAll('[data-del-prod]').forEach((btn) => {
    btn.addEventListener('click', () => deleteProducto(Number(btn.dataset.delProd)));
  });
}

async function openProductoModal(item = null) {
  if (state.categorias.length === 0 || state.proveedores.length === 0) {
    await loadCatalogRefs();
  }

  const isEdit = Boolean(item);
  const catOptions = state.categorias
    .map(
      (c) =>
        `<option value="${c.id}" ${item?.categoria_id === c.id ? 'selected' : ''}>${escapeHtml(c.nombre)}</option>`
    )
    .join('');
  const provOptions = state.proveedores
    .map(
      (pr) =>
        `<option value="${pr.id}" ${item?.proveedor_id === pr.id ? 'selected' : ''}>${escapeHtml(pr.nombre)}</option>`
    )
    .join('');

  openModal(
    isEdit ? 'Editar Producto' : 'Nuevo Producto',
    `
    <form id="productoForm" class="form-grid">
      <div class="form-error hidden" id="formErrorBox"></div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="prodCodigo">Código *</label>
          <input id="prodCodigo" class="input" required minlength="2" maxlength="40" placeholder="ELEC-010" value="${escapeHtml(item?.codigo || '')}" />
        </div>
        <div class="form-group">
          <label for="prodNombre">Nombre *</label>
          <input id="prodNombre" class="input" required minlength="2" maxlength="150" value="${escapeHtml(item?.nombre || '')}" />
        </div>
      </div>
      <div class="form-group">
        <label for="prodDescripcion">Descripción</label>
        <textarea id="prodDescripcion" rows="2" maxlength="1000">${escapeHtml(item?.descripcion || '')}</textarea>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="prodCategoria">Categoría *</label>
          <select id="prodCategoria" class="input" required>
            <option value="">Seleccionar categoría...</option>
            ${catOptions}
          </select>
        </div>
        <div class="form-group">
          <label for="prodProveedor">Proveedor *</label>
          <select id="prodProveedor" class="input" required>
            <option value="">Seleccionar proveedor...</option>
            ${provOptions}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="prodPrecio">Precio *</label>
          <input id="prodPrecio" type="number" step="0.01" min="0" class="input" required value="${item?.precio ?? ''}" />
        </div>
        <div class="form-group">
          <label for="prodStock">Stock actual *</label>
          <input id="prodStock" type="number" step="1" min="0" class="input" required value="${item?.stock ?? 0}" />
        </div>
      </div>
      <div class="form-group">
        <label for="prodStockMin">Stock mínimo de alerta</label>
        <input id="prodStockMin" type="number" step="1" min="0" class="input" required value="${item?.stock_minimo ?? 5}" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear producto'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('productoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('formErrorBox');
    errorBox.classList.add('hidden');

    const payload = {
      codigo: document.getElementById('prodCodigo').value,
      nombre: document.getElementById('prodNombre').value,
      descripcion: document.getElementById('prodDescripcion').value,
      categoria_id: Number(document.getElementById('prodCategoria').value),
      proveedor_id: Number(document.getElementById('prodProveedor').value),
      precio: Number(document.getElementById('prodPrecio').value),
      stock: Number(document.getElementById('prodStock').value),
      stock_minimo: Number(document.getElementById('prodStockMin').value),
    };

    try {
      if (isEdit) {
        await api.productos.update(item.id, payload);
        showToast('Producto actualizado.', 'success');
      } else {
        await api.productos.create(payload);
        showToast('Producto creado.', 'success');
      }
      closeModal();
      await loadProductos();
    } catch (err) {
      if (err.status === 401) handleUnauthorizedError();
      renderFormError(errorBox, err);
    }
  });
}

async function deleteProducto(id) {
  if (!requireSessionOrPrompt()) return;
  if (!window.confirm('¿Seguro que deseás eliminar este producto y su historial?')) return;
  try {
    await api.productos.remove(id);
    showToast('Producto eliminado.', 'success');
    await loadProductos();
  } catch (err) {
    if (err.status === 401) handleUnauthorizedError();
    showToast(err.message, 'error');
  }
}

// ============================================================================
// CRUD 4: Movimientos de Inventario
// ============================================================================

async function loadMovimientos() {
  const tipo = document.getElementById('movFilterTipo').value;
  const res = await api.movimientos.list({ tipo });
  state.movimientos = res.data;
  renderMovimientosTable();
}

function renderMovimientosTable() {
  const tbody = document.getElementById('movimientosTableBody');
  if (state.movimientos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No hay movimientos registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = state.movimientos
    .map(
      (m) => `
      <tr>
        <td>${escapeHtml(formatDate(m.fecha))}</td>
        <td>
          <span class="code-tag">${escapeHtml(m.producto_codigo)}</span>
          ${escapeHtml(m.producto_nombre)}
        </td>
        <td>${renderTipoBadge(m.tipo)}</td>
        <td><strong>${m.cantidad}</strong></td>
        <td>${escapeHtml(m.motivo)}</td>
        <td>${escapeHtml(m.usuario_nombre || 'Sistema')}</td>
        <td class="actions-col">
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" data-edit-mov="${m.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-del-mov="${m.id}">Eliminar</button>
          </div>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-edit-mov]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!requireSessionOrPrompt()) return;
      const item = state.movimientos.find((m) => m.id === Number(btn.dataset.editMov));
      if (item) openMovimientoModal(item);
    });
  });

  tbody.querySelectorAll('[data-del-mov]').forEach((btn) => {
    btn.addEventListener('click', () => deleteMovimiento(Number(btn.dataset.delMov)));
  });
}

async function openMovimientoModal(item = null) {
  if (state.productos.length === 0) {
    await loadProductosCatalogOnly();
  }

  const isEdit = Boolean(item);
  const prodOptions = state.productos
    .map(
      (p) =>
        `<option value="${p.id}" ${item?.producto_id === p.id ? 'selected' : ''}>[${escapeHtml(p.codigo)}] ${escapeHtml(p.nombre)} (Stock: ${p.stock})</option>`
    )
    .join('');

  openModal(
    isEdit ? 'Editar Movimiento' : 'Registrar Movimiento de Stock',
    `
    <form id="movimientoForm" class="form-grid">
      <div class="form-error hidden" id="formErrorBox"></div>
      <div class="form-group">
        <label for="movProducto">Producto *</label>
        <select id="movProducto" class="input" required>
          <option value="">Seleccionar producto...</option>
          ${prodOptions}
        </select>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label for="movTipo">Tipo de movimiento *</label>
          <select id="movTipo" class="input" required>
            <option value="ENTRADA" ${item?.tipo === 'ENTRADA' ? 'selected' : ''}>ENTRADA (suma stock)</option>
            <option value="SALIDA" ${item?.tipo === 'SALIDA' ? 'selected' : ''}>SALIDA (descuenta stock)</option>
            <option value="AJUSTE" ${item?.tipo === 'AJUSTE' ? 'selected' : ''}>AJUSTE (fija stock exacto)</option>
          </select>
        </div>
        <div class="form-group">
          <label for="movCantidad">Cantidad *</label>
          <input id="movCantidad" type="number" step="1" min="1" class="input" required value="${item?.cantidad ?? 1}" />
        </div>
      </div>
      <div class="form-group">
        <label for="movMotivo">Motivo *</label>
        <input id="movMotivo" class="input" required minlength="3" maxlength="255" placeholder="Ej: Compra a proveedor / Despacho cliente" value="${escapeHtml(item?.motivo || '')}" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Registrar'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
  document.getElementById('movimientoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('formErrorBox');
    errorBox.classList.add('hidden');

    const payload = {
      producto_id: Number(document.getElementById('movProducto').value),
      tipo: document.getElementById('movTipo').value,
      cantidad: Number(document.getElementById('movCantidad').value),
      motivo: document.getElementById('movMotivo').value,
    };

    try {
      if (isEdit) {
        await api.movimientos.update(item.id, payload);
        showToast('Movimiento actualizado y stock recalculado.', 'success');
      } else {
        await api.movimientos.create(payload);
        showToast('Movimiento registrado y stock actualizado.', 'success');
      }
      closeModal();
      await Promise.all([loadProductosCatalogOnly(), loadMovimientos()]);
    } catch (err) {
      if (err.status === 401) handleUnauthorizedError();
      renderFormError(errorBox, err);
    }
  });
}

async function deleteMovimiento(id) {
  if (!requireSessionOrPrompt()) return;
  if (!window.confirm('¿Seguro que deseás eliminar este movimiento? Se revertirá el stock asociado.')) {
    return;
  }
  try {
    await api.movimientos.remove(id);
    showToast('Movimiento eliminado.', 'success');
    await Promise.all([loadProductosCatalogOnly(), loadMovimientos()]);
  } catch (err) {
    if (err.status === 401) handleUnauthorizedError();
    showToast(err.message, 'error');
  }
}

function handleUnauthorizedError() {
  clearSession();
  state.user = null;
  renderAuthHeader();
}

// ============================================================================
// Eventos globales e inicialización
// ============================================================================

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.section));
  });

  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.goto));
  });

  els.mobileMenuBtn.addEventListener('click', () => {
    els.sidebar.classList.toggle('open');
  });

  els.bannerLoginBtn.addEventListener('click', openLoginModal);
  els.modalCloseBtn.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });

  // Botones de alta
  document.getElementById('btnNewProducto').addEventListener('click', () => {
    if (requireSessionOrPrompt()) openProductoModal();
  });
  document.getElementById('btnNewCategoria').addEventListener('click', () => {
    if (requireSessionOrPrompt()) openCategoriaModal();
  });
  document.getElementById('btnNewProveedor').addEventListener('click', () => {
    if (requireSessionOrPrompt()) openProveedorModal();
  });
  document.getElementById('btnNewMovimiento').addEventListener('click', () => {
    if (requireSessionOrPrompt()) openMovimientoModal();
  });

  // Filtros en vivo
  let searchTimer = null;
  const debounced = (fn) => () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => fn().catch((err) => showToast(err.message, 'error')), 250);
  };

  document.getElementById('prodSearch').addEventListener('input', debounced(loadProductos));
  document.getElementById('prodFilterCategoria').addEventListener('change', () => loadProductos());
  document.getElementById('prodFilterLowStock').addEventListener('change', () => loadProductos());
  document.getElementById('catSearch').addEventListener('input', debounced(loadCategorias));
  document.getElementById('provSearch').addEventListener('input', debounced(loadProveedores));
  document.getElementById('movFilterTipo').addEventListener('change', () => loadMovimientos());
}

async function init() {
  bindEvents();
  await Promise.all([checkApiHealth(), verifySavedSession()]);
  await loadDashboard().catch((err) => showToast(err.message, 'error'));
}

init();
