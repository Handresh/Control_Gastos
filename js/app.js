import {
  CURRENCY_PRESETS,
  COMMON_UNITS,
  generateId,
  getTodayISO,
  toFiniteNumber,
  roundNumber,
  parseLocalizedNumber,
  formatNumberEsCL,
  computeDocumentTotals,
  loadState,
  getActiveProject,
  getProjectSummary,
  formatMoney,
  setActiveProject,
  createProject,
  renameProject,
  deleteProject,
  upsertAbono,
  deleteAbono,
  upsertGasto,
  addMultipleGastos,
  deleteGasto,
  getMaterialSuggestions,
  updateSettings,
  exportProjectToCSV,
  exportBackupJSON,
  importBackupJSON
} from './storage.js';
import {
  compressImageToBase64,
  analyzeReceiptWithGemini,
  analyzeTransferReceiptWithGemini,
  testGeminiApiKey
} from './gemini.js';
import {
  saveReceiptImage,
  getReceiptImage,
  cleanupOrphanReceipts
} from './receiptStore.js';

let state = loadState();
let currentTab = 'resumen';
let scanDraftItems = [];
let currentScanPreviewUrl = '';
let currentAbonoPreviewUrl = '';
let toastTimer = null;

const ICONS = {
  calendar: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  store: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3"/><path d="M3 9h18l-1.5 4h-15z"/><path d="M5 13v7h14v-7"/></svg>',
  close: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  image: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5-6 6-2-2-5 5"/></svg>'
};

// --- DOM References ---
const el = {
  projectSelect: document.getElementById('projectSelect'),
  btnNewProjectTop: document.getElementById('btnNewProjectTop'),

  // Resumen
  summaryBalance: document.getElementById('summaryBalance'),
  summaryAbonos: document.getElementById('summaryAbonos'),
  summaryGastos: document.getElementById('summaryGastos'),
  summaryProgressFill: document.getElementById('summaryProgressFill'),
  summaryPercentText: document.getElementById('summaryPercentText'),
  summaryCountsText: document.getElementById('summaryCountsText'),
  recentMovementsList: document.getElementById('recentMovementsList'),
  quickAddAbono: document.getElementById('quickAddAbono'),
  quickAddGasto: document.getElementById('quickAddGasto'),
  quickScanBoleta: document.getElementById('quickScanBoleta'),

  // Gastos
  btnAddGastoTab: document.getElementById('btnAddGastoTab'),
  btnScanBoletaTab: document.getElementById('btnScanBoletaTab'),
  gastosSearchInput: document.getElementById('gastosSearchInput'),
  gastosMonthFilter: document.getElementById('gastosMonthFilter'),
  gastosSummaryPeriod: document.getElementById('gastosSummaryPeriod'),
  gastosSummaryTotal: document.getElementById('gastosSummaryTotal'),
  gastosSummaryMeta: document.getElementById('gastosSummaryMeta'),
  gastosFilterSummary: document.getElementById('gastosFilterSummary'),
  gastosList: document.getElementById('gastosList'),

  // Abonos
  btnAddAbonoTab: document.getElementById('btnAddAbonoTab'),
  abonosList: document.getElementById('abonosList'),

  // Ajustes
  apiKeyInput: document.getElementById('apiKeyInput'),
  btnToggleApiKey: document.getElementById('btnToggleApiKey'),
  btnSaveApiKey: document.getElementById('btnSaveApiKey'),
  btnTestApiKey: document.getElementById('btnTestApiKey'),
  apiKeyStatus: document.getElementById('apiKeyStatus'),
  currencySelect: document.getElementById('currencySelect'),
  decimalsSelect: document.getElementById('decimalsSelect'),
  btnCreateProjectSettings: document.getElementById('btnCreateProjectSettings'),
  projectsSettingsList: document.getElementById('projectsSettingsList'),
  btnExportCSV: document.getElementById('btnExportCSV'),
  btnExportJSON: document.getElementById('btnExportJSON'),
  btnImportJSON: document.getElementById('btnImportJSON'),
  importJsonFile: document.getElementById('importJsonFile'),

  // Modal Abono
  modalAbono: document.getElementById('modalAbono'),
  modalAbonoTitle: document.getElementById('modalAbonoTitle'),
  formAbono: document.getElementById('formAbono'),
  abonoId: document.getElementById('abonoId'),
  abonoMetodo: document.getElementById('abonoMetodo'),
  abonoComprobanteId: document.getElementById('abonoComprobanteId'),
  btnAbonoEfectivo: document.getElementById('btnAbonoEfectivo'),
  btnAbonoTransferencia: document.getElementById('btnAbonoTransferencia'),
  abonoTransferSection: document.getElementById('abonoTransferSection'),
  abonoNoKeyWarning: document.getElementById('abonoNoKeyWarning'),
  btnGoToSettingsFromAbono: document.getElementById('btnGoToSettingsFromAbono'),
  abonoCaptureBox: document.getElementById('abonoCaptureBox'),
  abonoCameraInput: document.getElementById('abonoCameraInput'),
  abonoGalleryInput: document.getElementById('abonoGalleryInput'),
  abonoScanLoading: document.getElementById('abonoScanLoading'),
  abonoScanError: document.getElementById('abonoScanError'),
  abonoTransferPreview: document.getElementById('abonoTransferPreview'),
  abonoPreviewImg: document.getElementById('abonoPreviewImg'),
  abonoDetectedInfo: document.getElementById('abonoDetectedInfo'),
  btnAbonoChangeImg: document.getElementById('btnAbonoChangeImg'),
  abonoMonto: document.getElementById('abonoMonto'),
  abonoFecha: document.getElementById('abonoFecha'),
  abonoDescripcion: document.getElementById('abonoDescripcion'),

  // Modal Gasto
  modalGasto: document.getElementById('modalGasto'),
  modalGastoTitle: document.getElementById('modalGastoTitle'),
  formGasto: document.getElementById('formGasto'),
  gastoId: document.getElementById('gastoId'),
  gastoBoletaId: document.getElementById('gastoBoletaId'),
  gastoTipoDocumento: document.getElementById('gastoTipoDocumento'),
  btnGastoBoleta: document.getElementById('btnGastoBoleta'),
  btnGastoFactura: document.getElementById('btnGastoFactura'),
  gastoCategoria: document.getElementById('gastoCategoria'),
  gastoCamposMaterial: document.getElementById('gastoCamposMaterial'),
  gastoCamposCombustible: document.getElementById('gastoCamposCombustible'),
  gastoNombreLabel: document.getElementById('gastoNombreLabel'),
  gastoKilometros: document.getElementById('gastoKilometros'),
  gastoValorKilometro: document.getElementById('gastoValorKilometro'),
  gastoTotalCombustible: document.getElementById('gastoTotalCombustible'),
  gastoComercioWrap: document.getElementById('gastoComercioWrap'),
  gastoNombre: document.getElementById('gastoNombre'),
  materialSuggestions: document.getElementById('materialSuggestions'),
  gastoCantidad: document.getElementById('gastoCantidad'),
  gastoUnidad: document.getElementById('gastoUnidad'),
  gastoCustomUnitWrap: document.getElementById('gastoCustomUnitWrap'),
  gastoCustomUnit: document.getElementById('gastoCustomUnit'),
  gastoUnitarioLabel: document.getElementById('gastoUnitarioLabel'),
  gastoUnitario: document.getElementById('gastoUnitario'),
  gastoDescuento: document.getElementById('gastoDescuento'),
  gastoTotalLabel: document.getElementById('gastoTotalLabel'),
  gastoTotal: document.getElementById('gastoTotal'),
  gastoFacturaBreakdown: document.getElementById('gastoFacturaBreakdown'),
  gastoFacturaNeto: document.getElementById('gastoFacturaNeto'),
  gastoFacturaIva: document.getElementById('gastoFacturaIva'),
  gastoFacturaTotal: document.getElementById('gastoFacturaTotal'),
  gastoFecha: document.getElementById('gastoFecha'),
  gastoComercio: document.getElementById('gastoComercio'),

  // Modal Scan
  modalScan: document.getElementById('modalScan'),
  scanNoKeyWarning: document.getElementById('scanNoKeyWarning'),
  btnGoToSettingsFromScan: document.getElementById('btnGoToSettingsFromScan'),
  scanCaptureStep: document.getElementById('scanCaptureStep'),
  scanCameraInput: document.getElementById('scanCameraInput'),
  scanGalleryInput: document.getElementById('scanGalleryInput'),
  scanLoadingStep: document.getElementById('scanLoadingStep'),
  scanErrorAlert: document.getElementById('scanErrorAlert'),
  scanReviewStep: document.getElementById('scanReviewStep'),
  scanPreviewImg: document.getElementById('scanPreviewImg'),
  scanDetectedInfo: document.getElementById('scanDetectedInfo'),
  btnScanAnother: document.getElementById('btnScanAnother'),
  scanTipoDocumento: document.getElementById('scanTipoDocumento'),
  btnScanBoleta: document.getElementById('btnScanBoleta'),
  btnScanFactura: document.getElementById('btnScanFactura'),
  scanDocHint: document.getElementById('scanDocHint'),
  scanFecha: document.getElementById('scanFecha'),
  scanComercio: document.getElementById('scanComercio'),
  scanDescuentoGlobal: document.getElementById('scanDescuentoGlobal'),
  btnScanAddItem: document.getElementById('btnScanAddItem'),
  scanItemsContainer: document.getElementById('scanItemsContainer'),
  scanRowSubtotal: document.getElementById('scanRowSubtotal'),
  scanSubtotalVal: document.getElementById('scanSubtotalVal'),
  scanRowDescuento: document.getElementById('scanRowDescuento'),
  scanDescuentoLabel: document.getElementById('scanDescuentoLabel'),
  scanDescuentoVal: document.getElementById('scanDescuentoVal'),
  scanRowNeto: document.getElementById('scanRowNeto'),
  scanNetoVal: document.getElementById('scanNetoVal'),
  scanRowIva: document.getElementById('scanRowIva'),
  scanIvaVal: document.getElementById('scanIvaVal'),
  scanGrandTotalLabel: document.getElementById('scanGrandTotalLabel'),
  scanGrandTotal: document.getElementById('scanGrandTotal'),
  btnScanSaveAll: document.getElementById('btnScanSaveAll'),

  // Modal Visor Boleta
  modalReceiptViewer: document.getElementById('modalReceiptViewer'),
  receiptViewerTitle: document.getElementById('receiptViewerTitle'),
  receiptViewerSubtitle: document.getElementById('receiptViewerSubtitle'),
  receiptViewerImgWrap: document.getElementById('receiptViewerImgWrap'),
  receiptViewerImg: document.getElementById('receiptViewerImg'),
  receiptViewerEmpty: document.getElementById('receiptViewerEmpty'),
  btnReceiptZoom: document.getElementById('btnReceiptZoom'),
  btnReceiptDownload: document.getElementById('btnReceiptDownload'),

  toast: document.getElementById('toast')
};

// --- Helpers ---
function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.remove('show');
  }, 2800);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateDisplay(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function openModal(modalEl) {
  modalEl.classList.add('open');
}

function closeModal(modalEl) {
  modalEl.classList.remove('open');
}

function switchTab(tabName) {
  currentTab = tabName;
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// --- Renderers ---
function renderAll() {
  renderProjectSelector();
  renderResumen();
  renderGastos();
  renderAbonos();
  renderSettings();
}

function renderProjectSelector() {
  el.projectSelect.innerHTML = '';
  for (const proj of state.projects) {
    const opt = document.createElement('option');
    opt.value = proj.id;
    opt.textContent = proj.name;
    if (proj.id === state.activeProjectId) opt.selected = true;
    el.projectSelect.appendChild(opt);
  }
}

function renderResumen() {
  const project = getActiveProject(state);
  const summary = getProjectSummary(project);
  const s = state.settings;

  el.summaryBalance.textContent = formatMoney(summary.balance, s);
  el.summaryBalance.classList.toggle('negative', summary.balance < 0);
  el.summaryAbonos.textContent = formatMoney(summary.totalAbonos, s);
  el.summaryGastos.textContent = formatMoney(summary.totalGastos, s);

  const clampedPct = Math.min(100, Math.max(0, summary.porcentajeUsado));
  el.summaryProgressFill.style.width = `${clampedPct.toFixed(1)}%`;
  el.summaryProgressFill.classList.toggle('over', summary.balance < 0 || summary.porcentajeUsado > 100);

  el.summaryPercentText.textContent = `${Math.round(summary.porcentajeUsado)}% de pagos gastados`;
  el.summaryCountsText.textContent = `${project.abonos.length} pagos · ${project.gastos.length} gastos`;

  const movements = [
    ...project.abonos.map((a) => ({ kind: 'abono', date: a.fecha, createdAt: a.createdAt, data: a })),
    ...project.gastos.map((g) => ({ kind: 'gasto', date: g.fecha, createdAt: g.createdAt, data: g }))
  ].sort((x, y) => {
    const d = y.date.localeCompare(x.date);
    return d !== 0 ? d : String(y.createdAt).localeCompare(String(x.createdAt));
  });

  if (movements.length === 0) {
    el.recentMovementsList.innerHTML = `
      <div class="empty-state">
        Aún no hay movimientos en <strong>${escapeHtml(project.name)}</strong>.<br>
        Registra tu primer pago o escanea una boleta de materiales.
      </div>
    `;
    return;
  }

  const recent = movements.slice(0, 12);
  el.recentMovementsList.innerHTML = recent.map((m) => {
    if (m.kind === 'abono') {
      const a = m.data;
      const isTransfer = a.metodo === 'transferencia';
      const hasComprobante = Boolean(a.comprobanteId);
      const badgeLabel = isTransfer
        ? (hasComprobante ? `${ICONS.image} Transferencia` : 'Transferencia')
        : 'Efectivo';
      return `
        <article class="item-card ${hasComprobante ? 'has-receipt' : ''}" ${hasComprobante ? `data-view-receipt="${escapeHtml(a.comprobanteId)}" data-abono-id="${escapeHtml(a.id)}" title="Toca para ver el comprobante"` : ''}>
          <div class="item-top">
            <div class="item-title">${escapeHtml(a.descripcion || 'Pago')}</div>
            <div class="item-amount abono">+${formatMoney(a.monto, s)}</div>
          </div>
          <div class="item-meta">
            <span class="badge ${hasComprobante ? 'badge-ai' : 'badge-abono'}">${badgeLabel}</span>
            <span class="meta-inline">${ICONS.calendar} ${formatDateDisplay(a.fecha)}</span>
          </div>
        </article>
      `;
    }
    const g = m.data;
    const isFuel = g.categoria === 'combustible';
    const hasReceipt = Boolean(g.boletaId);
    const isFactura = g.tipoDocumento === 'factura';
    const docBadgeClass = isFactura ? 'badge-factura' : (hasReceipt ? 'badge-ai' : 'badge-manual');
    const docLabel = isFactura
      ? (hasReceipt ? `${ICONS.image} Factura` : 'Factura')
      : (hasReceipt ? `${ICONS.image} Boleta` : 'Manual');
    return `
      <article class="item-card ${hasReceipt ? 'has-receipt' : ''}" ${hasReceipt ? `data-view-receipt="${escapeHtml(g.boletaId)}" data-gasto-id="${escapeHtml(g.id)}" title="Toca para ver la foto del documento"` : ''}>
        <div class="item-top">
          <div class="item-title">${escapeHtml(g.nombre)}</div>
          <div class="item-amount gasto">-${formatMoney(g.total, s)}</div>
        </div>
        <div class="item-meta">
          <span class="badge ${docBadgeClass}">${isFuel ? 'Combustible' : docLabel}</span>
          <span>${formatNumberEsCL(g.cantidad, 3)} ${escapeHtml(g.unidad)} × ${isFuel ? `${formatNumberEsCL(g.valorUnitario, 3)} ${s.currency}/km` : formatMoney(g.valorUnitario, s)}${isFactura ? ' (Neto)' : ''}</span>
          ${g.descuento > 0 ? `<span>· Desc: ${formatNumberEsCL(g.descuento, 2)}%</span>` : ''}
          <span class="meta-inline">${ICONS.calendar} ${formatDateDisplay(g.fecha)}</span>
          ${g.comercio ? `<span class="meta-inline">${ICONS.store} ${escapeHtml(g.comercio)}</span>` : ''}
        </div>
        ${isFactura ? `<div class="item-tax-line">Neto: ${formatMoney(g.neto, s)} · IVA (19%): ${formatMoney(g.iva, s)} · Total: ${formatMoney(g.total, s)}</div>` : ''}
      </article>
    `;
  }).join('');
}

function formatMonthLabel(ym) {
  if (!ym || ym === 'all') return 'Todos los meses';
  const [year, month] = ym.split('-');
  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const monthIndex = Number(month) - 1;
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11 || !year) {
    return ym;
  }
  return `${monthNames[monthIndex]} ${year}`;
}

function populateMonthFilter(gastos) {
  const previous = el.gastosMonthFilter.value || 'all';
  const months = Array.from(new Set(gastos.map((g) => (g.fecha || '').slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m))))
    .sort((a, b) => b.localeCompare(a));

  el.gastosMonthFilter.innerHTML = '<option value="all">Todos los meses</option>';
  for (const ym of months) {
    const [y, m] = ym.split('-');
    const opt = document.createElement('option');
    opt.value = ym;
    opt.textContent = `${m}/${y}`;
    if (ym === previous) opt.selected = true;
    el.gastosMonthFilter.appendChild(opt);
  }
}

function renderGastos() {
  const project = getActiveProject(state);
  const s = state.settings;
  populateMonthFilter(project.gastos);

  const query = (el.gastosSearchInput.value || '').trim().toLowerCase();
  const monthFilter = el.gastosMonthFilter.value || 'all';

  const monthGastos = project.gastos.filter((g) => (
    monthFilter === 'all' || (g.fecha || '').startsWith(monthFilter)
  ));
  const monthSum = monthGastos.reduce((acc, g) => acc + toFiniteNumber(g.total, 0), 0);

  el.gastosSummaryPeriod.textContent = formatMonthLabel(monthFilter);
  el.gastosSummaryTotal.textContent = formatMoney(monthSum, s);
  el.gastosSummaryMeta.textContent = monthGastos.length === 1
    ? '1 gasto registrado'
    : `${monthGastos.length} gastos registrados`;

  const filtered = [...monthGastos]
    .filter((g) => {
      if (query) {
        const category = g.categoria === 'combustible' ? 'combustible' : 'materiales';
        const text = `${g.nombre} ${g.comercio || ''} ${g.unidad} ${category}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const d = b.fecha.localeCompare(a.fecha);
      return d !== 0 ? d : String(b.createdAt).localeCompare(String(a.createdAt));
    });

  const filteredSum = filtered.reduce((acc, g) => acc + toFiniteNumber(g.total, 0), 0);
  if (query) {
    el.gastosFilterSummary.classList.remove('hidden');
    el.gastosFilterSummary.textContent = `Coincidencias de búsqueda: ${filtered.length} de ${monthGastos.length} gasto(s) · ${formatMoney(filteredSum, s)}`;
  } else {
    el.gastosFilterSummary.classList.add('hidden');
    el.gastosFilterSummary.textContent = '';
  }

  if (filtered.length === 0) {
    el.gastosList.innerHTML = `
      <div class="empty-state">
        No hay gastos registrados${query || monthFilter !== 'all' ? ' con ese filtro' : ''}.<br>
        Usa <strong>Manual</strong> para agregar materiales o combustible, o <strong>Boleta</strong> para escanear.
      </div>
    `;
    return;
  }

  el.gastosList.innerHTML = filtered.map((g) => {
    const isFuel = g.categoria === 'combustible';
    const hasReceipt = Boolean(g.boletaId);
    const isFactura = g.tipoDocumento === 'factura';
    const docBadgeClass = isFactura ? 'badge-factura' : (hasReceipt ? 'badge-ai' : 'badge-manual');
    const docLabel = isFactura
      ? (hasReceipt ? `${ICONS.image} Ver factura` : 'Factura')
      : (hasReceipt ? `${ICONS.image} Ver boleta` : 'Manual');
    return `
    <article class="item-card ${hasReceipt ? 'has-receipt' : ''}" ${hasReceipt ? `data-view-receipt="${escapeHtml(g.boletaId)}" data-gasto-id="${escapeHtml(g.id)}" title="Toca para ver la foto del documento"` : ''}>
      <div class="item-top">
        <div class="item-title">${escapeHtml(g.nombre)}</div>
        <div class="item-amount gasto">${formatMoney(g.total, s)}</div>
      </div>
      <div class="item-meta">
        <span><strong>${formatNumberEsCL(g.cantidad, 3)}</strong> ${escapeHtml(g.unidad)}</span>
        <span>· ${isFuel ? `Valor por km: ${formatNumberEsCL(g.valorUnitario, 3)} ${s.currency}` : `P. Unit${isFactura ? ' Neto' : ''}: ${formatMoney(g.valorUnitario, s)}`}</span>
        ${g.descuento > 0 ? `<span>· Desc: ${formatNumberEsCL(g.descuento, 2)}%</span>` : ''}
        <span class="meta-inline">· ${ICONS.calendar} ${formatDateDisplay(g.fecha)}</span>
      </div>
      ${isFactura ? `<div class="item-tax-line">Neto: ${formatMoney(g.neto, s)} · IVA (19%): ${formatMoney(g.iva, s)} · Total: ${formatMoney(g.total, s)}</div>` : ''}
      <div class="item-meta">
        <span class="badge ${docBadgeClass}">${isFuel ? 'Combustible' : docLabel}</span>
        ${g.comercio ? `<span class="meta-inline">${ICONS.store} ${escapeHtml(g.comercio)}</span>` : ''}
      </div>
      <div class="item-actions">
        <button class="btn btn-secondary btn-sm" data-edit-gasto="${escapeHtml(g.id)}" type="button">Editar</button>
        <button class="btn btn-danger btn-sm" data-delete-gasto="${escapeHtml(g.id)}" type="button">Eliminar</button>
      </div>
    </article>
  `;
  }).join('');
}

function renderAbonos() {
  const project = getActiveProject(state);
  const s = state.settings;
  const sorted = [...project.abonos].sort((a, b) => {
    const d = b.fecha.localeCompare(a.fecha);
    return d !== 0 ? d : String(b.createdAt).localeCompare(String(a.createdAt));
  });

  if (sorted.length === 0) {
    el.abonosList.innerHTML = `
      <div class="empty-state">
        Aún no has registrado abonos en este proyecto.<br>
        Presiona <strong>+ Nuevo pago</strong> para ingresar dinero disponible.
      </div>
    `;
    return;
  }

  el.abonosList.innerHTML = sorted.map((a) => {
    const isTransfer = a.metodo === 'transferencia';
    const hasComprobante = Boolean(a.comprobanteId);
    const badgeLabel = isTransfer
      ? (hasComprobante ? `${ICONS.image} Ver comprobante` : 'Transferencia')
      : 'Efectivo';
    return `
    <article class="item-card ${hasComprobante ? 'has-receipt' : ''}" ${hasComprobante ? `data-view-receipt="${escapeHtml(a.comprobanteId)}" data-abono-id="${escapeHtml(a.id)}" title="Toca para ver el comprobante"` : ''}>
      <div class="item-top">
        <div class="item-title">${escapeHtml(a.descripcion || 'Pago')}</div>
        <div class="item-amount abono">+${formatMoney(a.monto, s)}</div>
      </div>
      <div class="item-meta">
        <span class="badge ${hasComprobante ? 'badge-ai' : 'badge-abono'}">${badgeLabel}</span>
        <span class="meta-inline">${ICONS.calendar} ${formatDateDisplay(a.fecha)}</span>
      </div>
      <div class="item-actions">
        <button class="btn btn-secondary btn-sm" data-edit-abono="${escapeHtml(a.id)}" type="button">Editar</button>
        <button class="btn btn-danger btn-sm" data-delete-abono="${escapeHtml(a.id)}" type="button">Eliminar</button>
      </div>
    </article>
  `;
  }).join('');
}

function renderSettings() {
  el.apiKeyInput.value = state.settings.geminiApiKey || '';

  el.currencySelect.innerHTML = '';
  for (const preset of Object.values(CURRENCY_PRESETS)) {
    const opt = document.createElement('option');
    opt.value = preset.code;
    opt.textContent = preset.label;
    if (preset.code === state.settings.currency) opt.selected = true;
    el.currencySelect.appendChild(opt);
  }
  el.decimalsSelect.value = String(state.settings.decimals ?? 0);

  el.projectsSettingsList.innerHTML = state.projects.map((p) => {
    const isActive = p.id === state.activeProjectId;
    const summary = getProjectSummary(p);
    return `
      <div class="project-row ${isActive ? 'active-proj' : ''}">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700;">${escapeHtml(p.name)} ${isActive ? '<span class="badge badge-ai">Activo</span>' : ''}</div>
          <div class="field-hint">Balance: ${formatMoney(summary.balance, state.settings)} · ${p.gastos.length} gastos</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-secondary btn-sm" data-rename-project="${escapeHtml(p.id)}" type="button">Renombrar</button>
          ${state.projects.length > 1 ? `<button class="btn btn-danger btn-sm" data-delete-project="${escapeHtml(p.id)}" type="button">Borrar</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

// --- Modal Abono ---
function resetAbonoTransferUI() {
  el.abonoCaptureBox.classList.remove('hidden');
  el.abonoScanLoading.classList.add('hidden');
  el.abonoScanError.classList.add('hidden');
  el.abonoScanError.textContent = '';
  el.abonoTransferPreview.classList.add('hidden');
  el.abonoCameraInput.value = '';
  el.abonoGalleryInput.value = '';
  currentAbonoPreviewUrl = '';
}

function setAbonoMethod(method) {
  const isTransfer = method === 'transferencia';
  el.abonoMetodo.value = isTransfer ? 'transferencia' : 'efectivo';
  el.btnAbonoEfectivo.classList.toggle('active', !isTransfer);
  el.btnAbonoTransferencia.classList.toggle('active', isTransfer);
  el.abonoTransferSection.classList.toggle('hidden', !isTransfer);
  const hasKey = Boolean((state.settings.geminiApiKey || '').trim());
  el.abonoNoKeyWarning.classList.toggle('hidden', !isTransfer || hasKey);
}

async function handleTransferFileSelected(file) {
  if (!file) return;
  const apiKey = (state.settings.geminiApiKey || '').trim();
  if (!apiKey) {
    el.abonoNoKeyWarning.classList.remove('hidden');
    el.abonoScanError.textContent = 'Configura tu API Key de Gemini en Ajustes para leer el comprobante automáticamente.';
    el.abonoScanError.classList.remove('hidden');
    return;
  }

  el.abonoCaptureBox.classList.add('hidden');
  el.abonoTransferPreview.classList.add('hidden');
  el.abonoScanError.classList.add('hidden');
  el.abonoScanLoading.classList.remove('hidden');

  try {
    const { base64Data, mimeType, previewUrl } = await compressImageToBase64(file);
    currentAbonoPreviewUrl = previewUrl;
    const result = await analyzeTransferReceiptWithGemini(apiKey, base64Data, mimeType);

    const dec = state.settings.decimals ?? 0;
    el.abonoMonto.value = formatNumberEsCL(result.monto, dec, dec);
    if (result.fecha) {
      el.abonoFecha.value = result.fecha;
    }

    const descParts = [
      result.banco ? `Transferencia ${result.banco}` : 'Transferencia',
      result.remitente || '',
      result.numeroOperacion ? `#${result.numeroOperacion}` : ''
    ].filter(Boolean);
    if (!el.abonoDescripcion.value.trim() || el.abonoDescripcion.value.trim().startsWith('Transferencia')) {
      el.abonoDescripcion.value = descParts.join(' · ');
    }

    el.abonoPreviewImg.src = previewUrl;
    el.abonoDetectedInfo.textContent = `Monto detectado: ${formatMoney(result.monto, state.settings)}`;
    el.abonoScanLoading.classList.add('hidden');
    el.abonoTransferPreview.classList.remove('hidden');
    showToast('Comprobante leído correctamente');
  } catch (err) {
    el.abonoScanLoading.classList.add('hidden');
    el.abonoCaptureBox.classList.remove('hidden');
    el.abonoScanError.textContent = err.message || 'No se pudo leer el comprobante.';
    el.abonoScanError.classList.remove('hidden');
  }
}

async function openAbonoModal(abono = null) {
  const dec = state.settings.decimals ?? 0;
  resetAbonoTransferUI();
  el.modalAbonoTitle.textContent = abono ? 'Editar pago' : 'Nuevo pago';
  el.abonoId.value = abono ? abono.id : '';
  el.abonoComprobanteId.value = abono ? (abono.comprobanteId || '') : '';
  el.abonoMonto.value = abono ? formatNumberEsCL(abono.monto, dec, dec) : '';
  el.abonoFecha.value = abono ? abono.fecha : getTodayISO();
  el.abonoDescripcion.value = abono ? abono.descripcion : '';

  const metodo = abono?.metodo === 'transferencia' ? 'transferencia' : 'efectivo';
  setAbonoMethod(metodo);
  openModal(el.modalAbono);

  if (metodo === 'transferencia' && abono?.comprobanteId) {
    try {
      const record = await getReceiptImage(abono.comprobanteId);
      if (record?.dataUrl) {
        currentAbonoPreviewUrl = record.dataUrl;
        el.abonoPreviewImg.src = record.dataUrl;
        el.abonoDetectedInfo.textContent = 'Comprobante guardado';
        el.abonoCaptureBox.classList.add('hidden');
        el.abonoTransferPreview.classList.remove('hidden');
      }
    } catch (err) {
      console.warn('No se pudo cargar vista previa del comprobante:', err);
    }
  }

  if (metodo === 'efectivo') {
    setTimeout(() => el.abonoMonto.focus(), 80);
  }
}

// --- Modal Gasto Manual ---
function populateUnitSelect(selectEl, selectedUnit = 'un') {
  selectEl.innerHTML = '';
  const allUnits = [...COMMON_UNITS];
  let isCustom = false;
  if (selectedUnit && !allUnits.includes(selectedUnit)) {
    isCustom = true;
  }
  for (const u of allUnits) {
    const opt = document.createElement('option');
    opt.value = u;
    opt.textContent = u;
    if (!isCustom && u === selectedUnit) opt.selected = true;
    selectEl.appendChild(opt);
  }
  const otherOpt = document.createElement('option');
  otherOpt.value = '__otra__';
  otherOpt.textContent = 'Otra unidad...';
  if (isCustom) otherOpt.selected = true;
  selectEl.appendChild(otherOpt);
  return isCustom;
}

function toggleCustomUnitVisibility() {
  const isCustom = el.gastoUnidad.value === '__otra__';
  el.gastoCustomUnitWrap.classList.toggle('hidden', !isCustom);
  el.gastoCustomUnit.required = isCustom;
}

function setGastoDocType(docType) {
  const isFactura = docType === 'factura';
  el.gastoTipoDocumento.value = isFactura ? 'factura' : 'boleta';
  el.btnGastoBoleta.classList.toggle('active', !isFactura);
  el.btnGastoFactura.classList.toggle('active', isFactura);
  el.gastoUnitarioLabel.textContent = isFactura ? 'Valor unit. (Neto) *' : 'Valor unitario *';
  el.gastoTotalLabel.textContent = isFactura ? 'Subtotal Neto *' : 'Total *';
  el.gastoFacturaBreakdown.classList.toggle('hidden', !isFactura);
  updateGastoFacturaBreakdown();
}

function updateGastoFacturaBreakdown() {
  if (el.gastoTipoDocumento.value !== 'factura') return;
  const dec = state.settings.decimals ?? 0;
  const s = state.settings;
  const parsedSubtotal = parseLocalizedNumber(el.gastoTotal.value, { isMoney: true });
  const neto = Number.isFinite(parsedSubtotal) && parsedSubtotal >= 0 ? roundNumber(parsedSubtotal, dec) : 0;
  const iva = roundNumber(neto * 0.19, dec);
  const total = roundNumber(neto + iva, dec);
  el.gastoFacturaNeto.textContent = formatMoney(neto, s);
  el.gastoFacturaIva.textContent = formatMoney(iva, s);
  el.gastoFacturaTotal.textContent = formatMoney(total, s);
}

function setGastoCategoria() {
  const isFuel = el.gastoCategoria.value === 'combustible';
  el.gastoCamposMaterial.disabled = isFuel;
  el.gastoCamposMaterial.classList.toggle('hidden', isFuel);
  el.gastoCamposCombustible.disabled = !isFuel;
  el.gastoCamposCombustible.classList.toggle('hidden', !isFuel);
  el.gastoComercioWrap.classList.toggle('hidden', isFuel);
  el.gastoComercio.disabled = isFuel;
  el.gastoNombreLabel.textContent = isFuel ? 'Nombre *' : 'Nombre del material *';
  el.gastoNombre.placeholder = isFuel ? 'Ej: Visita a obra' : 'Ej: Cemento Portland 25 kg';
  if (isFuel) {
    el.gastoNombre.removeAttribute('list');
    updateCombustibleTotal();
  } else {
    el.gastoNombre.setAttribute('list', 'materialSuggestions');
  }
}

function readCombustible() {
  const cantidad = parseLocalizedNumber(el.gastoKilometros.value);
  const valorUnitario = parseLocalizedNumber(el.gastoValorKilometro.value);
  const total = roundNumber(cantidad * valorUnitario, state.settings.decimals ?? 0);
  if (cantidad <= 0 || valorUnitario <= 0 || !Number.isFinite(total)) return null;
  return { cantidad, valorUnitario, total };
}

function updateCombustibleTotal() {
  const combustible = readCombustible();
  el.gastoTotalCombustible.textContent = combustible ? formatMoney(combustible.total, state.settings) : '—';
}

function openGastoModal(gasto = null) {
  const project = getActiveProject(state);
  const suggestions = getMaterialSuggestions(project);
  const dec = state.settings.decimals ?? 0;
  const isFactura = gasto?.tipoDocumento === 'factura';
  el.materialSuggestions.innerHTML = suggestions.map((name) => `<option value="${escapeHtml(name)}">`).join('');

  const isFuel = gasto?.categoria === 'combustible';
  el.modalGastoTitle.textContent = gasto ? 'Editar gasto' : 'Nuevo gasto';
  el.gastoId.value = gasto ? gasto.id : '';
  el.gastoBoletaId.value = gasto ? (gasto.boletaId || '') : '';
  el.gastoNombre.value = gasto ? gasto.nombre : '';
  el.gastoCategoria.value = isFuel ? 'combustible' : 'material';
  el.gastoCategoria.disabled = Boolean(gasto);
  el.gastoKilometros.value = isFuel ? formatNumberEsCL(gasto.cantidad, 20) : '';
  el.gastoValorKilometro.value = isFuel ? formatNumberEsCL(gasto.valorUnitario, 20) : '';
  el.gastoCantidad.value = gasto ? formatNumberEsCL(gasto.cantidad, 3) : '1';

  const isCustom = populateUnitSelect(el.gastoUnidad, gasto ? gasto.unidad : 'un');
  el.gastoCustomUnit.value = isCustom && gasto ? gasto.unidad : '';
  toggleCustomUnitVisibility();

  el.gastoUnitario.value = gasto ? formatNumberEsCL(gasto.valorUnitario, 2, dec) : '';
  el.gastoDescuento.value = gasto ? formatNumberEsCL(gasto.descuento || 0, 2) : '0';

  const editableSubtotal = gasto
    ? (isFactura ? (gasto.neto > 0 ? gasto.neto : roundNumber(gasto.total / 1.19, dec)) : gasto.total)
    : '';
  el.gastoTotal.value = gasto ? formatNumberEsCL(editableSubtotal, dec, dec) : '';
  el.gastoFecha.value = gasto ? gasto.fecha : getTodayISO();
  el.gastoComercio.value = gasto ? (gasto.comercio || '') : '';

  setGastoDocType(isFactura ? 'factura' : 'boleta');
  setGastoCategoria();
  openModal(el.modalGasto);
  setTimeout(() => (gasto ? el.gastoNombre : el.gastoCategoria).focus(), 80);
}

function syncGastoTotalFromUnit() {
  const qty = parseLocalizedNumber(el.gastoCantidad.value, { isMoney: false });
  const unit = parseLocalizedNumber(el.gastoUnitario.value, { isMoney: true });
  const parsedDesc = parseLocalizedNumber(el.gastoDescuento.value, { isMoney: false });
  const descPct = Number.isFinite(parsedDesc) && parsedDesc > 0 ? Math.min(100, parsedDesc) : 0;
  const dec = state.settings.decimals ?? 0;
  if (Number.isFinite(unit) && Number.isFinite(qty) && qty > 0) {
    const lineSubtotal = Math.max(0, roundNumber(qty * unit * (1 - descPct / 100), dec));
    el.gastoTotal.value = formatNumberEsCL(lineSubtotal, dec, dec);
  }
  updateGastoFacturaBreakdown();
}

function syncGastoUnitFromTotal() {
  const qty = parseLocalizedNumber(el.gastoCantidad.value, { isMoney: false });
  const total = parseLocalizedNumber(el.gastoTotal.value, { isMoney: true });
  const parsedDesc = parseLocalizedNumber(el.gastoDescuento.value, { isMoney: false });
  const descPct = Number.isFinite(parsedDesc) && parsedDesc > 0 ? Math.min(100, parsedDesc) : 0;
  const dec = state.settings.decimals ?? 0;
  if (Number.isFinite(total) && Number.isFinite(qty) && qty > 0 && descPct < 100) {
    el.gastoUnitario.value = formatNumberEsCL(roundNumber(total / (qty * (1 - descPct / 100)), 2), 2, dec);
  }
  updateGastoFacturaBreakdown();
}

// --- Modal Escanear Boleta ---
function setScanDocType(docType) {
  const isFactura = docType === 'factura';
  el.scanTipoDocumento.value = isFactura ? 'factura' : 'boleta';
  el.btnScanBoleta.classList.toggle('active', !isFactura);
  el.btnScanFactura.classList.toggle('active', isFactura);
  el.scanDocHint.classList.toggle('hidden', !isFactura);
  if (scanDraftItems.length > 0) {
    renderScanDraftItems();
  } else {
    updateScanTotals();
  }
}

function resetScanModal() {
  const hasKey = Boolean((state.settings.geminiApiKey || '').trim());
  el.scanNoKeyWarning.classList.toggle('hidden', hasKey);
  el.scanCaptureStep.classList.remove('hidden');
  el.scanLoadingStep.classList.add('hidden');
  el.scanErrorAlert.classList.add('hidden');
  el.scanErrorAlert.textContent = '';
  el.scanReviewStep.classList.add('hidden');
  el.scanCameraInput.value = '';
  el.scanGalleryInput.value = '';
  el.scanDescuentoGlobal.value = '0';
  scanDraftItems = [];
  currentScanPreviewUrl = '';
  setScanDocType('boleta');
}

function openScanModal() {
  resetScanModal();
  openModal(el.modalScan);
}

function setReceiptZoom(zoomed) {
  el.receiptViewerImg.classList.toggle('zoomed', zoomed);
  el.btnReceiptZoom.innerHTML = zoomed
    ? `<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg> Ajustar`
    : `<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/></svg> Ampliar`;
}

async function openReceiptViewer(mediaId, recordData = null, directDataUrl = null) {
  const isAbono = Boolean(recordData && !recordData.nombre);
  const isFactura = !isAbono && recordData?.tipoDocumento === 'factura';
  el.receiptViewerTitle.textContent = recordData?.nombre
    ? recordData.nombre
    : (recordData?.descripcion || (isAbono ? 'Comprobante de transferencia' : (isFactura ? 'Factura del material' : 'Boleta del material')));
  const metaParts = [];
  if (recordData?.comercio) metaParts.push(recordData.comercio);
  if (isFactura) metaParts.push('Factura');
  if (isAbono && recordData?.metodo === 'transferencia') metaParts.push('Transferencia');
  if (recordData?.fecha) metaParts.push(formatDateDisplay(recordData.fecha));
  el.receiptViewerSubtitle.textContent = metaParts.join(' · ') || 'Comprobante guardado';

  setReceiptZoom(false);
  el.receiptViewerImgWrap.classList.add('hidden');
  el.receiptViewerEmpty.classList.add('hidden');
  el.btnReceiptZoom.classList.add('hidden');
  el.btnReceiptDownload.classList.add('hidden');

  openModal(el.modalReceiptViewer);

  let dataUrl = directDataUrl;
  let recordMeta = null;
  if (!dataUrl && mediaId) {
    try {
      const record = await getReceiptImage(mediaId);
      dataUrl = record?.dataUrl || null;
      recordMeta = record;
    } catch (err) {
      console.warn('No se pudo cargar la foto del comprobante:', err);
    }
  }

  if (!dataUrl) {
    el.receiptViewerEmpty.classList.remove('hidden');
    return;
  }

  if (!el.receiptViewerSubtitle.textContent || el.receiptViewerSubtitle.textContent === 'Comprobante guardado') {
    const fallbackParts = [];
    if (recordMeta?.comercio) fallbackParts.push(recordMeta.comercio);
    if (recordMeta?.fecha) fallbackParts.push(formatDateDisplay(recordMeta.fecha));
    if (fallbackParts.length > 0) el.receiptViewerSubtitle.textContent = fallbackParts.join(' · ');
  }

  el.receiptViewerImg.src = dataUrl;
  el.btnReceiptDownload.href = dataUrl;
  const safeDate = recordData?.fecha || recordMeta?.fecha || getTodayISO();
  const prefix = isAbono ? 'comprobante' : (isFactura ? 'factura' : 'boleta');
  el.btnReceiptDownload.download = `${prefix}_${safeDate}.jpg`;

  el.receiptViewerImgWrap.classList.remove('hidden');
  el.btnReceiptZoom.classList.remove('hidden');
  el.btnReceiptDownload.classList.remove('hidden');
}

function scheduleOrphanReceiptsCleanup() {
  const activeIds = new Set();
  for (const proj of state.projects) {
    for (const g of proj.gastos) {
      if (g.boletaId) activeIds.add(g.boletaId);
    }
    for (const a of proj.abonos) {
      if (a.comprobanteId) activeIds.add(a.comprobanteId);
    }
  }
  cleanupOrphanReceipts(activeIds);
}

async function handleReceiptFileSelected(file) {
  if (!file) return;
  const apiKey = (state.settings.geminiApiKey || '').trim();
  if (!apiKey) {
    el.scanNoKeyWarning.classList.remove('hidden');
    el.scanErrorAlert.textContent = 'Configura tu API Key de Gemini en Ajustes antes de escanear.';
    el.scanErrorAlert.classList.remove('hidden');
    return;
  }

  el.scanCaptureStep.classList.add('hidden');
  el.scanReviewStep.classList.add('hidden');
  el.scanErrorAlert.classList.add('hidden');
  el.scanLoadingStep.classList.remove('hidden');

  try {
    const { base64Data, mimeType, previewUrl } = await compressImageToBase64(file);
    currentScanPreviewUrl = previewUrl;
    const result = await analyzeReceiptWithGemini(apiKey, base64Data, mimeType);

    const dec = state.settings.decimals ?? 0;
    el.scanPreviewImg.src = previewUrl;
    el.scanFecha.value = result.fecha || getTodayISO();
    const comercioText = [result.comercio, result.numeroBoleta ? `#${result.numeroBoleta}` : '']
      .filter(Boolean)
      .join(' ');
    el.scanComercio.value = comercioText;
    el.scanDescuentoGlobal.value = formatNumberEsCL(result.descuentoGlobal || 0, 2);
    const docLabel = result.tipoDocumento === 'factura' ? 'Factura' : 'Boleta';
    el.scanDetectedInfo.textContent = `${docLabel} · ${result.items.length} ítem(s) detectado(s)`;

    scanDraftItems = result.items.map((it) => ({ ...it }));
    setScanDocType(result.tipoDocumento);

    el.scanLoadingStep.classList.add('hidden');
    el.scanReviewStep.classList.remove('hidden');
  } catch (err) {
    el.scanLoadingStep.classList.add('hidden');
    el.scanCaptureStep.classList.remove('hidden');
    el.scanErrorAlert.textContent = err.message || 'No se pudo procesar la boleta.';
    el.scanErrorAlert.classList.remove('hidden');
  }
}

function renderScanDraftItems() {
  const dec = state.settings.decimals ?? 0;
  const isFactura = el.scanTipoDocumento.value === 'factura';
  el.scanItemsContainer.innerHTML = scanDraftItems.map((item, idx) => {
    const unitOptions = [...COMMON_UNITS];
    if (item.unidad && !unitOptions.includes(item.unidad)) {
      unitOptions.unshift(item.unidad);
    }
    return `
      <div class="scan-item-row" data-scan-index="${idx}">
        <div class="scan-row-head">
          <input class="input" data-field="nombre" type="text" value="${escapeHtml(item.nombre)}" placeholder="Nombre del material" aria-label="Nombre del material">
          <button class="btn btn-danger btn-sm" data-remove-scan-item="${idx}" type="button" title="Quitar ítem" aria-label="Quitar ítem">${ICONS.close}</button>
        </div>
        <div class="scan-row-nums-5">
          <div>
            <label>Cant.</label>
            <input class="input tabular" data-field="cantidad" type="text" inputmode="decimal" value="${formatNumberEsCL(item.cantidad, 3)}">
          </div>
          <div>
            <label>Unidad</label>
            <select class="select" data-field="unidad">
              ${unitOptions.map((u) => `<option value="${escapeHtml(u)}" ${u === item.unidad ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>${isFactura ? 'P. Unit Neto' : 'V. Unit.'}</label>
            <input class="input tabular" data-field="valorUnitario" type="text" inputmode="decimal" value="${formatNumberEsCL(roundNumber(item.valorUnitario, 2), 2, dec)}">
          </div>
          <div>
            <label>Desc. (%)</label>
            <input class="input tabular" data-field="descuento" type="text" inputmode="decimal" value="${formatNumberEsCL(roundNumber(item.descuento || 0, 2), 2)}">
          </div>
          <div>
            <label>${isFactura ? 'Subt. Neto' : 'Subtotal'}</label>
            <input class="input tabular" data-field="subtotal" type="text" inputmode="decimal" value="${formatNumberEsCL(roundNumber(item.subtotal, dec), dec, dec)}">
          </div>
        </div>
      </div>
    `;
  }).join('');

  updateScanTotals();
}

function updateScanTotals() {
  const dec = state.settings.decimals ?? 0;
  const s = state.settings;
  const tipoDocumento = el.scanTipoDocumento.value === 'factura' ? 'factura' : 'boleta';
  const isFactura = tipoDocumento === 'factura';
  const parsedDescGlobal = parseLocalizedNumber(el.scanDescuentoGlobal.value, { isMoney: false });
  const descuentoGlobal = Number.isFinite(parsedDescGlobal) && parsedDescGlobal > 0 ? Math.min(100, parsedDescGlobal) : 0;

  const summary = computeDocumentTotals(scanDraftItems, {
    tipoDocumento,
    descuentoGlobal,
    decimals: dec
  });

  const hasGlobalDesc = summary.descuentoGlobalPct > 0;
  el.scanRowSubtotal.classList.toggle('hidden', !hasGlobalDesc);
  el.scanRowDescuento.classList.toggle('hidden', !hasGlobalDesc);
  el.scanSubtotalVal.textContent = formatMoney(summary.subtotalItems, s);
  el.scanDescuentoLabel.textContent = `Descuento global (${formatNumberEsCL(summary.descuentoGlobalPct, 2)}%)`;
  el.scanDescuentoVal.textContent = `-${formatMoney(summary.descuentoGlobalMonto, s)}`;

  el.scanRowNeto.classList.toggle('hidden', !isFactura);
  el.scanRowIva.classList.toggle('hidden', !isFactura);
  el.scanNetoVal.textContent = formatMoney(summary.neto, s);
  el.scanIvaVal.textContent = formatMoney(summary.iva, s);

  el.scanGrandTotalLabel.textContent = isFactura
    ? 'Total factura (Neto + IVA)'
    : 'Total boleta a registrar';
  el.scanGrandTotal.textContent = formatMoney(summary.total, s);
}

// --- Event Listeners ---
function bindEvents() {
  // Bottom Nav
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Cerrar modales
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  // Selector de proyecto y nuevo proyecto
  el.projectSelect.addEventListener('change', (e) => {
    state = setActiveProject(state, e.target.value);
    renderAll();
  });

  const handleCreateProject = () => {
    const name = prompt('Nombre del nuevo proyecto u obra:');
    if (!name) return;
    try {
      createProject(state, name);
      renderAll();
      showToast('Proyecto creado');
    } catch (err) {
      alert(err.message);
    }
  };

  el.btnNewProjectTop.addEventListener('click', handleCreateProject);
  el.btnCreateProjectSettings.addEventListener('click', handleCreateProject);

  // Botones rápidos y de pestañas
  el.quickAddAbono.addEventListener('click', () => openAbonoModal());
  el.btnAddAbonoTab.addEventListener('click', () => openAbonoModal());

  el.quickAddGasto.addEventListener('click', () => openGastoModal());
  el.btnAddGastoTab.addEventListener('click', () => openGastoModal());

  el.quickScanBoleta.addEventListener('click', openScanModal);
  el.btnScanBoletaTab.addEventListener('click', openScanModal);

  // Filtros de gastos
  el.gastosSearchInput.addEventListener('input', renderGastos);
  el.gastosMonthFilter.addEventListener('change', renderGastos);

  // Acciones delegadas en últimos movimientos (abrir foto de boleta o comprobante)
  el.recentMovementsList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-view-receipt]');
    if (!card || e.target.closest('button')) return;
    const project = getActiveProject(state);
    if (card.dataset.abonoId) {
      const abono = project.abonos.find((item) => item.id === card.dataset.abonoId) || null;
      openReceiptViewer(card.dataset.viewReceipt, abono);
      return;
    }
    const gasto = project.gastos.find((item) => item.id === card.dataset.gastoId) || null;
    openReceiptViewer(card.dataset.viewReceipt, gasto);
  });

  // Acciones delegadas en lista de gastos
  el.gastosList.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-gasto]');
    const delBtn = e.target.closest('[data-delete-gasto]');
    const project = getActiveProject(state);

    if (editBtn) {
      const g = project.gastos.find((item) => item.id === editBtn.dataset.editGasto);
      if (g) openGastoModal(g);
      return;
    }
    if (delBtn) {
      if (confirm('¿Eliminar este gasto?')) {
        deleteGasto(state, delBtn.dataset.deleteGasto);
        scheduleOrphanReceiptsCleanup();
        renderAll();
        showToast('Gasto eliminado');
      }
      return;
    }

    const card = e.target.closest('[data-view-receipt]');
    if (card) {
      const gasto = project.gastos.find((item) => item.id === card.dataset.gastoId) || null;
      openReceiptViewer(card.dataset.viewReceipt, gasto);
    }
  });

  // Acciones delegadas en lista de abonos
  el.abonosList.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-abono]');
    const delBtn = e.target.closest('[data-delete-abono]');
    const project = getActiveProject(state);

    if (editBtn) {
      const a = project.abonos.find((item) => item.id === editBtn.dataset.editAbono);
      if (a) openAbonoModal(a);
      return;
    }
    if (delBtn) {
      if (confirm('¿Eliminar este pago?')) {
        deleteAbono(state, delBtn.dataset.deleteAbono);
        scheduleOrphanReceiptsCleanup();
        renderAll();
        showToast('Pago eliminado');
      }
      return;
    }

    const card = e.target.closest('[data-view-receipt]');
    if (card) {
      const abono = project.abonos.find((item) => item.id === card.dataset.abonoId) || null;
      openReceiptViewer(card.dataset.viewReceipt, abono);
    }
  });

  // Selector de método y lectura de comprobante en Abono
  el.btnAbonoEfectivo.addEventListener('click', () => setAbonoMethod('efectivo'));
  el.btnAbonoTransferencia.addEventListener('click', () => setAbonoMethod('transferencia'));

  el.btnGoToSettingsFromAbono.addEventListener('click', () => {
    closeModal(el.modalAbono);
    switchTab('ajustes');
    el.apiKeyInput.focus();
  });

  el.abonoCameraInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleTransferFileSelected(e.target.files[0]);
  });

  el.abonoGalleryInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleTransferFileSelected(e.target.files[0]);
  });

  el.btnAbonoChangeImg.addEventListener('click', () => {
    resetAbonoTransferUI();
  });

  el.abonoPreviewImg.addEventListener('click', () => {
    if (currentAbonoPreviewUrl) {
      openReceiptViewer('', {
        descripcion: el.abonoDescripcion.value.trim() || 'Comprobante de transferencia',
        fecha: el.abonoFecha.value || getTodayISO(),
        metodo: 'transferencia'
      }, currentAbonoPreviewUrl);
    }
  });

  // Submit Abono
  el.formAbono.addEventListener('submit', async (e) => {
    e.preventDefault();
    const metodo = el.abonoMetodo.value === 'transferencia' ? 'transferencia' : 'efectivo';
    const parsedMonto = parseLocalizedNumber(el.abonoMonto.value, { isMoney: true });
    const monto = Number.isFinite(parsedMonto) ? parsedMonto : 0;
    if (monto <= 0) {
      alert(metodo === 'transferencia'
        ? 'Sube un comprobante válido o ingresa un monto mayor a 0.'
        : 'Ingresa un monto válido mayor a 0.');
      return;
    }

    const fecha = el.abonoFecha.value || getTodayISO();
    const descripcion = el.abonoDescripcion.value.trim() || (metodo === 'transferencia' ? 'Transferencia' : 'Pago en efectivo');
    let comprobanteId = '';

    if (metodo === 'transferencia') {
      comprobanteId = el.abonoComprobanteId.value || '';
      if (currentAbonoPreviewUrl) {
        if (!comprobanteId) comprobanteId = generateId('comp');
        try {
          await saveReceiptImage(comprobanteId, currentAbonoPreviewUrl, { fecha, comercio: descripcion });
        } catch (err) {
          console.warn('No se pudo guardar copia del comprobante:', err);
        }
      }
    }

    upsertAbono(state, {
      id: el.abonoId.value || generateId('ab'),
      monto,
      fecha,
      descripcion,
      metodo,
      comprobanteId
    });

    if (metodo === 'efectivo') {
      scheduleOrphanReceiptsCleanup();
    }

    closeModal(el.modalAbono);
    renderAll();
    showToast('Pago guardado');
  });

  // Cálculos dinámicos en modal Gasto
  el.gastoCategoria.addEventListener('change', setGastoCategoria);
  el.gastoKilometros.addEventListener('input', updateCombustibleTotal);
  el.gastoValorKilometro.addEventListener('input', updateCombustibleTotal);
  el.btnGastoBoleta.addEventListener('click', () => setGastoDocType('boleta'));
  el.btnGastoFactura.addEventListener('click', () => setGastoDocType('factura'));
  el.gastoUnidad.addEventListener('change', toggleCustomUnitVisibility);
  el.gastoCantidad.addEventListener('input', syncGastoTotalFromUnit);
  el.gastoUnitario.addEventListener('input', syncGastoTotalFromUnit);
  el.gastoDescuento.addEventListener('input', syncGastoTotalFromUnit);
  el.gastoTotal.addEventListener('input', syncGastoUnitFromTotal);

  // Submit Gasto Manual
  el.formGasto.addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = el.gastoNombre.value.trim();
    if (!nombre) {
      alert('Ingresa el nombre del gasto.');
      return;
    }
    if (el.gastoCategoria.value === 'combustible') {
      const combustible = readCombustible();
      if (!combustible) {
        alert('Ingresa kilómetros y un valor por kilómetro mayores a cero.');
        return;
      }
      upsertGasto(state, {
        id: el.gastoId.value || generateId('ga'),
        categoria: 'combustible',
        nombre,
        fecha: el.gastoFecha.value || getTodayISO(),
        ...combustible
      });
      closeModal(el.modalGasto);
      renderAll();
      showToast('Gasto guardado');
      return;
    }
    const tipoDocumento = el.gastoTipoDocumento.value === 'factura' ? 'factura' : 'boleta';
    const parsedQty = parseLocalizedNumber(el.gastoCantidad.value, { isMoney: false });
    const cantidad = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const unidad = el.gastoUnidad.value === '__otra__'
      ? (el.gastoCustomUnit.value.trim() || 'un')
      : el.gastoUnidad.value;
    const parsedUnit = parseLocalizedNumber(el.gastoUnitario.value, { isMoney: true });
    const valorUnitario = Number.isFinite(parsedUnit) && parsedUnit >= 0 ? parsedUnit : 0;
    const parsedDesc = parseLocalizedNumber(el.gastoDescuento.value, { isMoney: false });
    const descuento = Number.isFinite(parsedDesc) && parsedDesc > 0 ? Math.min(100, parsedDesc) : 0;
    const parsedSubtotal = parseLocalizedNumber(el.gastoTotal.value, { isMoney: true });
    const dec = state.settings.decimals ?? 0;
    const subtotal = Number.isFinite(parsedSubtotal) && parsedSubtotal >= 0
      ? parsedSubtotal
      : Math.max(0, roundNumber(cantidad * valorUnitario * (1 - descuento / 100), dec));

    const calc = computeDocumentTotals(
      [{ nombre, cantidad, unidad, valorUnitario, descuento, subtotal }],
      { tipoDocumento, descuentoGlobal: 0, decimals: dec }
    );
    const computed = calc.items[0];

    upsertGasto(state, {
      id: el.gastoId.value || generateId('ga'),
      boletaId: el.gastoBoletaId.value || '',
      nombre: computed.nombre,
      cantidad: computed.cantidad,
      unidad: computed.unidad,
      valorUnitario: computed.valorUnitario,
      descuento: computed.descuento,
      tipoDocumento: computed.tipoDocumento,
      neto: computed.neto,
      iva: computed.iva,
      total: computed.total,
      fecha: el.gastoFecha.value || getTodayISO(),
      comercio: el.gastoComercio.value.trim()
    });

    closeModal(el.modalGasto);
    renderAll();
    showToast('Gasto guardado');
  });

  // Escaneo de boleta
  el.btnGoToSettingsFromScan.addEventListener('click', () => {
    closeModal(el.modalScan);
    switchTab('ajustes');
    el.apiKeyInput.focus();
  });

  el.scanCameraInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleReceiptFileSelected(e.target.files[0]);
  });

  el.scanGalleryInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleReceiptFileSelected(e.target.files[0]);
  });

  el.btnScanAnother.addEventListener('click', () => {
    resetScanModal();
  });

  el.btnScanBoleta.addEventListener('click', () => setScanDocType('boleta'));
  el.btnScanFactura.addEventListener('click', () => setScanDocType('factura'));
  el.scanDescuentoGlobal.addEventListener('input', updateScanTotals);

  el.scanPreviewImg.addEventListener('click', () => {
    if (currentScanPreviewUrl) {
      openReceiptViewer('', {
        fecha: el.scanFecha.value,
        comercio: el.scanComercio.value.trim(),
        tipoDocumento: el.scanTipoDocumento.value
      }, currentScanPreviewUrl);
    }
  });

  el.btnReceiptZoom.addEventListener('click', () => {
    setReceiptZoom(!el.receiptViewerImg.classList.contains('zoomed'));
  });

  el.receiptViewerImg.addEventListener('click', () => {
    setReceiptZoom(!el.receiptViewerImg.classList.contains('zoomed'));
  });

  el.btnScanAddItem.addEventListener('click', () => {
    scanDraftItems.push({
      nombre: '',
      cantidad: 1,
      unidad: 'un',
      valorUnitario: 0,
      descuento: 0,
      subtotal: 0
    });
    renderScanDraftItems();
  });

  el.scanItemsContainer.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-scan-item]');
    if (removeBtn) {
      const idx = Number(removeBtn.dataset.removeScanItem);
      scanDraftItems.splice(idx, 1);
      renderScanDraftItems();
    }
  });

  el.scanItemsContainer.addEventListener('input', (e) => {
    const row = e.target.closest('[data-scan-index]');
    if (!row) return;
    const idx = Number(row.dataset.scanIndex);
    const field = e.target.dataset.field;
    const item = scanDraftItems[idx];
    if (!item || !field) return;

    const dec = state.settings.decimals ?? 0;

    if (field === 'nombre' || field === 'unidad') {
      item[field] = e.target.value;
      return;
    }

    const parsedVal = parseLocalizedNumber(e.target.value, { isMoney: field !== 'cantidad' && field !== 'descuento' });
    item[field] = Number.isFinite(parsedVal) ? parsedVal : 0;
    if (field === 'descuento') {
      item.descuento = Math.min(100, Math.max(0, item.descuento));
    }

    if (field === 'cantidad' || field === 'valorUnitario' || field === 'descuento') {
      const qty = item.cantidad > 0 ? item.cantidad : 1;
      const descPct = item.descuento > 0 ? Math.min(100, item.descuento) : 0;
      item.subtotal = Math.max(0, roundNumber(qty * item.valorUnitario * (1 - descPct / 100), dec));
      const subInput = row.querySelector('[data-field="subtotal"]');
      if (subInput) subInput.value = formatNumberEsCL(item.subtotal, dec, dec);
    } else if (field === 'subtotal') {
      const qty = item.cantidad > 0 ? item.cantidad : 1;
      const descPct = item.descuento > 0 ? Math.min(100, item.descuento) : 0;
      if (descPct < 100) {
        item.valorUnitario = roundNumber(item.subtotal / (qty * (1 - descPct / 100)), 2);
        const unitInput = row.querySelector('[data-field="valorUnitario"]');
        if (unitInput) unitInput.value = formatNumberEsCL(item.valorUnitario, 2, dec);
      }
    }

    updateScanTotals();
  });

  el.btnScanSaveAll.addEventListener('click', async () => {
    const validItems = scanDraftItems.filter((it) => (it.nombre || '').trim().length > 0);
    if (validItems.length === 0) {
      alert('Agrega al menos un material con nombre antes de guardar.');
      return;
    }

    const dec = state.settings.decimals ?? 0;
    const tipoDocumento = el.scanTipoDocumento.value === 'factura' ? 'factura' : 'boleta';
    const parsedDescGlobal = parseLocalizedNumber(el.scanDescuentoGlobal.value, { isMoney: false });
    const descuentoGlobal = Number.isFinite(parsedDescGlobal) && parsedDescGlobal > 0 ? Math.min(100, parsedDescGlobal) : 0;

    const calc = computeDocumentTotals(validItems, {
      tipoDocumento,
      descuentoGlobal,
      decimals: dec
    });

    const fecha = el.scanFecha.value || getTodayISO();
    const comercio = el.scanComercio.value.trim();
    const boletaId = generateId('bol');

    if (currentScanPreviewUrl) {
      try {
        await saveReceiptImage(boletaId, currentScanPreviewUrl, { fecha, comercio, tipoDocumento });
      } catch (err) {
        console.warn('No se pudo guardar copia del documento:', err);
      }
    }

    addMultipleGastos(
      state,
      calc.items.map((it) => ({
        id: generateId('ga'),
        fecha,
        nombre: it.nombre.trim(),
        cantidad: it.cantidad,
        unidad: (it.unidad || 'un').trim(),
        valorUnitario: it.valorUnitario,
        descuento: it.descuento,
        tipoDocumento: it.tipoDocumento,
        neto: it.neto,
        iva: it.iva,
        total: it.total,
        comercio,
        boletaId
      }))
    );

    closeModal(el.modalScan);
    renderAll();
    const docWord = tipoDocumento === 'factura' ? 'factura' : 'boleta';
    showToast(`${calc.items.length} gasto(s) de ${docWord} y foto guardados`);
  });

  // Ajustes: API Key
  el.btnToggleApiKey.addEventListener('click', () => {
    el.apiKeyInput.type = el.apiKeyInput.type === 'password' ? 'text' : 'password';
  });

  el.btnSaveApiKey.addEventListener('click', () => {
    updateSettings(state, { geminiApiKey: el.apiKeyInput.value.trim() });
    el.apiKeyStatus.textContent = 'API Key guardada en este dispositivo.';
    el.apiKeyStatus.className = 'alert alert-success';
    showToast('API Key guardada');
  });

  el.btnTestApiKey.addEventListener('click', async () => {
    const key = el.apiKeyInput.value.trim();
    el.apiKeyStatus.textContent = 'Verificando conexión con Gemini...';
    el.apiKeyStatus.className = 'alert alert-warning';
    try {
      await testGeminiApiKey(key);
      updateSettings(state, { geminiApiKey: key });
      el.apiKeyStatus.textContent = 'Conexión exitosa con Gemini. Ya puedes escanear boletas.';
      el.apiKeyStatus.className = 'alert alert-success';
    } catch (err) {
      el.apiKeyStatus.textContent = err.message;
      el.apiKeyStatus.className = 'alert alert-danger';
    }
  });

  // Ajustes: Moneda y decimales
  el.currencySelect.addEventListener('change', (e) => {
    const preset = CURRENCY_PRESETS[e.target.value];
    if (!preset) return;
    updateSettings(state, {
      currency: preset.code,
      currencySymbol: preset.symbol,
      decimals: preset.decimals
    });
    renderAll();
    showToast(`Moneda cambiada a ${preset.code}`);
  });

  el.decimalsSelect.addEventListener('change', (e) => {
    updateSettings(state, { decimals: Number(e.target.value) === 2 ? 2 : 0 });
    renderAll();
  });

  // Ajustes: Proyectos
  el.projectsSettingsList.addEventListener('click', (e) => {
    const renameBtn = e.target.closest('[data-rename-project]');
    const deleteBtn = e.target.closest('[data-delete-project]');

    if (renameBtn) {
      const id = renameBtn.dataset.renameProject;
      const proj = state.projects.find((p) => p.id === id);
      if (!proj) return;
      const next = prompt('Nuevo nombre para el proyecto:', proj.name);
      if (!next) return;
      try {
        renameProject(state, id, next);
        renderAll();
        showToast('Proyecto renombrado');
      } catch (err) {
        alert(err.message);
      }
    } else if (deleteBtn) {
      const id = deleteBtn.dataset.deleteProject;
      const proj = state.projects.find((p) => p.id === id);
      if (!proj) return;
      if (confirm(`¿Eliminar el proyecto "${proj.name}" y todos sus pagos y gastos?`)) {
        try {
          state = deleteProject(state, id);
          scheduleOrphanReceiptsCleanup();
          renderAll();
          showToast('Proyecto eliminado');
        } catch (err) {
          alert(err.message);
        }
      }
    }
  });

  // Exportar / Respaldo
  el.btnExportCSV.addEventListener('click', () => {
    const project = getActiveProject(state);
    const csv = exportProjectToCSV(project, state.settings);
    const safeName = project.name.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase();
    downloadFile(`materiales_${safeName}_${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('Archivo Excel (.csv) descargado');
  });

  el.btnExportJSON.addEventListener('click', () => {
    const json = exportBackupJSON(state);
    downloadFile(`respaldo_materiales_${getTodayISO()}.json`, json, 'application/json');
    showToast('Respaldo descargado');
  });

  el.btnImportJSON.addEventListener('click', () => {
    el.importJsonFile.click();
  });

  el.importJsonFile.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!confirm('Al restaurar un respaldo se reemplazarán los proyectos actuales en este dispositivo. ¿Continuar?')) {
        return;
      }
      state = importBackupJSON(text);
      renderAll();
      showToast('Respaldo restaurado correctamente');
    } catch (err) {
      alert(err.message || 'No se pudo importar el respaldo.');
    } finally {
      el.importJsonFile.value = '';
    }
  });
}

// --- Service Worker ---
function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('No se pudo registrar el Service Worker:', err);
    });
  }
}

// --- Init ---
bindEvents();
renderAll();
registerServiceWorker();
