const state = {
  role: null,
  username: null,
  tallerId: null,
  motos: [],
  diags: [],
  citas: [],
  prioridades: [],
  inventario: [],
  facturas: [],
  ordenes: [],
  mecanicos: [],
  talleres: null,
  isWorkshopOwner: false,
  requiresConsent: false
};

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const isAdmin = () => state.role === 'admin';
const isMechanic = () => state.role === 'mecanico';
const isCustomer = () => state.role === 'cliente';
const isWorkshopOwner = () => isMechanic() && state.isWorkshopOwner;
const canManageInventory = () => isAdmin() || isWorkshopOwner();
let openAppointmentAfterMoto = false;
let scanPreviewUrl = '';
let clientWelcomeTimer = null;

function playGarageTransition() {
  const garage = $('#garage-intro');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  garage.classList.remove('hidden');
  garage.classList.add('is-opening');
  garage.setAttribute('aria-hidden', 'false');
  window.setTimeout(() => {
    garage.classList.remove('is-opening');
    garage.classList.add('hidden');
    garage.setAttribute('aria-hidden', 'true');
  }, reduceMotion ? 30 : 2300);
}

function playClientWelcome() {
  const welcome = $('#client-welcome');
  if (!welcome || !isCustomer() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const close = () => {
    window.clearTimeout(clientWelcomeTimer);
    welcome.classList.remove('is-playing');
    welcome.classList.add('hidden');
    welcome.setAttribute('aria-hidden', 'true');
  };
  welcome.classList.remove('hidden');
  welcome.classList.add('is-playing');
  welcome.setAttribute('aria-hidden', 'false');
  clientWelcomeTimer = window.setTimeout(close, 3200);
  welcome.onclick = event => {
    if (event.target.closest('.client-welcome-skip')) close();
  };
}

function escapeHtml(value) {
  return String(value ?? '-').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function listOf(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.items) ? data.items : [];
}

function clearSession() {
  state.role = null;
  state.username = null;
  state.tallerId = null;
  state.isWorkshopOwner = false;
  state.requiresConsent = false;
}

function leerCookie(nombre) {
  const prefijo = `${nombre}=`;
  return document.cookie.split(';').map(item => item.trim())
    .find(item => item.startsWith(prefijo))?.slice(prefijo.length) || '';
}

function toast(text, type = 'error') {
  const element = document.createElement('div');
  element.className = `toast ${type}`;
  element.textContent = text;
  $('#toast-region').append(element);
  setTimeout(() => element.classList.add('is-leaving'), 3800);
  setTimeout(() => element.remove(), 4100);
}

function setFormPending(form, pending, message = 'Guardando...') {
  const submit = form.querySelector('button.primary:not([type="button"])')
    || form.querySelector('button[type="submit"].danger');
  if (!submit) return;
  if (pending) {
    if (!submit.dataset.originalContent) {
      submit.dataset.originalContent = submit.innerHTML;
    }
    submit.textContent = message;
    submit.disabled = true;
    submit.classList.add('is-pending');
    form.classList.add('is-pending');
    return;
  }
  if (submit.dataset.originalContent) {
    submit.innerHTML = submit.dataset.originalContent;
    delete submit.dataset.originalContent;
  }
  submit.disabled = false;
  submit.classList.remove('is-pending');
  form.classList.remove('is-pending');
}

function clearScannerImage() {
  if (scanPreviewUrl) URL.revokeObjectURL(scanPreviewUrl);
  scanPreviewUrl = '';
  $('#image').value = '';
  $('#file-name').textContent = '';
  const preview = $('#image-preview');
  preview.removeAttribute('src');
  preview.classList.add('hidden');
}

function resetScannerFlow() {
  const form = $('#scanner-form');
  const submit = $('#scan-submit');
  form.reset();
  form.classList.remove('is-pending');
  submit.disabled = false;
  submit.classList.remove('is-pending');
  submit.textContent = 'Procesar diagnóstico →';
  delete submit.dataset.label;
  clearScannerImage();
}

async function api(path, options = {}) {
  const { silent401 = false, ...fetchOptions } = options;
  const method = String(fetchOptions.method || 'GET').toUpperCase();
  const headers = {
    ...(fetchOptions.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(fetchOptions.headers || {})
  };
  const csrf = leerCookie('csrf_access_token');
  if (csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-TOKEN'] = csrf;
  }
  const response = await fetch(path, {
    ...fetchOptions,
    headers,
    credentials: 'same-origin'
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !silent401 && path !== '/login' && path !== '/sesion') {
    clearSession();
    toast('Tu sesión venció o fue revocada. Inicia sesión de nuevo.');
    window.setTimeout(() => window.location.reload(), 900);
  }
  if (response.status === 428 && path !== '/sesion') {
    const session = await api('/sesion', { silent401: true });
    aplicarUsuario(session.usuario);
    await boot();
  }
  if (!response.ok) throw new Error(data.error || data.mensaje || 'No fue posible completar la solicitud.');
  return data;
}

function aplicarUsuario(usuario = {}) {
  state.role = usuario.rol || 'cliente';
  state.username = usuario.nombre || usuario.email?.split('@')[0] || 'Usuario';
  state.tallerId = usuario.taller_id ?? null;
  state.isWorkshopOwner = Boolean(usuario.es_titular);
  state.requiresConsent = Boolean(usuario.requiere_consentimiento);
}

function roleUI() {
  $$('.client').forEach(element => element.classList.toggle('hidden', !isMechanic()));
  $$('.customer-only').forEach(element => element.classList.toggle('hidden', !isCustomer()));
  $$('.admin-col').forEach(element => element.classList.toggle('hidden', !isMechanic()));
  $$('.mecanico-action').forEach(element => element.classList.toggle('hidden', !isMechanic()));
  $$('[data-client]').forEach(element => element.classList.toggle('hidden', !isCustomer()));
  $$('[data-admin]').forEach(element => element.classList.toggle('hidden', isCustomer()));

  const appRole = isWorkshopOwner() ? 'titular' : state.role;
  $$('[data-app-roles]').forEach(element => {
    const allowedRoles = element.dataset.appRoles.split(/\s+/);
    element.classList.toggle('hidden', !allowedRoles.includes(appRole));
  });
  $('#add-item').classList.toggle('hidden', !canManageInventory());
  $('#add-moto').classList.toggle('hidden', !(isCustomer() || isMechanic()));
  $$('.mechanic-field').forEach(element => {
    element.classList.toggle('hidden', !isMechanic());
    element.querySelector('input').required = isMechanic();
  });
  $('#user-role').textContent = isWorkshopOwner() ? 'Titular del taller' : isMechanic() ? 'Mecanico' : isAdmin() ? 'Administrador' : 'Cliente';
  $('#workshop-dashboard').classList.toggle('hidden', !isWorkshopOwner());
  $('#diagnostics-summary').classList.toggle('hidden', isMechanic());
  $('#home-heading').textContent = isWorkshopOwner() ? 'El taller, bajo control.' : 'Todo listo para rodar.';
  $('#welcome').textContent = isWorkshopOwner()
    ? 'Consulta la operación del taller y gestiona a tu equipo.'
    : isMechanic()
    ? 'Gestiona motos y procesa las lecturas del escaner.'
    : isAdmin()
      ? 'Supervisa motos y diagnosticos de toda la plataforma.'
      : 'Consulta los resultados y especificaciones de tus servicios.';
  $('#citas-subtitle').textContent = isMechanic()
    ? 'Consulta, edita o elimina las citas solicitadas por los clientes.'
    : 'Programa el servicio para una de tus motos y consulta el estado de la solicitud.';
}

function motoName(id, diagnostic) {
  if (diagnostic?.moto) return `${diagnostic.moto.marca} ${diagnostic.moto.modelo}`;
  const moto = state.motos.find(item => String(item.id) === String(id));
  return moto ? `${moto.marca} ${moto.modelo}` : `Moto #${id}`;
}

function renderMotos() {
  const body = $('#motos-body');
  body.innerHTML = '';
  $('#motos-empty').classList.toggle('hidden', state.motos.length > 0);
  state.motos.forEach(moto => {
    const row = document.createElement('tr');
    const tipo = moto.tipo_tecnologia === 'no_electronica' ? 'No electrónica' : 'Electrónica';
    const trabajo = moto.trabajo_actual;
    const estadosTrabajo = { recibida: 'Recibida', diagnostico: 'En diagnóstico', reparacion: 'En reparación', lista: 'Lista para entrega', entregada: 'Entregada' };
    const estadoTrabajo = trabajo
      ? `<span class="work-status ${escapeHtml(trabajo.estado)}">${estadosTrabajo[trabajo.estado] || escapeHtml(trabajo.estado)}</span><small>${escapeHtml(trabajo.numero)}</small>`
      : '<span class="work-status sin-orden">Sin orden de trabajo</span>';
    row.innerHTML = `<td>#${moto.id}</td><td>${escapeHtml(moto.marca)}</td><td>${escapeHtml(moto.modelo)}</td><td>${tipo}</td><td>${estadoTrabajo}</td>${isMechanic() ? `<td>${escapeHtml(moto.placa)}</td><td><button class="delete" data-delete="${moto.id}" aria-label="Eliminar moto">x</button></td>` : ''}`;
    body.append(row);
  });
  $('#moto-count').textContent = state.motos.length;
  fillSelect();
  renderMotoHealth();
  renderClientServiceHero();
}

function renderMotoHealth() {
  const target = $('#moto-health');
  if (!target || !isCustomer()) return;
  const priorityStates = {
    CRITICA: { label: 'Atención inmediata', health: 20, color: '#ee3d3b', action: 'Agenda una revisión urgente.' },
    ALTA: { label: 'Requiere revisión', health: 40, color: '#e2853c', action: 'Te recomendamos agendar servicio pronto.' },
    MEDIA: { label: 'Seguimiento recomendado', health: 65, color: '#d0a93f', action: 'Mantén esta moto bajo observación.' },
    BAJA: { label: 'En buen estado', health: 88, color: '#4f9a72', action: 'No hay acciones urgentes por ahora.' }
  };
  const diagnosticsByMoto = new Map();
  [...state.diags]
    .sort((first, second) => new Date(second.fecha || 0) - new Date(first.fecha || 0))
    .forEach(diag => {
      if (!diagnosticsByMoto.has(String(diag.moto_id))) diagnosticsByMoto.set(String(diag.moto_id), diag);
    });
  target.innerHTML = state.motos.map((moto, index) => {
    const diag = diagnosticsByMoto.get(String(moto.id));
    const stateInfo = diag
      ? priorityStates[(diag.prioridad || 'BAJA').toUpperCase()] || priorityStates.BAJA
      : { label: 'Sin diagnóstico', health: 100, color: '#77777d', action: 'Agenda una primera revisión para conocer su estado.' };
    const date = diag?.fecha
      ? new Date(diag.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'Aún sin revisión';
    const recommendation = diag?.recomendacion || stateInfo.action;
    const actionLabel = diag ? 'Ver resultado' : 'Agendar servicio';
    const actionView = diag ? 'resultados' : 'citas';
    return `<article class="moto-health-card" style="--health:${stateInfo.health}%;--health-color:${stateInfo.color};--health-delay:${index * 70}ms"><div class="moto-health-top"><div><p class="eyebrow">Estado de la moto</p><h3>${escapeHtml(moto.marca)} <em>${escapeHtml(moto.modelo)}</em></h3><small>${escapeHtml(moto.placa || 'Sin placa registrada')}</small></div><div class="moto-health-ring"><span>${stateInfo.health}<small>%</small></span></div></div><div class="moto-health-status"><i></i><strong>${stateInfo.label}</strong><time>Última revisión: ${date}</time></div><div class="moto-health-detail"><span>${diag ? 'Último resultado' : 'Siguiente paso'}</span><strong>${escapeHtml(diag?.codigo_error || 'Revisión pendiente')}</strong><p>${escapeHtml(recommendation)}</p></div><button class="text-btn moto-health-action" data-moto-action="${actionView}">${actionLabel} →</button></article>`;
  }).join('') || '<p class="empty panel">Registra tu primera moto para ver su ficha de estado.</p>';
}

function renderClientServiceHero() {
  const motoCount = $('#client-moto-count');
  if (!motoCount) return;
  motoCount.textContent = state.motos.length;
  $('#client-result-count').textContent = state.diags.length;
  const latest = state.diags[0]?.fecha;
  $('#client-latest-date').textContent = latest
    ? new Date(latest).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
    : 'Pendiente';
  $('#client-service-status').textContent = state.diags.length
    ? 'Tus resultados están actualizados. Revisa las recomendaciones de tu último servicio.'
    : state.motos.length
      ? 'Aún no tienes servicios registrados. Agenda una revisión cuando tu moto lo necesite.'
      : 'Registra tu primera moto para centralizar sus servicios y diagnósticos.';
}

function renderRecent() {
  const target = $('#recent');
  if (!state.diags.length) {
    target.innerHTML = '<p class="empty">Aun no hay resultados de servicio.</p>';
    return;
  }
  target.innerHTML = state.diags.slice(0, 4).map(diag => `<article class="recent-diagnostic"><span class="badge">${escapeHtml(diag.codigo_error)}</span><div class="recent-diagnostic-info"><strong>${escapeHtml(motoName(diag.moto_id, diag))}</strong><p>${escapeHtml(diag.descripcion || 'Resultado de servicio')}</p></div><time>${diag.fecha ? new Date(diag.fecha).toLocaleDateString('es-CO') : '-'}</time></article>`).join('');
}

function renderResults() {
  renderClientServiceHero();
  const target = $('#resultados-list');
  if (!state.diags.length) {
    target.innerHTML = '<p class="empty">Aun no tienes resultados de servicio disponibles.</p>';
    return;
  }
  target.innerHTML = state.diags.map(diag => {
    const detalles = Array.isArray(diag.detalles) && diag.detalles.length
      ? diag.detalles
      : [{ codigo: diag.codigo_error, descripcion: diag.descripcion || 'Sin descripcion disponible.' }];
    const codigos = detalles.map(detalle => `<div class="client-result-code"><strong>${escapeHtml(detalle.codigo)}</strong><p>${escapeHtml(detalle.descripcion)}</p></div>`).join('');
    const fecha = diag.fecha ? new Date(diag.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' }) : '-';
    return `<article class="client-result-card"><header><div><p class="eyebrow">Resultado del servicio</p><h3>${escapeHtml(motoName(diag.moto_id, diag))}${diag.moto?.placa ? ` - ${escapeHtml(diag.moto.placa)}` : ''}</h3></div><time>${fecha}</time></header><div class="client-result-codes">${codigos}</div></article>`;
  }).join('');
}

function renderDiagnostics() {
  const body = $('#diagnosticos-body');
  body.innerHTML = '';
  $('#diags-empty').classList.toggle('hidden', state.diags.length > 0);
  state.diags.forEach(diag => {
    const date = diag.fecha ? new Date(diag.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
    const detalles = Array.isArray(diag.detalles) && diag.detalles.length
      ? diag.detalles
      : [{ codigo: diag.codigo_error, descripcion: diag.descripcion || 'Sin descripcion disponible.' }];
    const codigos = detalles.map(detalle => `<article class="diagnostic-code-block"><span>Codigo detectado</span><strong>${escapeHtml(detalle.codigo)}</strong><p>${escapeHtml(detalle.descripcion)}</p></article>`).join('');
    const card = document.createElement('article');
    card.className = 'diagnostic-card';
    card.innerHTML = `<div class="diagnostic-card-head"><small>Diagnostico #${diag.id}</small><time>${date}</time></div><div class="diagnostic-code-list">${codigos}</div><div class="diagnostic-card-foot"><div><span>Moto</span><strong>${escapeHtml(motoName(diag.moto_id, diag))}</strong></div>${isMechanic() ? `<button class="delete" data-delete-diagnostic="${diag.id}" aria-label="Eliminar diagnostico">x</button>` : ''}</div>`;
    body.append(card);
  });
  $('#diag-count').textContent = state.diags.length;
  renderMotoHealth();
  renderRecent();
  renderResults();
}

function renderPrioridades() {
  const body = $('#prioridades-body');
  body.innerHTML = '';
  $('#prioridades-empty').classList.toggle('hidden', state.prioridades.length > 0);
  state.prioridades.forEach(item => {
    const card = document.createElement('article');
    const priorityClass = (item.prioridad || 'BAJA').toLowerCase();
    card.className = `priority-card priority-${priorityClass}`;
    card.innerHTML = `<div class="priority-card-head"><span class="priority-pill">${escapeHtml(item.prioridad)}</span><time>${item.fecha ? new Date(item.fecha).toLocaleDateString('es-CO') : '-'}</time></div><div><p class="eyebrow">${escapeHtml(motoName(item.moto_id, item))}</p><h3>${escapeHtml(item.codigo_error)}</h3></div><p class="priority-reason">${escapeHtml(item.motivo_prioridad)}</p><div class="priority-recommendation"><span>Recomendación</span><p>${escapeHtml(item.recomendacion)}</p></div></article>`;
    body.append(card);
  });
}

function renderInventario() {
  const body = $('#inventario-body');
  body.innerHTML = '';
  $('#inventario-empty').classList.toggle('hidden', state.inventario.length > 0);
  state.inventario.forEach(item => {
    const labels = { disponible: 'Disponible', bajo: 'Stock bajo', agotado: 'Agotado' };
    const row = document.createElement('tr');
    const acciones = canManageInventory() ? `<button class="text-btn" data-edit-item="${item.id}">Editar</button><button class="delete" data-delete-item="${item.id}" aria-label="Eliminar ítem">x</button>` : '<small>Solo lectura</small>';
    row.innerHTML = `<td>#${item.id}</td><td><strong>${escapeHtml(item.nombre)}</strong>${item.proveedor ? `<br><small>${escapeHtml(item.proveedor)}</small>` : ''}</td><td>${escapeHtml(item.categoria)}</td><td>${item.cantidad} ${escapeHtml(item.unidad)}</td><td>${formatCurrency(item.precio)}</td><td>${item.stock_minimo}</td><td><span class="inventory-status ${escapeHtml(item.estado)}">${labels[item.estado] || 'Disponible'}</span></td><td>${acciones}</td>`;
    body.append(row);
  });
  $('#inventario-count').textContent = state.inventario.length;
  $('#inventario-bajo-count').textContent = state.inventario.filter(item => item.estado !== 'disponible').length;
  $('#inventario-cat-count').textContent = new Set(state.inventario.map(item => item.categoria)).size;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2 }).format(Number(value || 0));
}

function renderFacturas() {
  const cliente = isCustomer();
  const body = cliente ? $('#facturas-cliente-body') : $('#facturacion-body');
  const empty = cliente ? $('#facturas-cliente-empty') : $('#facturacion-empty');
  body.innerHTML = '';
  empty.classList.toggle('hidden', state.facturas.length > 0);
  state.facturas.forEach(factura => {
    const moto = factura.moto ? `${factura.moto.marca} ${factura.moto.modelo} - ${factura.moto.placa}` : '-';
    const row = document.createElement('tr');
    const estados = { pendiente: 'Pendiente', pagada: 'Pagada', anulada: 'Anulada' };
    const estado = estados[factura.estado] || factura.estado;
    const base = `<td><strong>${escapeHtml(factura.numero)}</strong></td><td>${new Date(`${factura.fecha}T00:00:00`).toLocaleDateString('es-CO')}</td>`;
    const descargar = `<button class="text-btn" data-download-factura="${factura.id}">PDF</button>`;
    if (cliente) {
      row.innerHTML = `${base}<td>${escapeHtml(moto)}</td><td>${formatCurrency(factura.total)}</td><td><span class="invoice-status ${escapeHtml(factura.estado)}">${estado}</span></td><td>${descargar}</td>`;
    } else {
      const puedeEstado = isWorkshopOwner() && factura.estado === 'pendiente';
      const selector = puedeEstado
        ? `<select class="order-status" data-factura-estado="${factura.id}">${['pendiente', 'pagada'].map(key => `<option value="${key}" ${factura.estado === key ? 'selected' : ''}>${estados[key]}</option>`).join('')}</select>`
        : `<span class="invoice-status ${escapeHtml(factura.estado)}">${estado}</span>`;
      const editable = isWorkshopOwner() && factura.estado === 'pendiente';
      const editar = editable ? `<button class="text-btn" data-edit-factura="${factura.id}">Editar</button><button class="delete" data-delete-factura="${factura.id}" aria-label="Anular factura">x</button>` : '';
      row.innerHTML = `${base}<td>${escapeHtml(factura.cliente?.nombre || '-')}</td><td>${escapeHtml(moto)}</td><td>${formatCurrency(factura.total)}</td><td>${selector}</td><td>${editar}${descargar}</td>`;
    }
    body.append(row);
  });
}

function fillSelect() {
  const select = $('#scan-moto');
  const electronicas = state.motos.filter(moto => moto.tipo_tecnologia !== 'no_electronica');
  select.innerHTML = '<option value="">Elige una moto electrónica</option>' + electronicas.map(moto => `<option value="${moto.id}">${escapeHtml(moto.marca)} ${escapeHtml(moto.modelo)}${moto.placa ? ` - ${escapeHtml(moto.placa)}` : ''}</option>`).join('');
}

function fillRevisionMotoSelect() {
  const select = $('#revision-moto');
  if (!select) return;
  const noElectronicas = state.motos.filter(moto => moto.tipo_tecnologia === 'no_electronica');
  select.innerHTML = '<option value="">Elige una moto no electrónica</option>' + noElectronicas.map(moto => `<option value="${moto.id}">${escapeHtml(moto.marca)} ${escapeHtml(moto.modelo)}${moto.placa ? ` - ${escapeHtml(moto.placa)}` : ''}</option>`).join('');
}

function fillCitaSelect(selected = '') {
  const select = $('#cita-moto');
  select.innerHTML = '<option value="">Elige una moto</option>' + state.motos.map(moto => `<option value="${moto.id}" ${String(moto.id) === String(selected) ? 'selected' : ''}>${escapeHtml(moto.marca)} ${escapeHtml(moto.modelo)} - ${escapeHtml(moto.placa)}</option>`).join('');
}

function renderCitas() {
  const body = $('#citas-body');
  body.innerHTML = '';
  $('#citas-empty').classList.toggle('hidden', state.citas.length > 0);
  state.citas.forEach(cita => {
    const row = document.createElement('tr');
    const acciones = isMechanic()
      ? `<button class="text-btn" data-edit-cita="${cita.id}">Editar</button><button class="delete" data-delete-cita="${cita.id}" aria-label="Eliminar cita">x</button>`
      : `<button class="delete" data-delete-cita="${cita.id}" aria-label="Cancelar cita">Cancelar</button>`;
    row.innerHTML = `<td>${new Date(`${cita.fecha}T00:00:00`).toLocaleDateString('es-CO')}</td><td>${escapeHtml(cita.moto ? `${cita.moto.marca} ${cita.moto.modelo}` : '-')}</td><td>${escapeHtml(cita.moto?.cliente || '-')}</td><td>${escapeHtml(cita.descripcion || '-')}</td><td>${acciones}</td>`;
    body.append(row);
  });
}

async function loadMotos() {
  try {
    state.motos = listOf(await api((isMechanic() || isAdmin()) ? '/motos/detalle?per_page=200' : '/motos?per_page=200'));
    renderMotos();
  } catch (error) { toast(error.message); }
}

async function loadDiagnostics() {
  try {
    state.diags = listOf(await api((isMechanic() || isAdmin()) ? '/diagnosticos?per_page=200' : '/mis_diagnosticos?per_page=200'));
    renderDiagnostics();
  } catch (error) { toast(error.message); }
}

async function loadCitas() {
  try {
    state.citas = listOf(await api(isMechanic() ? '/citas/detalle?per_page=200' : '/mis_citas?per_page=200'));
    renderCitas();
  } catch (error) { toast(error.message); }
}

async function loadPrioridades() {
  try {
    state.prioridades = listOf(await api('/prioridades'));
    renderPrioridades();
  } catch (error) { toast(error.message); }
}

async function loadInventario() {
  try {
    state.inventario = listOf(await api('/inventario?per_page=200'));
    renderInventario();
  } catch (error) { toast(error.message); }
}

async function loadFacturas() {
  try {
    state.facturas = listOf(await api(isCustomer() ? '/mis_facturas?per_page=200' : '/facturas?per_page=200'));
    renderFacturas();
  } catch (error) { toast(error.message); }
}

function renderMecanicos() {
  const body = $('#mecanicos-body');
  body.innerHTML = '';
  $('#mecanicos-empty').classList.toggle('hidden', state.mecanicos.length > 0);
  state.mecanicos.forEach(mecanico => {
    const row = document.createElement('tr');
    row.innerHTML = `<td>${escapeHtml(mecanico.email)}</td><td><button class="delete" data-delete-mecanico="${mecanico.id}" aria-label="Eliminar mecánico">×</button></td>`;
    body.append(row);
  });
}

async function loadMecanicos() {
  try {
    state.mecanicos = await api('/mecanicos');
    renderMecanicos();
  } catch (error) { toast(error.message); }
}

async function loadTalleres() {
  if (state.talleres) return state.talleres;
  const response = await fetch('/talleres');
  const talleres = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(talleres.error || 'No fue posible cargar los talleres.');
  if (!Array.isArray(talleres)) throw new Error('La respuesta de talleres no es válida.');
  state.talleres = talleres;
  return state.talleres;
}

async function loadCuenta() {
  if (isCustomer()) {
    const select = $('#cambiar-taller-select');
    let currentWorkshopId = state.tallerId;
    select.disabled = true;
    select.replaceChildren(new Option('Cargando talleres...', ''));
    loadTalleres().then(async talleres => {
      if (currentWorkshopId == null) {
        const cuenta = await api('/mi-cuenta');
        currentWorkshopId = cuenta.taller_id;
      }
      const disponibles = talleres.filter(
        taller => String(taller.id) !== String(currentWorkshopId)
      );
      select.replaceChildren(new Option(
        disponibles.length ? 'Selecciona otro taller' : 'No hay otros talleres disponibles',
        ''
      ));
      disponibles.forEach(taller => select.add(new Option(
        `${taller.nombre} · ${taller.ciudad}`, taller.id
      )));
      select.disabled = disponibles.length === 0;
    }).catch(error => {
      select.replaceChildren(new Option('No se pudieron cargar los talleres', ''));
      select.disabled = true;
      toast(error.message);
    });
  }
  try {
    const cuenta = await api('/mi-cuenta');
    $('#cuenta-email').value = cuenta.email || state.username;
    $('#cuenta-taller').textContent = cuenta.taller_nombre || 'Taller no disponible';
  } catch (error) { toast(error.message); }
}

function renderOrdenes() {
  const body = $('#ordenes-body');
  body.innerHTML = '';
  $('#ordenes-empty').classList.toggle('hidden', state.ordenes.length > 0);
  const estados = { recibida: 'Recibida', diagnostico: 'En diagnóstico', reparacion: 'En reparación', lista: 'Lista', entregada: 'Entregada', cancelada: 'Cancelada' };
  state.ordenes.forEach(orden => {
    const repuestos = orden.repuestos.length
      ? orden.repuestos.map(item => `${escapeHtml(item.nombre)} ×${item.cantidad} · ${formatCurrency(item.precio_unitario)}`).join('<br>')
      : '<small>Sin repuestos</small>';
    const cerrada = orden.estado === 'cancelada';
    const entregada = orden.estado === 'entregada';
    const cancelar = (cerrada || entregada) ? '' : `<button class="delete" data-cancelar-orden="${orden.id}" aria-label="Cancelar orden">Cancelar</button>`;
    const manoObra = cerrada || entregada
      ? formatCurrency(orden.mano_obra)
      : `<input class="order-labor" data-orden-mano="${orden.id}" type="number" min="0" step="0.01" value="${Number(orden.mano_obra || 0)}" aria-label="Mano de obra">`;
    const row = document.createElement('tr');
    row.innerHTML = `<td><strong>${escapeHtml(orden.numero)}</strong></td><td>${escapeHtml(orden.moto?.marca)} ${escapeHtml(orden.moto?.modelo)}<br><small>${escapeHtml(orden.moto?.cliente || '')}</small></td><td>${escapeHtml(orden.descripcion)}</td><td>${manoObra}</td><td>${repuestos}</td><td><select class="order-status" data-orden-estado="${orden.id}" ${cerrada || entregada ? 'disabled' : ''}>${Object.entries(estados).filter(([key]) => key !== 'cancelada' || cerrada).map(([key, label]) => `<option value="${key}" ${orden.estado === key ? 'selected' : ''} ${key === 'cancelada' && entregada ? 'disabled' : ''}>${label}</option>`).join('')}</select> ${cancelar}</td>`;
    body.append(row);
  });
}

async function loadOrdenes() {
  try {
    state.ordenes = listOf(await api('/ordenes-servicio?per_page=200'));
    renderOrdenes();
  } catch (error) { toast(error.message); }
}

async function loadPanelTaller() {
  if (!isMechanic()) return;
  try {
    const panel = await api('/panel-taller');
    $('#moto-count').textContent = panel.servicios_mes;
    $('#diag-count').textContent = panel.ordenes_activas;
    $('#view-inicio .stats article:nth-child(1) [data-admin]').textContent = 'Servicios últimos 30 días';
    $('#view-inicio .stats article:nth-child(2) p').textContent = 'Órdenes activas';
    $('#view-inicio .stats article:nth-child(3) p').textContent = panel.stock_bajo ? `Stock bajo: ${panel.stock_bajo}` : 'Inventario al día';
    $('#view-inicio .stats article:nth-child(3) strong').textContent = formatCurrency(panel.ventas_mes);
    renderWorkshopDashboard(panel);
  } catch (error) { /* El resumen no debe impedir cargar el panel. */ }
}

function renderWorkshopDashboard(panel) {
  const estados = { recibida: 'Recibida', diagnostico: 'En diagnóstico', reparacion: 'En reparación', lista: 'Lista', entregada: 'Entregada' };
  const orders = panel.ordenes_recientes || [];
  $('#workshop-orders').innerHTML = orders.length
    ? orders.map(order => `<article class="workshop-row"><div><strong>${escapeHtml(order.numero)}</strong><p>${escapeHtml(order.moto?.marca)} ${escapeHtml(order.moto?.modelo)} · ${escapeHtml(order.moto?.cliente || 'Sin cliente')}</p></div><span class="workshop-status ${escapeHtml(order.estado)}">${estados[order.estado] || escapeHtml(order.estado)}</span></article>`).join('')
    : '<p class="empty">Aún no hay órdenes de servicio.</p>';
  const alerts = panel.alertas_inventario || [];
  $('#workshop-stock').innerHTML = alerts.length
    ? alerts.map(item => `<article class="workshop-row"><div><strong>${escapeHtml(item.nombre)}</strong><p>Mínimo: ${item.stock_minimo} ${escapeHtml(item.unidad)}</p></div><span class="stock-quantity">${item.cantidad} ${escapeHtml(item.unidad)}</span></article>`).join('')
    : '<p class="empty workshop-ok">✓ Inventario al día. No hay alertas de stock.</p>';
}

function show(view) {
  if (isMechanic() && !isWorkshopOwner() && view === 'inicio') view = 'ordenes';
  if (isCustomer() && !['escritorio', 'inicio', 'resultados', 'citas', 'motos', 'facturas', 'cuenta'].includes(view)) view = 'resultados';
  if (!isMechanic() && view === 'scanner') view = 'inicio';
  if (view === 'mecanicos' && !isWorkshopOwner()) view = 'inicio';
  $$('.view').forEach(element => element.classList.toggle('active', element.id === `view-${view}`));
  $$('.nav').forEach(element => element.classList.toggle('active', element.dataset.view === view));
  const titles = { escritorio: 'Escritorio', inicio: 'Resumen', resultados: 'Resultados del servicio', motos: 'Motos', citas: 'Citas', scanner: 'Escaner OCR', 'revision-mecanica': 'Revisión mecánica', prioridades: 'Prioridades', diagnosticos: 'Diagnosticos', inventario: 'Inventario', facturas: 'Mis facturas', facturacion: 'Facturación' };
  $('#title').textContent = view === 'mecanicos' ? 'Mi equipo' : view === 'cuenta' ? 'Ajustes de cuenta' : view === 'ordenes' ? 'Órdenes de servicio' : titles[view];
  $('#overline').textContent = isMechanic() ? 'Panel de mecanico' : isAdmin() ? 'Administracion' : 'Panel de cliente';
  $('#back-to-desktop').classList.toggle('hidden', view === 'escritorio');
  $('#account-menu-shell').classList.toggle('hidden', view !== 'escritorio');
  closeAccountMenu();
  if (view === 'escritorio') $('#desktop-greeting').textContent = state.username.split(' ')[0];
  if (view === 'motos') loadMotos();
  if (view === 'citas') { loadMotos().then(() => fillCitaSelect()); loadCitas(); }
  if (view === 'prioridades') loadPrioridades();
  if (view === 'diagnosticos' || view === 'resultados') loadDiagnostics();
  if (view === 'scanner') fillSelect();
  if (view === 'revision-mecanica') { loadMotos().then(fillRevisionMotoSelect); }
  if (view === 'inventario') loadInventario();
  if (view === 'mecanicos') loadMecanicos();
  if (view === 'cuenta') loadCuenta();
  if (view === 'ordenes') loadOrdenes();
  if (view === 'facturas' || view === 'facturacion') loadFacturas();
}

async function boot() {
  if (!state.role || !state.username) return;
  $('#user-name').textContent = state.username;
  $('#initial').textContent = state.username.charAt(0).toUpperCase();
  roleUI();
  $('#landing-view').classList.add('hidden');
  $('#workshop-view').classList.add('hidden');
  $('#auth-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  const consentDialog = $('#consentimiento-modal');
  if (state.requiresConsent) {
    if (!consentDialog.open) {
      $('#consentimiento-form').reset();
      consentDialog.showModal();
    }
    return;
  }
  if (consentDialog.open) consentDialog.close();
  playGarageTransition();
  if (isCustomer()) window.setTimeout(playClientWelcome, 2350);
  await Promise.all([loadMotos(), loadDiagnostics()]);
  if (isWorkshopOwner()) await loadPanelTaller();
  show('escritorio');
}

$$('[data-tab]').forEach(button => button.addEventListener('click', () => {
  const login = button.dataset.tab === 'login';
  $$('.tab').forEach(item => item.classList.toggle('active', item === button));
  $('#login-form').classList.toggle('hidden', !login);
  $('#recovery-box').classList.toggle('hidden', !login);
  $('#register-form').classList.toggle('hidden', login);
}));

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const data = await api('/login', { method: 'POST', body: JSON.stringify({ username: form.get('email'), password: form.get('password') }) });
    aplicarUsuario(data.usuario);
    await boot();
    toast(data.mensaje || 'Sesion iniciada.', 'success');
  } catch (error) { toast(error.message); }
});

$('#recovery-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('#recovery-status');
  status.textContent = '';
  setFormPending(form, true, 'Enviando enlace...');
  try {
    const response = await api('/mi-cuenta/recuperar', {
      method: 'POST',
      body: JSON.stringify({ email: form.elements.email.value })
    });
    status.textContent = response.mensaje;
    form.reset();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setFormPending(form, false);
  }
});

$('#register-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const data = await api('/register', {
      method: 'POST',
      body: JSON.stringify({
        username: form.get('email'),
        password: form.get('password'),
        nombre: form.get('name'),
        taller_id: form.get('taller_id'),
        acepto_tratamiento: form.elements.acepto_tratamiento.checked
      })
    });
    toast(data.mensaje || 'Cuenta creada. Ya puedes iniciar sesión.', 'success');
    if (data.usuario) {
      aplicarUsuario(data.usuario);
      await boot();
    } else {
      document.querySelector('[data-tab="login"]').click();
      $('#login-form [name="email"]').value = form.get('email');
    }
    event.currentTarget.reset();
  } catch (error) { toast(error.message); }
});

$('#consentimiento-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('#consentimiento-status');
  const submit = form.querySelector('button[type="submit"]');
  status.textContent = '';
  submit.disabled = true;
  try {
    const data = await api('/mi-cuenta/consentimiento', {
      method: 'POST',
      body: JSON.stringify({
        acepto_tratamiento: form.elements.acepto_tratamiento.checked
      })
    });
    aplicarUsuario(data.usuario);
    $('#consentimiento-modal').close();
    toast(data.mensaje || 'Aceptación registrada.', 'success');
    await boot();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

$$('.nav').forEach(button => button.addEventListener('click', () => show(button.dataset.view)));
$$('[data-go]').forEach(button => button.addEventListener('click', event => {
  event.preventDefault();
  show(button.dataset.go);
}));
$('#moto-health').addEventListener('click', event => {
  const action = event.target.closest('[data-moto-action]');
  if (action) show(action.dataset.motoAction);
});
async function logout() {
  try { await api('/logout', { method: 'POST', silent401: true }); }
  catch { /* La cookie se elimina igualmente al recargar si ya no era válida. */ }
  clearSession();
  location.reload();
}

function closeAccountMenu() {
  $('#account-menu').classList.add('hidden');
  $('#account-menu-button').setAttribute('aria-expanded', 'false');
}

$('#account-logout').addEventListener('click', logout);
$('#consentimiento-logout').addEventListener('click', logout);
$('#account-menu-button').addEventListener('click', () => {
  const menu = $('#account-menu');
  const isHidden = menu.classList.toggle('hidden');
  $('#account-menu-button').setAttribute('aria-expanded', String(!isHidden));
});
$('#account-menu [data-go]').addEventListener('click', event => {
  show(event.currentTarget.dataset.go);
  closeAccountMenu();
});
document.addEventListener('click', event => {
  if (!event.target.closest('.account-menu')) closeAccountMenu();
});
function openMotoModal() {
  $('#moto-form').reset();
  $('#moto-modal').showModal();
}

$('#add-moto').addEventListener('click', () => openMotoModal());
$('#moto-modal .close').addEventListener('click', () => $('#moto-modal').close());

function openCitaModal(cita = null) {
  fillCitaSelect(cita?.moto?.id || '');
  $('#cita-id').value = cita?.id || '';
  $('#cita-fecha').value = cita?.fecha || '';
  $('#cita-descripcion').value = cita?.descripcion || '';
  $('#cita-modal-label').textContent = cita ? 'Editar cita' : 'Nueva cita';
  $('#cita-modal-title').textContent = cita ? 'Actualiza el servicio' : 'Agendar servicio';
  $('#save-cita').textContent = cita ? 'Guardar cambios' : 'Agendar cita';
  $('#cita-modal').showModal();
}

$('#add-cita').addEventListener('click', async () => {
  await loadMotos();
  if (isCustomer() && !state.motos.length) {
    openAppointmentAfterMoto = true;
    toast('Primero registra tu moto para poder agendar la cita.', 'success');
    openMotoModal();
    return;
  }
  openCitaModal();
});
$$('.close-cita').forEach(button => button.addEventListener('click', () => $('#cita-modal').close()));

$('#moto-form').addEventListener('submit', async event => {
  event.preventDefault();
  setFormPending(event.currentTarget, true, 'Registrando moto...');
  try {
    const data = await api('/motos', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
    $('#moto-modal').close();
    event.currentTarget.reset();
    toast(data.mensaje || 'Moto registrada.', 'success');
    await loadMotos();
    if (openAppointmentAfterMoto) {
      openAppointmentAfterMoto = false;
      openCitaModal();
    }
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#motos-body').addEventListener('click', async event => {
  const button = event.target.closest('[data-delete]');
  if (!button || !confirm('Eliminar esta moto?')) return;
  try {
    const data = await api(`/motos/${button.dataset.delete}`, { method: 'DELETE' });
    toast(data.mensaje || 'Moto eliminada.', 'success');
    loadMotos();
  } catch (error) { toast(error.message); }
});

$('#cita-form').addEventListener('submit', async event => {
  event.preventDefault();
  const id = $('#cita-id').value;
  const data = Object.fromEntries(new FormData(event.currentTarget));
  setFormPending(event.currentTarget, true, id ? 'Guardando cambios...' : 'Agendando cita...');
  try {
    const response = await api(id ? `/citas/${id}` : '/citas', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
    $('#cita-modal').close();
    toast(response.mensaje || 'Cita guardada.', 'success');
    loadCitas();
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#citas-body').addEventListener('click', async event => {
  const edit = event.target.closest('[data-edit-cita]');
  if (edit) {
    const cita = state.citas.find(item => String(item.id) === edit.dataset.editCita);
    if (cita) openCitaModal(cita);
    return;
  }
  const remove = event.target.closest('[data-delete-cita]');
  if (!remove || !confirm('Eliminar esta cita?')) return;
  try {
    const response = await api(`/citas/${remove.dataset.deleteCita}`, { method: 'DELETE' });
    toast(response.mensaje || 'Cita eliminada.', 'success');
    loadCitas();
  } catch (error) { toast(error.message); }
});

$('#diagnosticos-body').addEventListener('click', async event => {
  const button = event.target.closest('[data-delete-diagnostic]');
  if (!button || !confirm('Eliminar este diagnostico?')) return;
  try {
    const response = await api(`/diagnosticos/${button.dataset.deleteDiagnostic}`, { method: 'DELETE' });
    toast(response.mensaje || 'Diagnostico eliminado.', 'success');
    loadDiagnostics();
  } catch (error) { toast(error.message); }
});

function openInventarioModal(item = null) {
  const form = $('#inventario-form');
  form.reset();
  $('#inventario-id').value = item?.id || '';
  if (item) {
    for (const field of ['nombre', 'categoria', 'unidad', 'cantidad', 'stock_minimo', 'precio', 'proveedor']) {
      form.elements[field].value = item[field] ?? '';
    }
  }
  $('#inventario-modal .eyebrow').textContent = item ? 'Editar ítem' : 'Nuevo ítem';
  $('#inventario-modal h2').textContent = item ? 'Actualizar inventario' : 'Agregar al inventario';
  $('#save-item').textContent = item ? 'Guardar cambios' : 'Guardar ítem';
  $('#inventario-modal').showModal();
}

$('#add-item').addEventListener('click', () => openInventarioModal());
$$('.close-inventario').forEach(button => button.addEventListener('click', () => $('#inventario-modal').close()));

$('#inventario-form').addEventListener('submit', async event => {
  event.preventDefault();
  const id = $('#inventario-id').value;
  const data = Object.fromEntries(new FormData(event.currentTarget));
  setFormPending(event.currentTarget, true, id ? 'Actualizando inventario...' : 'Agregando al inventario...');
  try {
    const response = await api(id ? `/inventario/${id}` : '/inventario', {
      method: id ? 'PUT' : 'POST', body: JSON.stringify(data)
    });
    $('#inventario-modal').close();
    toast(response.mensaje || 'Ítem guardado.', 'success');
    loadInventario();
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#inventario-body').addEventListener('click', async event => {
  const edit = event.target.closest('[data-edit-item]');
  if (edit) {
    const item = state.inventario.find(candidate => String(candidate.id) === edit.dataset.editItem);
    if (item) openInventarioModal(item);
    return;
  }
  const remove = event.target.closest('[data-delete-item]');
  if (!remove || !confirm('¿Eliminar este ítem del inventario?')) return;
  try {
    const response = await api(`/inventario/${remove.dataset.deleteItem}`, { method: 'DELETE' });
    toast(response.mensaje || 'Ítem eliminado.', 'success');
    loadInventario();
  } catch (error) { toast(error.message); }
});

$('#cuenta-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const password = form.elements.password.value;
  const passwordActual = form.elements.password_actual.value;
  if (password !== form.elements.password_confirm.value) {
    toast('Las contraseñas no coinciden.');
    return;
  }
  if (password && !passwordActual) {
    toast('Ingresa tu contraseña actual para cambiarla.');
    return;
  }
  const payload = { email: form.elements.email.value };
  if (password) {
    payload.password = password;
    payload.password_actual = passwordActual;
  }
  setFormPending(form, true, 'Guardando cambios...');
  try {
    const response = await api('/mi-cuenta', {
      method: 'PUT',
      body: JSON.stringify(payload),
      silent401: true
    });
    if (response.usuario) aplicarUsuario(response.usuario);
    form.elements.password.value = '';
    form.elements.password_confirm.value = '';
    form.elements.password_actual.value = '';
    toast(response.mensaje || 'Cuenta actualizada.', 'success');
  } catch (error) { toast(error.message); }
  finally { setFormPending(form, false); }
});

$('#cambiar-taller-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.elements.taller_id.value) {
    toast('Selecciona el nuevo taller.');
    return;
  }
  const status = $('#cambiar-taller-status');
  status.textContent = '';
  setFormPending(form, true, 'Enviando solicitud...');
  try {
    const response = await api('/mi-cuenta/cambiar-taller', {
      method: 'POST',
      body: JSON.stringify({ taller_id: form.elements.taller_id.value })
    });
    status.textContent = response.mensaje;
    form.reset();
  } catch (error) {
    status.textContent = error.message;
    toast(error.message);
  } finally {
    setFormPending(form, false);
  }
});

$('#exportar-datos').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const datos = await api('/mi-cuenta/exportar');
    const blob = new Blob([JSON.stringify(datos, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `motosmart-datos-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Copia de tus datos descargada.', 'success');
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

$('#eliminar-cuenta-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const password = form.elements.password.value;
  if (!password) {
    toast('Ingresa tu contraseña actual para eliminar la cuenta.');
    return;
  }
  if (!confirm('Se anonimizarán tus datos de contacto y perderás el acceso a la cuenta. ¿Continuar?')) return;
  if (!confirm('Esta acción no se puede deshacer. ¿Confirmas la eliminación definitiva?')) return;
  setFormPending(form, true, 'Eliminando cuenta...');
  try {
    const response = await api('/mi-cuenta', {
      method: 'DELETE',
      body: JSON.stringify({ password, confirmar: 'ELIMINAR' }),
      silent401: true
    });
    form.reset();
    toast(response.mensaje || 'Tu cuenta fue eliminada.', 'success');
    clearSession();
    window.setTimeout(() => window.location.reload(), 1400);
  } catch (error) {
    toast(error.message);
  } finally {
    setFormPending(form, false);
  }
});

function renderOrdenRepuesto() {
  const row = document.createElement('div');
  row.className = 'order-part-row';
  row.innerHTML = `<select class="orden-repuesto-item"><option value="">Selecciona un repuesto</option>${state.inventario.map(item => `<option value="${item.id}">${escapeHtml(item.nombre)} (${item.cantidad} ${escapeHtml(item.unidad)})</option>`).join('')}</select><input class="orden-repuesto-cantidad" type="number" min="1" step="1" value="1" aria-label="Cantidad"><button class="delete remove-orden-repuesto" type="button" aria-label="Quitar repuesto">×</button>`;
  $('#orden-repuestos').append(row);
}

async function openOrdenModal() {
  await Promise.all([loadMotos(), loadInventario()]);
  const select = $('#orden-moto');
  select.innerHTML = '<option value="">Elige una moto</option>' + state.motos.map(moto => `<option value="${moto.id}">${escapeHtml(moto.marca)} ${escapeHtml(moto.modelo)} - ${escapeHtml(moto.placa)}</option>`).join('');
  $('#orden-form').reset();
  $('#orden-repuestos').innerHTML = '';
  $('#orden-modal').showModal();
}

$('#add-orden').addEventListener('click', openOrdenModal);
$('#add-orden-repuesto').addEventListener('click', renderOrdenRepuesto);
$$('.close-orden').forEach(button => button.addEventListener('click', () => $('#orden-modal').close()));
$('#orden-repuestos').addEventListener('click', event => event.target.closest('.remove-orden-repuesto')?.parentElement.remove());

$('#orden-form').addEventListener('submit', async event => {
  event.preventDefault();
  const repuestos = [...document.querySelectorAll('.order-part-row')]
    .map(row => ({ inventario_id: row.querySelector('.orden-repuesto-item').value, cantidad: row.querySelector('.orden-repuesto-cantidad').value }))
    .filter(item => item.inventario_id);
  setFormPending(event.currentTarget, true, 'Creando orden...');
  try {
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.repuestos = repuestos;
    const response = await api('/ordenes-servicio', { method: 'POST', body: JSON.stringify(data) });
    $('#orden-modal').close();
    toast(response.mensaje || 'Orden creada.', 'success');
    await Promise.all([loadOrdenes(), loadInventario(), loadPanelTaller()]);
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#ordenes-body').addEventListener('change', async event => {
  const labor = event.target.closest('[data-orden-mano]');
  if (labor) {
    try {
      const response = await api(`/ordenes-servicio/${labor.dataset.ordenMano}`, {
        method: 'PATCH', body: JSON.stringify({ mano_obra: labor.value })
      });
      toast(response.mensaje || 'Mano de obra actualizada.', 'success');
      loadOrdenes();
    } catch (error) { toast(error.message); loadOrdenes(); }
    return;
  }
  const select = event.target.closest('[data-orden-estado]');
  if (!select) return;
  try {
    const response = await api(`/ordenes-servicio/${select.dataset.ordenEstado}/estado`, { method: 'PUT', body: JSON.stringify({ estado: select.value }) });
    toast((response.notificacion_enviada || response.notificacion_programada) ? 'Estado actualizado; el aviso al cliente quedó en cola.' : (response.mensaje || 'Estado actualizado.'), 'success');
    loadOrdenes();
    loadPanelTaller();
  } catch (error) { toast(error.message); loadOrdenes(); }
});

$('#ordenes-body').addEventListener('click', async event => {
  const button = event.target.closest('[data-cancelar-orden]');
  if (!button || !confirm('¿Cancelar esta orden y devolver los repuestos al inventario?')) return;
  try {
    const response = await api(`/ordenes-servicio/${button.dataset.cancelarOrden}/cancelar`, { method: 'POST', body: JSON.stringify({}) });
    toast(response.mensaje || 'Orden cancelada.', 'success');
    await Promise.all([loadOrdenes(), loadInventario(), loadPanelTaller()]);
  } catch (error) { toast(error.message); }
});

$('#mecanico-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  setFormPending(form, true, 'Agregando mecánico...');
  try {
    const response = await api('/mecanicos', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    form.reset();
    toast(response.mensaje || 'Mecánico agregado.', 'success');
    await loadMecanicos();
  } catch (error) { toast(error.message); }
  finally { setFormPending(form, false); }
});

$('#mecanicos-body').addEventListener('click', async event => {
  const remove = event.target.closest('[data-delete-mecanico]');
  if (!remove || !confirm('¿Eliminar el acceso de este mecánico? Sus sesiones se revocarán.')) return;
  try {
    const response = await api(`/mecanicos/${remove.dataset.deleteMecanico}`, { method: 'DELETE' });
    toast(response.mensaje || 'Acceso eliminado.', 'success');
    loadMecanicos();
  } catch (error) { toast(error.message); }
});

function fillFacturaMoto(selected = '') {
  const select = $('#factura-moto');
  select.innerHTML = '<option value="">Elige una moto</option>' + state.motos.map(moto =>
    `<option value="${moto.id}" ${String(moto.id) === String(selected) ? 'selected' : ''}>${escapeHtml(moto.marca)} ${escapeHtml(moto.modelo)} - ${escapeHtml(moto.placa)}</option>`
  ).join('');
}

function fillFacturaOrden(selected = '') {
  const select = $('#factura-orden');
  const estados = { recibida: 'Recibida', diagnostico: 'En diagnóstico', reparacion: 'En reparación', lista: 'Lista', entregada: 'Entregada', cancelada: 'Cancelada' };
  select.innerHTML = '<option value="">Factura manual (sin orden)</option>' + state.ordenes.map(orden =>
    `<option value="${orden.id}" ${String(orden.id) === String(selected) ? 'selected' : ''} ${orden.estado === 'cancelada' && String(orden.id) !== String(selected) ? 'disabled' : ''}>${escapeHtml(orden.numero)} · ${escapeHtml(orden.moto?.placa || '')} · ${estados[orden.estado] || escapeHtml(orden.estado)}</option>`
  ).join('');
}

function actualizarFacturaDesglose() {
  const form = $('#factura-form');
  const ordenId = $('#factura-orden').value;
  const orden = state.ordenes.find(item => String(item.id) === String(ordenId));
  const manual = !orden;
  const subtotalInput = form.elements.subtotal;
  const motoSelect = $('#factura-moto');
  $('#factura-manual').hidden = !manual;
  $('#factura-moto-manual').hidden = !manual;
  subtotalInput.disabled = !manual;
  subtotalInput.required = manual;
  motoSelect.disabled = !manual;
  motoSelect.required = manual;

  const breakdown = $('#factura-desglose');
  const iva = Number(form.elements.iva.value || 0);
  let subtotal = 0;
  let detalles = [];
  if (orden) {
    detalles = orden.repuestos.map(repuesto => {
      const importe = Number(repuesto.precio_unitario || 0) * Number(repuesto.cantidad || 0);
      subtotal += importe;
      return `<p><span>${escapeHtml(repuesto.nombre)} ×${repuesto.cantidad}</span><strong>${formatCurrency(importe)}</strong></p>`;
    });
    const labor = Number(orden.mano_obra || 0);
    subtotal += labor;
    detalles.push(`<p><span>Mano de obra</span><strong>${formatCurrency(labor)}</strong></p>`);
  } else {
    subtotal = Number(subtotalInput.value || 0);
    detalles.push(`<p><span>Subtotal manual</span><strong>${formatCurrency(subtotal)}</strong></p>`);
  }
  const total = subtotal * (1 + iva / 100);
  breakdown.innerHTML = `${detalles.join('')}<p><span>Subtotal</span><strong>${formatCurrency(subtotal)}</strong></p><p><span>IVA (${iva}%)</span><strong>${formatCurrency(total - subtotal)}</strong></p><p class="invoice-total"><span>Total estimado</span><strong>${formatCurrency(total)}</strong></p>`;
}

async function openFacturaModal(factura = null) {
  await Promise.all([loadMotos(), loadOrdenes()]);
  const form = $('#factura-form');
  form.reset();
  $('#factura-id').value = factura?.id || '';
  fillFacturaMoto(factura?.moto?.id || '');
  fillFacturaOrden(factura?.orden_id || '');
  form.elements.fecha.value = factura?.fecha || new Date().toISOString().slice(0, 10);
  form.elements.estado.value = factura?.estado || 'pendiente';
  form.elements.descripcion.value = factura?.descripcion || '';
  form.elements.subtotal.value = factura?.subtotal || '';
  form.elements.iva.value = factura?.iva || '19';
  actualizarFacturaDesglose();
  $('#factura-modal .eyebrow').textContent = factura ? 'Editar factura' : 'Nueva factura';
  $('#factura-modal h2').textContent = factura ? 'Actualizar factura' : 'Crear factura';
  $('#save-factura').textContent = factura ? 'Guardar cambios' : 'Crear factura';
  $('#factura-modal').showModal();
}

$('#add-factura').addEventListener('click', () => openFacturaModal());
$$('.close-factura').forEach(button => button.addEventListener('click', () => $('#factura-modal').close()));
$('#factura-orden').addEventListener('change', event => {
  const orden = state.ordenes.find(item => String(item.id) === String(event.currentTarget.value));
  if (orden) $('#factura-form').elements.descripcion.value = orden.descripcion;
  actualizarFacturaDesglose();
});
$('#factura-form').elements.iva.addEventListener('input', actualizarFacturaDesglose);
$('#factura-form').elements.subtotal.addEventListener('input', actualizarFacturaDesglose);

$('#factura-form').addEventListener('submit', async event => {
  event.preventDefault();
  const id = $('#factura-id').value;
  const data = Object.fromEntries(new FormData(event.currentTarget));
  setFormPending(event.currentTarget, true, id ? 'Actualizando factura...' : 'Creando factura...');
  try {
    const response = await api(id ? `/facturas/${id}` : '/facturas', {
      method: id ? 'PUT' : 'POST', body: JSON.stringify(data)
    });
    $('#factura-modal').close();
    toast(response.mensaje || 'Factura guardada.', 'success');
    loadFacturas();
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#facturacion-body').addEventListener('click', async event => {
  const download = event.target.closest('[data-download-factura]');
  if (download) {
    descargarFactura(download.dataset.downloadFactura);
    return;
  }
  const edit = event.target.closest('[data-edit-factura]');
  if (edit) {
    const factura = state.facturas.find(item => String(item.id) === edit.dataset.editFactura);
    if (factura) openFacturaModal(factura);
    return;
  }
  const remove = event.target.closest('[data-delete-factura]');
  if (!remove || !confirm('¿Anular esta factura? El registro se conservará para auditoría.')) return;
  try {
    const response = await api(`/facturas/${remove.dataset.deleteFactura}`, { method: 'DELETE' });
    toast(response.mensaje || 'Factura anulada.', 'success');
    loadFacturas();
  } catch (error) { toast(error.message); }
});

$('#facturacion-body').addEventListener('change', async event => {
  const select = event.target.closest('[data-factura-estado]');
  if (!select) return;
  try {
    const response = await api(`/facturas/${select.dataset.facturaEstado}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado: select.value })
    });
    toast(response.mensaje || 'Estado de factura actualizado.', 'success');
    await loadFacturas();
  } catch (error) {
    toast(error.message);
    loadFacturas();
  }
});

async function descargarFactura(id) {
  try {
    const response = await fetch(`/facturas/${id}/pdf`, { credentials: 'same-origin' });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'No fue posible descargar la factura.');
    }
    const factura = state.facturas.find(item => String(item.id) === String(id));
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(await response.blob());
    enlace.download = `${factura?.numero || 'factura'}.pdf`;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  } catch (error) { toast(error.message); }
}

$('#facturas-cliente-body').addEventListener('click', event => {
  const download = event.target.closest('[data-download-factura]');
  if (download) descargarFactura(download.dataset.downloadFactura);
});

$('#revision-mecanica-form').addEventListener('submit', async event => {
  event.preventDefault();
  setFormPending(event.currentTarget, true, 'Guardando revisión...');
  try {
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const response = await api('/revisiones-mecanicas', { method: 'POST', body: JSON.stringify(data) });
    event.currentTarget.reset();
    fillRevisionMotoSelect();
    toast(response.mensaje || 'Revisión mecánica guardada.', 'success');
    await loadDiagnostics();
  } catch (error) { toast(error.message); }
  finally { setFormPending(event.currentTarget, false); }
});

$('#image').addEventListener('change', event => {
  const file = event.target.files[0];
  const preview = $('#image-preview');
  if (!file) {
    clearScannerImage();
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast('La imagen supera el limite de 10 MB.');
    clearScannerImage();
    return;
  }
  if (scanPreviewUrl) URL.revokeObjectURL(scanPreviewUrl);
  $('#file-name').textContent = file.name;
  scanPreviewUrl = URL.createObjectURL(file);
  preview.src = scanPreviewUrl;
  preview.classList.remove('hidden');
});
$('#scanner-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!$('#image').files[0]) { toast('Selecciona una imagen antes de procesar.'); return; }
  setFormPending(form, true, 'Enviando imagen...');
  try {
    const data = await api('/upload_scanner', { method: 'POST', body: new FormData(form) });
    let trabajo = data.trabajo;
    const maxEsperas = 120;
    for (let intento = 0; trabajo && ['pendiente', 'procesando'].includes(trabajo.estado) && intento < maxEsperas; intento += 1) {
      setFormPending(form, true, 'Procesando lectura...');
      await new Promise(resolve => setTimeout(resolve, 1500));
      trabajo = (await api(`/scanner/trabajos/${trabajo.id}`)).trabajo;
    }
    if (!trabajo || trabajo.estado !== 'completado') {
      throw new Error(trabajo?.error || 'El procesamiento tardó demasiado. Revisa la cola de OCR e inténtalo de nuevo.');
    }
    const resultado = trabajo.resultado || {};
    const detalles = Array.isArray(resultado.detalles) && resultado.detalles.length
      ? resultado.detalles
      : [{ codigo: resultado.codigo_error || 'SIN_CODIGO', descripcion: resultado.descripcion || 'Sin descripcion disponible.' }];
    $('#ocr-text').textContent = 'Codigos y descripciones detectados';
    $('#ocr-description').innerHTML = detalles.map(detalle => `<div class="ocr-detail"><strong>${escapeHtml(detalle.codigo)}</strong><span>${escapeHtml(detalle.descripcion)}</span></div>`).join('');
    $('#ocr-result').classList.remove('hidden');
    $('#ocr-result').classList.remove('result-reveal');
    requestAnimationFrame(() => $('#ocr-result').classList.add('result-reveal'));
    $('#view-scanner .scanner').classList.add('hidden');
    $('#scanner-complete').classList.remove('hidden');
    toast(resultado.mensaje || 'Diagnostico guardado.', 'success');
    resetScannerFlow();
    loadDiagnostics();
  } catch (error) { toast(error.message); }
  finally {
    setFormPending(form, false);
  }
});

$('#new-scan').addEventListener('click', () => {
  resetScannerFlow();
  $('#scanner-complete').classList.add('hidden');
  $('#view-scanner .scanner').classList.remove('hidden');
  $('#ocr-result').classList.add('hidden');
  fillSelect();
});

(async function restaurarSesion() {
  try {
    const data = await api('/sesion', { silent401: true });
    aplicarUsuario(data.usuario);
    await boot();
  } catch {
    clearSession();
  }
})();
