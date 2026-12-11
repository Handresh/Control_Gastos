const STORAGE_KEY = 'control_materiales_v1';

export const CURRENCY_PRESETS = {
  CLP: { code: 'CLP', symbol: '$', decimals: 0, label: 'Peso chileno (CLP)' },
  MXN: { code: 'MXN', symbol: '$', decimals: 2, label: 'Peso mexicano (MXN)' },
  PEN: { code: 'PEN', symbol: 'S/', decimals: 2, label: 'Sol peruano (PEN)' },
  ARS: { code: 'ARS', symbol: '$', decimals: 2, label: 'Peso argentino (ARS)' },
  COP: { code: 'COP', symbol: '$', decimals: 0, label: 'Peso colombiano (COP)' },
  USD: { code: 'USD', symbol: 'US$', decimals: 2, label: 'Dólar estadounidense (USD)' },
  EUR: { code: 'EUR', symbol: '€', decimals: 2, label: 'Euro (EUR)' }
};

export const COMMON_UNITS = [
  'un',
  'kg',
  'g',
  'm',
  'm²',
  'm³',
  'L',
  'saco',
  'caja',
  'paquete',
  'rollo',
  'plancha',
  'galón',
  'tira',
  'bolsa'
];

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createDefaultState() {
  const defaultProjectId = generateId('proj');
  return {
    version: 1,
    settings: {
      geminiApiKey: '',
      currency: 'CLP',
      currencySymbol: '$',
      decimals: 0
    },
    activeProjectId: defaultProjectId,
    projects: [
      {
        id: defaultProjectId,
        name: 'Mi Obra Principal',
        description: 'Control general de materiales',
        createdAt: new Date().toISOString(),
        abonos: [],
        gastos: []
      }
    ]
  };
}

function normalizeState(raw) {
  const fallback = createDefaultState();
  if (!raw || typeof raw !== 'object') return fallback;

  const settings = {
    geminiApiKey: typeof raw.settings?.geminiApiKey === 'string' ? raw.settings.geminiApiKey : '',
    currency: CURRENCY_PRESETS[raw.settings?.currency] ? raw.settings.currency : 'CLP',
    currencySymbol: typeof raw.settings?.currencySymbol === 'string' ? raw.settings.currencySymbol : '$',
    decimals: Number.isInteger(raw.settings?.decimals) ? raw.settings.decimals : 0
  };

  let projects = Array.isArray(raw.projects)
    ? raw.projects
        .filter((p) => p && typeof p === 'object' && p.id && p.name)
        .map((p) => ({
          id: String(p.id),
          name: String(p.name),
          description: typeof p.description === 'string' ? p.description : '',
          createdAt: p.createdAt || new Date().toISOString(),
          abonos: Array.isArray(p.abonos) ? p.abonos.map(normalizeAbono) : [],
          gastos: Array.isArray(p.gastos) ? p.gastos.map(normalizeGasto) : []
        }))
    : [];

  if (projects.length === 0) {
    projects = fallback.projects;
  }

  const activeExists = projects.some((p) => p.id === raw.activeProjectId);
  return {
    version: 1,
    settings,
    activeProjectId: activeExists ? raw.activeProjectId : projects[0].id,
    projects
  };
}

function normalizeAbono(a) {
  return {
    id: String(a.id || generateId('ab')),
    fecha: String(a.fecha || getTodayISO()),
    monto: toFiniteNumber(a.monto, 0),
    descripcion: String(a.descripcion || 'Abono'),
    metodo: a.metodo === 'transferencia' ? 'transferencia' : 'efectivo',
    comprobanteId: typeof a.comprobanteId === 'string' ? a.comprobanteId : '',
    createdAt: a.createdAt || new Date().toISOString()
  };
}

function normalizeGasto(g) {
  const categoria = g.categoria === 'combustible' ? 'combustible' : 'material';
  const isFuel = categoria === 'combustible';
  const tipoDocumento = !isFuel && g.tipoDocumento === 'factura' ? 'factura' : 'boleta';
  const cantidad = toFiniteNumber(g.cantidad, 1);
  const valorUnitario = toFiniteNumber(g.valorUnitario, 0);
  const descuento = isFuel ? 0 : Math.min(100, Math.max(0, toFiniteNumber(g.descuento, 0)));
  const neto = tipoDocumento === 'factura' ? Math.max(0, toFiniteNumber(g.neto, 0)) : 0;
  const iva = tipoDocumento === 'factura' ? Math.max(0, toFiniteNumber(g.iva, 0)) : 0;
  const fallbackTotal = tipoDocumento === 'factura' && neto > 0
    ? roundNumber(neto + iva, 0)
    : Math.max(0, roundNumber(cantidad * valorUnitario * (1 - descuento / 100), 0));
  const total = toFiniteNumber(g.total, fallbackTotal);

  return {
    id: String(g.id || generateId('ga')),
    fecha: String(g.fecha || getTodayISO()),
    categoria,
    nombre: String(g.nombre || (isFuel ? 'Combustible' : 'Material')),
    cantidad: cantidad > 0 ? cantidad : 1,
    unidad: isFuel ? 'km' : String(g.unidad || 'un'),
    valorUnitario,
    descuento,
    tipoDocumento,
    neto,
    iva,
    total,
    comercio: typeof g.comercio === 'string' ? g.comercio : '',
    boletaId: typeof g.boletaId === 'string' ? g.boletaId : '',
    createdAt: g.createdAt || new Date().toISOString()
  };
}

export function toFiniteNumber(val, defaultValue = 0) {
  const num = Number(val);
  return Number.isFinite(num) ? num : defaultValue;
}

export function roundNumber(val, decimals = 2) {
  const factor = Math.pow(10, decimals);
  return Math.round((Number(val) + Number.EPSILON) * factor) / factor;
}

export function computeDocumentTotals(items, { tipoDocumento = 'boleta', descuentoGlobal = 0, decimals = 0 } = {}) {
  const isFactura = tipoDocumento === 'factura';
  const prepared = items.map((it) => {
    const cantidad = toFiniteNumber(it.cantidad, 1) > 0 ? toFiniteNumber(it.cantidad, 1) : 1;
    const valorUnitario = Math.max(0, toFiniteNumber(it.valorUnitario, 0));
    const descPct = Math.min(100, Math.max(0, roundNumber(toFiniteNumber(it.descuento, 0), 2)));
    const hasSubtotal = it.subtotal !== undefined && it.subtotal !== null && it.subtotal !== '' && Number.isFinite(Number(it.subtotal));
    const subtotal = hasSubtotal
      ? Math.max(0, roundNumber(Number(it.subtotal), decimals))
      : Math.max(0, roundNumber(cantidad * valorUnitario * (1 - descPct / 100), decimals));
    return {
      ...it,
      cantidad,
      valorUnitario,
      descuento: descPct,
      subtotal
    };
  });

  const subtotalItems = roundNumber(prepared.reduce((acc, it) => acc + it.subtotal, 0), decimals);
  const descuentoGlobalPct = Math.min(100, Math.max(0, roundNumber(toFiniteNumber(descuentoGlobal, 0), 2)));
  const descuentoGlobalMonto = subtotalItems > 0
    ? Math.min(subtotalItems, Math.max(0, roundNumber(subtotalItems * (descuentoGlobalPct / 100), decimals)))
    : 0;

  const step = Math.pow(10, -decimals);
  let remainingDesc = descuentoGlobalMonto;
  let maxIdx = 0;
  let maxSub = -1;

  const afterGlobal = prepared.map((it, idx) => {
    if (it.subtotal > maxSub) {
      maxSub = it.subtotal;
      maxIdx = idx;
    }
    const share = subtotalItems > 0
      ? roundNumber((it.subtotal / subtotalItems) * descuentoGlobalMonto, decimals)
      : 0;
    const clampedShare = Math.min(it.subtotal, share);
    remainingDesc = roundNumber(remainingDesc - clampedShare, decimals);
    return {
      ...it,
      _globalShare: clampedShare
    };
  });

  if (afterGlobal.length > 0 && Math.abs(remainingDesc) >= step / 2) {
    const target = afterGlobal[maxIdx];
    target._globalShare = Math.min(target.subtotal, Math.max(0, roundNumber(target._globalShare + remainingDesc, decimals)));
  }

  const baseTotal = Math.max(0, roundNumber(subtotalItems - descuentoGlobalMonto, decimals));

  const combinePct = (linePct) => (
    descuentoGlobalPct > 0
      ? roundNumber((1 - (1 - linePct / 100) * (1 - descuentoGlobalPct / 100)) * 100, 2)
      : linePct
  );

  if (!isFactura) {
    const itemsFinal = afterGlobal.map((it) => {
      const totalLinea = Math.max(0, roundNumber(it.subtotal - it._globalShare, decimals));
      const { _globalShare, ...rest } = it;
      return {
        ...rest,
        tipoDocumento: 'boleta',
        descuento: combinePct(it.descuento),
        neto: 0,
        iva: 0,
        total: totalLinea
      };
    });

    return {
      tipoDocumento: 'boleta',
      subtotalItems,
      descuentoGlobalPct,
      descuentoGlobalMonto,
      neto: 0,
      iva: 0,
      total: baseTotal,
      items: itemsFinal
    };
  }

  const netoTotal = baseTotal;
  const ivaTotal = roundNumber(netoTotal * 0.19, decimals);
  const grandTotal = roundNumber(netoTotal + ivaTotal, decimals);

  let sumNetoItems = 0;
  let sumIvaItems = 0;
  const itemsFactura = afterGlobal.map((it) => {
    const netoLinea = Math.max(0, roundNumber(it.subtotal - it._globalShare, decimals));
    const ivaLinea = roundNumber(netoLinea * 0.19, decimals);
    sumNetoItems = roundNumber(sumNetoItems + netoLinea, decimals);
    sumIvaItems = roundNumber(sumIvaItems + ivaLinea, decimals);
    const { _globalShare, ...rest } = it;
    return {
      ...rest,
      tipoDocumento: 'factura',
      descuento: combinePct(it.descuento),
      neto: netoLinea,
      iva: ivaLinea,
      total: roundNumber(netoLinea + ivaLinea, decimals)
    };
  });

  if (itemsFactura.length > 0) {
    const diffNeto = roundNumber(netoTotal - sumNetoItems, decimals);
    if (Math.abs(diffNeto) >= step / 2) {
      itemsFactura[maxIdx].neto = Math.max(0, roundNumber(itemsFactura[maxIdx].neto + diffNeto, decimals));
    }
    const diffIva = roundNumber(ivaTotal - sumIvaItems, decimals);
    if (Math.abs(diffIva) >= step / 2) {
      itemsFactura[maxIdx].iva = Math.max(0, roundNumber(itemsFactura[maxIdx].iva + diffIva, decimals));
    }
    itemsFactura[maxIdx].total = roundNumber(itemsFactura[maxIdx].neto + itemsFactura[maxIdx].iva, decimals);
  }

  return {
    tipoDocumento: 'factura',
    subtotalItems,
    descuentoGlobalPct,
    descuentoGlobalMonto,
    neto: netoTotal,
    iva: ivaTotal,
    total: grandTotal,
    items: itemsFactura
  };
}

export function parseLocalizedNumber(raw, { isMoney = false } = {}) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  if (raw === null || raw === undefined) return NaN;

  let cleaned = String(raw).trim().replace(/[^\d.,-]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return NaN;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (isMoney && /^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else if (commaCount > 1) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned) || dotCount > 1 || (isMoney && /\.\d{3}$/.test(cleaned))) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function formatNumberEsCL(val, maxDecimals = 2, minDecimals = 0) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('es-CL', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals
  });
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultState();
      saveState(initial);
      return initial;
    }
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    console.error('Error cargando estado:', err);
    return createDefaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function getActiveProject(state) {
  return state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0];
}

export function getProjectSummary(project) {
  const totalAbonos = project.abonos.reduce((acc, a) => acc + toFiniteNumber(a.monto, 0), 0);
  const totalGastos = project.gastos.reduce((acc, g) => acc + toFiniteNumber(g.total, 0), 0);
  const balance = totalAbonos - totalGastos;
  const porcentajeUsado = totalAbonos > 0 ? (totalGastos / totalAbonos) * 100 : (totalGastos > 0 ? 100 : 0);
  return {
    totalAbonos,
    totalGastos,
    balance,
    porcentajeUsado
  };
}

export function formatMoney(amount, settings) {
  const decimals = Number.isInteger(settings?.decimals) ? settings.decimals : 0;
  const symbol = settings?.currencySymbol || '$';
  const num = toFiniteNumber(amount, 0);
  const sign = num < 0 ? '-' : '';
  const absFormatted = Math.abs(num).toLocaleString('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${sign}${symbol}${absFormatted}`;
}

export function setActiveProject(state, projectId) {
  if (state.projects.some((p) => p.id === projectId)) {
    state.activeProjectId = projectId;
    saveState(state);
  }
  return state;
}

export function createProject(state, name, description = '') {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('El nombre del proyecto no puede estar vacío.');
  const project = {
    id: generateId('proj'),
    name: trimmed,
    description: description.trim(),
    createdAt: new Date().toISOString(),
    abonos: [],
    gastos: []
  };
  state.projects.push(project);
  state.activeProjectId = project.id;
  saveState(state);
  return project;
}

export function renameProject(state, projectId, newName) {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('El nombre del proyecto no puede estar vacío.');
  const proj = state.projects.find((p) => p.id === projectId);
  if (proj) {
    proj.name = trimmed;
    saveState(state);
  }
  return proj;
}

export function deleteProject(state, projectId) {
  if (state.projects.length <= 1) {
    throw new Error('Debe existir al menos un proyecto activo.');
  }
  state.projects = state.projects.filter((p) => p.id !== projectId);
  if (state.activeProjectId === projectId) {
    state.activeProjectId = state.projects[0].id;
  }
  saveState(state);
  return state;
}

export function upsertAbono(state, abonoData) {
  const project = getActiveProject(state);
  const normalized = normalizeAbono(abonoData);
  const idx = project.abonos.findIndex((a) => a.id === normalized.id);
  if (idx >= 0) {
    normalized.createdAt = project.abonos[idx].createdAt;
    project.abonos[idx] = normalized;
  } else {
    project.abonos.push(normalized);
  }
  saveState(state);
  return normalized;
}

export function deleteAbono(state, abonoId) {
  const project = getActiveProject(state);
  project.abonos = project.abonos.filter((a) => a.id !== abonoId);
  saveState(state);
}

export function upsertGasto(state, gastoData) {
  const project = getActiveProject(state);
  const normalized = normalizeGasto(gastoData);
  const idx = project.gastos.findIndex((g) => g.id === normalized.id);
  if (idx >= 0) {
    normalized.createdAt = project.gastos[idx].createdAt;
    project.gastos[idx] = normalized;
  } else {
    project.gastos.push(normalized);
  }
  saveState(state);
  return normalized;
}

export function addMultipleGastos(state, items) {
  const project = getActiveProject(state);
  const added = items.map((item) => normalizeGasto(item));
  project.gastos.push(...added);
  saveState(state);
  return added;
}

export function deleteGasto(state, gastoId) {
  const project = getActiveProject(state);
  project.gastos = project.gastos.filter((g) => g.id !== gastoId);
  saveState(state);
}

export function getMaterialSuggestions(project) {
  const names = new Set();
  for (const g of project.gastos) {
    if (g.categoria !== 'combustible' && g.nombre) names.add(g.nombre.trim());
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b, 'es'));
}

export function updateSettings(state, partial) {
  state.settings = { ...state.settings, ...partial };
  saveState(state);
  return state.settings;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportProjectToCSV(project, settings) {
  const summary = getProjectSummary(project);
  const rows = [];

  rows.push(['REPORTE DE CONTROL DE GASTOS']);
  rows.push(['Proyecto', project.name]);
  rows.push(['Moneda', settings.currency]);
  rows.push(['Fecha de exportación', getTodayISO()]);
  rows.push([]);
  rows.push(['RESUMEN FINANCIERO']);
  rows.push(['Total Pagos', summary.totalAbonos]);
  rows.push(['Total Gastos', summary.totalGastos]);
  rows.push(['Balance Disponible', summary.balance]);
  rows.push([]);

  rows.push(['DETALLE DE GASTOS']);
  rows.push(['Fecha', 'Tipo Doc', 'Nombre', 'Cantidad', 'Unidad', 'Valor Unitario', 'Descuento (%)', 'Neto', 'IVA (19%)', 'Total', 'Comercio / Nota', 'Origen', 'Tipo de gasto']);
  const sortedGastos = [...project.gastos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const g of sortedGastos) {
    const isFuel = g.categoria === 'combustible';
    const isFactura = g.tipoDocumento === 'factura';
    rows.push([
      g.fecha,
      isFuel ? '' : (isFactura ? 'Factura' : 'Boleta'),
      g.nombre,
      g.cantidad,
      g.unidad,
      g.valorUnitario,
      g.descuento > 0 ? `${g.descuento}%` : '0%',
      isFactura ? g.neto : '',
      isFactura ? g.iva : '',
      g.total,
      g.comercio || '',
      g.boletaId ? 'Documento IA' : 'Manual',
      isFuel ? 'Combustible' : 'Materiales'
    ]);
  }
  rows.push([]);

  rows.push(['DETALLE DE PAGOS']);
  rows.push(['Fecha', 'Descripción', 'Método', 'Monto']);
  const sortedAbonos = [...project.abonos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const a of sortedAbonos) {
    rows.push([
      a.fecha,
      a.descripcion,
      a.metodo === 'transferencia' ? 'Transferencia' : 'Efectivo',
      a.monto
    ]);
  }

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(';')).join('\r\n');
  return '\uFEFF' + csvBody;
}

export function exportBackupJSON(state) {
  // Exportar respaldo limpio (sin exponer innecesariamente o incluyendo todo el estado)
  return JSON.stringify(state, null, 2);
}

export function importBackupJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) {
    throw new Error('El archivo no corresponde a un respaldo válido de Control de Gastos.');
  }
  const normalized = normalizeState(parsed);
  saveState(normalized);
  return normalized;
}
