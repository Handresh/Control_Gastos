const DB_NAME = 'control_materiales_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'receipts';

function openMediaDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'boletaId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('No se pudo abrir la base de datos de boletas.'));
  });
}

export async function saveReceiptImage(boletaId, dataUrl, meta = {}) {
  if (!boletaId || !dataUrl) return null;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record = {
      boletaId,
      dataUrl,
      fecha: meta.fecha || '',
      comercio: meta.comercio || '',
      savedAt: new Date().toISOString()
    };
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error || new Error('Error guardando foto de boleta.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getReceiptImage(boletaId) {
  if (!boletaId) return null;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(boletaId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('Error leyendo foto de boleta.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteReceiptImage(boletaId) {
  if (!boletaId) return;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(boletaId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Error eliminando foto de boleta.'));
    tx.oncomplete = () => db.close();
  });
}

export async function cleanupOrphanReceipts(activeBoletaIdsSet) {
  if (!(activeBoletaIdsSet instanceof Set)) return;
  try {
    const db = await openMediaDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = Array.isArray(keysReq.result) ? keysReq.result : [];
        for (const key of keys) {
          if (!activeBoletaIdsSet.has(key)) {
            store.delete(key);
          }
        }
        resolve();
      };
      keysReq.onerror = () => reject(keysReq.error);
      tx.oncomplete = () => db.close();
    });
  } catch (err) {
    console.warn('No se pudo limpiar boletas huérfanas:', err);
  }
}
