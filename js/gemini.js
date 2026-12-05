import { parseLocalizedNumber } from './storage.js';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const RECEIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    tipoDocumento: {
      type: 'STRING',
      enum: ['boleta', 'factura'],
      description: 'Usa "factura" si es Factura o Factura Electrónica (desglosa Neto + IVA 19%); usa "boleta" si es Boleta, Ticket o Recibo con IVA incluido.'
    },
    fecha: {
      type: 'STRING',
      nullable: true,
      description: 'Fecha de compra en formato YYYY-MM-DD si aparece en el documento, o null si no es legible.'
    },
    comercio: {
      type: 'STRING',
      description: 'Nombre de la ferretería, tienda o proveedor.'
    },
    numeroBoleta: {
      type: 'STRING',
      description: 'Número de boleta o folio de factura si aparece, o cadena vacía.'
    },
    descuentoGlobal: {
      type: 'STRING',
      description: 'Porcentaje de descuento global al pie del documento entre 0 y 100 (ej. "10" para 10%, o "0" si no existe). Si aparece en pesos, conviértelo a porcentaje del subtotal.'
    },
    items: {
      type: 'ARRAY',
      description: 'Lista de materiales o productos comprados con su detalle.',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: {
            type: 'STRING',
            description: 'Nombre limpio y claro del material o producto.'
          },
          cantidad: {
            type: 'STRING',
            description: 'Cantidad comprada como texto (ej. "1", "10", "1,5"). Usa coma para decimales.'
          },
          unidad: {
            type: 'STRING',
            description: 'Unidad de medida normalizada: un, kg, g, m, m², m³, L, saco, caja, paquete, rollo, plancha, galón, tira, bolsa.'
          },
          valorUnitario: {
            type: 'STRING',
            description: 'Precio unitario en CLP antes de descuento de línea. En boleta: con IVA incluido. En factura: valor NETO (sin IVA). El punto separa miles, NO decimales.'
          },
          descuento: {
            type: 'STRING',
            description: 'Porcentaje de descuento aplicado a esta línea específica entre 0 y 100 (ej. "30" si dice 30%, o "0" si no tiene). Si aparece en pesos, conviértelo a porcentaje.'
          },
          total: {
            type: 'STRING',
            description: 'Subtotal de la línea en CLP ya descontado el descuento de línea (cantidad × valorUnitario × (1 - descuento/100)). En factura es el subtotal NETO. El punto separa miles, NO decimales.'
          }
        },
        required: ['nombre', 'cantidad', 'unidad', 'valorUnitario', 'descuento', 'total']
      }
    }
  },
  required: ['tipoDocumento', 'comercio', 'numeroBoleta', 'descuentoGlobal', 'items']
};

export function compressImageToBase64(file, maxDimension = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No se seleccionó ninguna imagen.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Data = dataUrl.split(',')[1];
        resolve({
          base64Data,
          mimeType: 'image/jpeg',
          previewUrl: dataUrl
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildGeminiErrorMessage(status, payload) {
  const apiMessage = payload?.error?.message || '';
  if (status === 400 && /api key|key not valid/i.test(apiMessage)) {
    return 'La API Key de Gemini no es válida. Revísala en Ajustes.';
  }
  if (status === 401 || status === 403) {
    return 'Acceso denegado: verifica que tu API Key de Gemini esté activa y sin restricciones inválidas.';
  }
  if (status === 429) {
    return 'Se alcanzó el límite temporal de consultas gratuitas de Gemini. Espera un minuto e inténtalo de nuevo.';
  }
  if (status >= 500) {
    return 'El servicio de Gemini tuvo un error temporal. Inténtalo nuevamente en unos segundos.';
  }
  return apiMessage ? `Error de Gemini (${status}): ${apiMessage}` : `Error de red o API (${status}).`;
}

export async function analyzeReceiptWithGemini(apiKey, base64Data, mimeType = 'image/jpeg') {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Primero debes configurar tu API Key de Gemini en la pestaña Ajustes.');
  }

  const endpoint = `${GEMINI_BASE_URL}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const prompt = [
    'Analiza esta fotografía de una boleta, recibo o factura chilena de materiales de construcción o ferretería.',
    'Primero identifica si el documento es una BOLETA ("boleta") o una FACTURA ("factura"): en Chile las facturas dicen "FACTURA ELECTRÓNICA" y desglosan Neto + IVA 19% + Total al pie.',
    'Extrae el tipoDocumento, comercio, número/folio, fecha de compra (YYYY-MM-DD), descuentoGlobal (si hay un descuento general al pie) y CADA línea de material.',
    'Reglas muy importantes de formato numérico (Pesos Chilenos CLP):',
    '- Los montos están en Pesos Chilenos (CLP). El punto (.) es SIEMPRE separador de miles, NUNCA separador decimal.',
    '- Ejemplo: "$2.000" significa dos mil pesos ("2000"), NUNCA "2". "$15.990" es "15990". "$1.200.000" es "1200000".',
    '- La coma (,) se usa para decimales en cantidades (ej: "1,5" kg o "2,25" m).',
    'Reglas para Factura vs Boleta:',
    '- Si es FACTURA: extrae el valorUnitario, descuento y total de cada ítem en valor NETO (sin IVA), tal como aparecen en las columnas de detalle de la factura. No sumes el 19% en cada ítem (la app calculará el IVA 19% aparte).',
    '- Si es BOLETA: usa los precios finales con IVA incluido tal como figuran en la boleta.',
    'Reglas para Descuentos (siempre en PORCENTAJE 0-100):',
    '- Si un ítem tiene un descuento en su línea (ej. columna % Desc. = "30" o "30%"), pon el porcentaje numérico en "descuento" (ej. "30") y asegúrate de que "total" sea el subtotal ya descontado de esa línea.',
    '- Si el descuento de una línea figura en pesos (ej. -$1.500), conviértelo al porcentaje correspondiente (descuento / (cantidad × valorUnitario) × 100).',
    '- Si hay un descuento global al final del documento, pon el porcentaje en "descuentoGlobal" (ej. "10") y NO lo repitas en los ítems.',
    '- Si no hay descuento, devuelve "0".',
    'Otras reglas:',
    '1. Si la cantidad no aparece explícita, asume "1".',
    '2. Normaliza la unidad de medida a una forma corta estándar cuando aplique: un, kg, g, m, m², m³, L, saco, caja, paquete, rollo, plancha, galón, tira, bolsa.',
    '3. No incluyas líneas de SUBTOTAL, DESCUENTO, MONTO NETO, IVA, TOTAL A PAGAR, VUELTO o MEDIO DE PAGO como si fueran materiales.',
    '4. Limpia códigos internos innecesarios del nombre del material manteniendo las medidas o especificaciones útiles (ej. "Cemento 25kg", "Tubo PVC 110mm").'
  ].join('\n');

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: RECEIPT_SCHEMA
        }
      })
    });
  } catch (networkErr) {
    throw new Error('No hay conexión a internet o no se pudo contactar a Gemini API.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_) {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(buildGeminiErrorMessage(response.status, payload));
  }

  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini no pudo extraer texto de la imagen. Intenta con una foto más nítida y con buena luz.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error('La respuesta de la IA no tuvo el formato esperado. Intenta fotografiar la boleta nuevamente.');
  }

  const tipoDocumento = parsed.tipoDocumento === 'factura' ? 'factura' : 'boleta';
  const parsedDescGlobal = parseLocalizedNumber(parsed.descuentoGlobal, { isMoney: false });
  const descuentoGlobal = Number.isFinite(parsedDescGlobal) && parsedDescGlobal > 0
    ? Math.min(100, Math.round(parsedDescGlobal * 100) / 100)
    : 0;

  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const cleanItems = items
    .filter((it) => it && typeof it.nombre === 'string' && it.nombre.trim().length > 0)
    .map((it) => {
      let cantidad = parseLocalizedNumber(it.cantidad, { isMoney: false });
      if (!Number.isFinite(cantidad) || cantidad <= 0) cantidad = 1;

      let valorUnitario = parseLocalizedNumber(it.valorUnitario, { isMoney: true });
      let subtotal = parseLocalizedNumber(it.total, { isMoney: true });

      const parsedDesc = parseLocalizedNumber(it.descuento, { isMoney: false });
      let descuento = Number.isFinite(parsedDesc) && parsedDesc > 0 ? parsedDesc : 0;

      // Resguardo: si vino un monto en pesos (>100) en lugar de porcentaje, convertir a %
      const bruto = Number.isFinite(valorUnitario) ? cantidad * valorUnitario : 0;
      if (descuento > 100 && bruto > 0) {
        descuento = (descuento / bruto) * 100;
      }
      descuento = Math.min(100, Math.max(0, Math.round(descuento * 100) / 100));

      if (!Number.isFinite(subtotal) && Number.isFinite(valorUnitario)) {
        subtotal = Math.max(0, Math.round(cantidad * valorUnitario * (1 - descuento / 100)));
      } else if (!Number.isFinite(valorUnitario) && Number.isFinite(subtotal)) {
        const factor = 1 - descuento / 100;
        valorUnitario = factor > 0
          ? Math.round((subtotal / (cantidad * factor)) * 100) / 100
          : 0;
      } else if (!Number.isFinite(subtotal) && !Number.isFinite(valorUnitario)) {
        subtotal = 0;
        valorUnitario = 0;
      } else if (subtotal === 0 && valorUnitario > 0) {
        subtotal = Math.max(0, Math.round(cantidad * valorUnitario * (1 - descuento / 100)));
      }

      return {
        nombre: it.nombre.trim(),
        cantidad,
        unidad: typeof it.unidad === 'string' && it.unidad.trim() ? it.unidad.trim() : 'un',
        valorUnitario,
        descuento,
        subtotal
      };
    });

  if (cleanItems.length === 0) {
    throw new Error('No se detectaron ítems de materiales en el documento. Puedes agregarlos manualmente o tomar otra foto más cerca.');
  }

  const validDate = typeof parsed.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.fecha)
    ? parsed.fecha
    : null;

  return {
    tipoDocumento,
    fecha: validDate,
    comercio: typeof parsed.comercio === 'string' ? parsed.comercio.trim() : '',
    numeroBoleta: typeof parsed.numeroBoleta === 'string' ? parsed.numeroBoleta.trim() : '',
    descuentoGlobal,
    items: cleanItems
  };
}

const TRANSFER_SCHEMA = {
  type: 'OBJECT',
  properties: {
    monto: {
      type: 'STRING',
      description: 'Monto transferido en pesos chilenos como texto (ej. "150.000" o "150000"). El punto separa miles, NO decimales.'
    },
    fecha: {
      type: 'STRING',
      nullable: true,
      description: 'Fecha de la transferencia en formato YYYY-MM-DD si aparece, o null.'
    },
    banco: {
      type: 'STRING',
      description: 'Nombre del banco o plataforma de origen/destino si aparece (ej. BancoEstado, Santander, Mach, Tenpo), o cadena vacía.'
    },
    remitente: {
      type: 'STRING',
      description: 'Nombre de quien realiza la transferencia si aparece, o cadena vacía.'
    },
    numeroOperacion: {
      type: 'STRING',
      description: 'Número de operación o comprobante si aparece, o cadena vacía.'
    }
  },
  required: ['monto', 'banco', 'remitente', 'numeroOperacion']
};

export async function analyzeTransferReceiptWithGemini(apiKey, base64Data, mimeType = 'image/jpeg') {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Primero debes configurar tu API Key de Gemini en la pestaña Ajustes.');
  }

  const endpoint = `${GEMINI_BASE_URL}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const prompt = [
    'Analiza esta imagen de un comprobante de transferencia bancaria o pago electrónico en Chile (CLP).',
    'Extrae el monto transferido, la fecha (YYYY-MM-DD), el banco o aplicación, el nombre del remitente (si aparece) y el número de operación.',
    'Reglas muy importantes de formato numérico (Pesos Chilenos CLP):',
    '- El monto está en Pesos Chilenos (CLP). El punto (.) es SIEMPRE separador de miles, NUNCA separador decimal.',
    '- Ejemplo: "$150.000" significa ciento cincuenta mil pesos ("150000"), "$2.000" es dos mil ("2000"), NUNCA lo devuelvas como "150" ni "2".',
    '- No confundas el número de operación, código de transacción, RUT ni número de cuenta con el monto transferido.',
    '- Si aparece una fecha y hora, extrae solo la fecha en formato YYYY-MM-DD.'
  ].join('\n');

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: TRANSFER_SCHEMA
        }
      })
    });
  } catch (_) {
    throw new Error('No hay conexión a internet o no se pudo contactar a Gemini API.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_) {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(buildGeminiErrorMessage(response.status, payload));
  }

  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini no pudo leer el comprobante. Intenta con una imagen más nítida.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (_) {
    throw new Error('La respuesta de la IA no tuvo el formato esperado. Intenta subir el comprobante nuevamente.');
  }

  const monto = parseLocalizedNumber(parsed.monto, { isMoney: true });
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new Error('No se pudo identificar el monto transferido en la imagen. Puedes intentar con otra foto o ingresarlo manualmente.');
  }

  const validDate = typeof parsed.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.fecha)
    ? parsed.fecha
    : null;

  return {
    monto,
    fecha: validDate,
    banco: typeof parsed.banco === 'string' ? parsed.banco.trim() : '',
    remitente: typeof parsed.remitente === 'string' ? parsed.remitente.trim() : '',
    numeroOperacion: typeof parsed.numeroOperacion === 'string' ? parsed.numeroOperacion.trim() : ''
  };
}

export async function testGeminiApiKey(apiKey) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Ingresa una API Key primero.');
  }

  const endpoint = `${GEMINI_BASE_URL}/${GEMINI_MODEL}?key=${encodeURIComponent(cleanKey)}`;
  let response;
  try {
    response = await fetch(endpoint, { method: 'GET' });
  } catch (_) {
    throw new Error('Sin conexión a internet para verificar la API Key.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_) {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(buildGeminiErrorMessage(response.status, payload));
  }

  return true;
}
