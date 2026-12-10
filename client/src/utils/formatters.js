export const getLocalDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getTareByTipo = (tipo) => {
  switch (tipo) {
    case 'vasqueta_5_6k':
      return 0.630;
    case 'balde_4k':
      return 0.190;
    case 'balde_8k':
      return 0.270;
    default:
      return 0.0;
  }
};

export const normalizeWeight = (val) => {
  if (val === undefined || val === null || val === '') return 0;
  let num = typeof val === 'string' ? parseFloat(val.replace(',', '.')) : Number(val);
  if (isNaN(num)) return 0;
  if (num >= 100) {
    num = num / 1000;
  }
  return Number(num.toFixed(3));
};

export const calculateNetWeight = (rawInput, tipo, discountTare = true, explicitCount = 0) => {
  if (rawInput === undefined || rawInput === null || rawInput === '') {
    return { gross: 0, tare: 0, net: 0, count: 0 };
  }
  const tarePerUnit = discountTare ? getTareByTipo(tipo) : 0;
  const rawStr = String(rawInput).trim();
  const parts = rawStr.split(/[+\s;]+/).filter(p => p.trim() !== '');

  if (parts.length === 0) {
    return { gross: 0, tare: 0, net: 0, count: 0 };
  }

  let totalGross = 0;
  let totalNet = 0;
  let count = 0;

  for (const part of parts) {
    const num = normalizeWeight(part);
    if (num > 0) {
      count++;
      totalGross += num;
      const unitNet = Math.max(0, num - tarePerUnit);
      totalNet += unitNet;
    }
  }

  if (explicitCount > 0) {
    const totalTare = discountTare ? explicitCount * tarePerUnit : 0;
    return {
      gross: Number(totalGross.toFixed(3)),
      tare: Number(totalTare.toFixed(3)),
      net: Number(Math.max(0, totalGross - totalTare).toFixed(3)),
      count: explicitCount
    };
  }

  return {
    gross: Number(totalGross.toFixed(3)),
    tare: Number((count * tarePerUnit).toFixed(3)),
    net: Number(totalNet.toFixed(3)),
    count
  };
};

/**
 * Calcula peso bruto, tara acumulada y peso neto para múltiples envases individuales
 * (ej: 1 sabor dividido en 2 o más vasquetas/baldes).
 * Descuenta la tara de cada envase cuyo peso bruto haya sido cargado (> 0).
 */
export const calculateMultiContainerNetWeight = (weights, tipo) => {
  const arr = Array.isArray(weights) ? weights : [];
  const tarePerUnit = getTareByTipo(tipo);
  let gross = 0;
  let tare = 0;
  let net = 0;
  let filledCount = 0;
  let hasEmpty = false;

  const perContainer = arr.map(w => {
    const rawStr = w === undefined || w === null ? '' : String(w).trim();
    if (rawStr === '') {
      hasEmpty = true;
      return { gross: 0, tare: 0, net: 0, filled: false };
    }
    const norm = normalizeWeight(rawStr);
    if (norm <= 0) {
      hasEmpty = true;
      return { gross: 0, tare: 0, net: 0, filled: false };
    }
    const itemNet = Number(Math.max(0, norm - tarePerUnit).toFixed(3));
    gross += norm;
    tare += tarePerUnit;
    net += itemNet;
    filledCount += 1;
    return { gross: norm, tare: tarePerUnit, net: itemNet, filled: true };
  });

  return {
    gross: Number(gross.toFixed(3)),
    tare: Number(tare.toFixed(3)),
    net: Number(net.toFixed(3)),
    tarePerUnit,
    filledCount,
    totalCount: arr.length,
    hasEmpty,
    perContainer
  };
};

export const getContainerPluralLabel = (tipo) => {
  if (tipo === 'vasqueta_5_6k') return 'vasquetas';
  if (tipo === 'balde_4k') return 'baldes 5L';
  if (tipo === 'balde_8k') return 'baldes 10L';
  return 'envases';
};

/**
 * Determina si un producto es fruta o verdura.
 * En Biscui, las frutas y verduras en stock de sucursales se gestionan por UNIDAD (no por peso).
 * Nota: Los sabores de helado (ej. Frutilla al agua) pertenecen a la categoría 'helados' y se pesan en kg.
 */
export const isFrutaVerdura = (p) => {
  if (!p) return false;
  const cat = (p.categoria || '').toLowerCase();
  const name = (p.nombre || p.producto_nombre || '').toLowerCase();
  if (cat === 'helados') return false; // Los helados siempre son por peso
  return cat.includes('fruta') || cat.includes('verdura') || name.includes('fruta') || name.includes('verdura');
};

/**
 * Determina si un producto se mide en peso (kg) o en unidades (u).
 * - Helados y productos con unidad_medida='peso' se pesan en kg.
 * - Frutas y verduras en sucursales se miden SIEMPRE por unidad ('u').
 */
export const isWeightProduct = (p) => {
  if (!p) return false;
  if (isFrutaVerdura(p)) return false;
  return p.unidad_medida === 'peso' || p.categoria === 'helados';
};

export const formatQuantity = (cantidad, p) => {
  if (cantidad === undefined || cantidad === null) return '-';
  if (!p) return `${cantidad}`;
  if (isWeightProduct(p)) {
    const num = typeof cantidad === 'string' ? parseFloat(cantidad.replace(',', '.')) : Number(cantidad);
    const kg = isNaN(num) ? 0 : num;
    return `${kg.toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;
  }
  const num = typeof cantidad === 'string' ? parseFloat(cantidad.replace(',', '.')) : Number(cantidad);
  return `${Number.isInteger(num) ? num : (isNaN(num) ? cantidad : num.toFixed(2))} u`;
};

export const formatQuantityShort = (cantidad, p) => {
  if (cantidad === undefined || cantidad === null) return '-';
  if (!p) return `${cantidad}`;
  if (isWeightProduct(p)) {
    const num = typeof cantidad === 'string' ? parseFloat(cantidad.replace(',', '.')) : Number(cantidad);
    const kg = isNaN(num) ? 0 : num;
    return `${kg.toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;
  }
  const num = typeof cantidad === 'string' ? parseFloat(cantidad.replace(',', '.')) : Number(cantidad);
  return `${Number.isInteger(num) ? num : (isNaN(num) ? cantidad : num.toFixed(2))} u`;
};

export const formatTipo = (tipo) => {
  if (!tipo) return '';
  if (tipo === 'vasqueta_5_6k') return 'Vasqueta';
  if (tipo === 'balde_4k') return 'Balde 5L';
  if (tipo === 'balde_8k') return 'Balde 10L';
  return String(tipo).replace(/_/g, ' ');
};

export const getBadgeClass = (state) => {
  return `badge badge-${state}`;
};

export const translateState = (state) => {
  const trans = {
    solicitado: 'Solicitado',
    preparado: 'Preparado',
    en_transito: 'En viaje',
    entregado: 'Entregado OK',
    cancelado: 'Cancelado'
  };
  return trans[state] || state;
};

export const formatDate = (dateString) => {
  if (!dateString) return '-';
  let ds = String(dateString).trim();
  // Si es solo fecha sin hora (YYYY-MM-DD), evitar corrimiento por zona horaria
  if (/^\d{4}-\d{2}-\d{2}$/.test(ds)) {
    const [y, m, day] = ds.split('-');
    return `${day}/${m}/${y}`;
  }
  // Si el string no especifica zona horaria (Z, +00, +00:00, -03, -03:00), asumir UTC de Postgres
  if (!/([zZ]|[+-]\d{2}(:?\d{2})?)$/.test(ds)) {
    if (!ds.includes('T')) {
      ds = ds.replace(' ', 'T');
    }
    ds += 'Z';
  }
  const d = new Date(ds);
  if (isNaN(d.getTime())) return '-';
  const datePart = d.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
  const timePart = d.toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return `${datePart} ${timePart}`;
};

export const getCategoryEmoji = (id) => {
  if (id === 'helados') return '🍧';
  if (id === 'pasteleria_helada') return '🍦';
  if (id === 'pasteleria') return '🍰';
  if (id === 'sembrados') return '🌾';
  if (id === 'termicos') return '📦';
  if (id === 'sin_tacc') return '🌱';
  if (id === 'otros') return '✨';
  return '🏷️';
};