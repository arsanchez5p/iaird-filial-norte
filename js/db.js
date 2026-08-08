// db.js — envoltorio de IndexedDB. Guarda solo lo necesario para consulta offline:
// auditores, membresías, catálogos y una cola de gestiones pendientes de sincronizar.
// Nunca guarda tokens ni contraseñas.

const NOMBRE_BD = 'iaird_filial_norte';
const VERSION_BD = 1;

function abrirBD() {
  return new Promise((resolve, reject) => {
    const solicitud = indexedDB.open(NOMBRE_BD, VERSION_BD);
    solicitud.onupgradeneeded = (evento) => {
      const db = evento.target.result;
      if (!db.objectStoreNames.contains('auditores')) db.createObjectStore('auditores', { keyPath: 'ID_Auditor' });
      if (!db.objectStoreNames.contains('membresias')) db.createObjectStore('membresias', { keyPath: 'ID_Auditor' });
      if (!db.objectStoreNames.contains('catalogos')) db.createObjectStore('catalogos', { keyPath: 'clave' });
      if (!db.objectStoreNames.contains('metadatos')) db.createObjectStore('metadatos', { keyPath: 'clave' });
      if (!db.objectStoreNames.contains('cola_gestiones')) db.createObjectStore('cola_gestiones', { keyPath: 'idLocal', autoIncrement: true });
    };
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error);
  });
}

async function conTransaccion(nombreAlmacen, modo, callback) {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(nombreAlmacen, modo);
    const almacen = tx.objectStore(nombreAlmacen);
    const resultado = callback(almacen);
    tx.oncomplete = () => resolve(resultado);
    tx.onerror = () => reject(tx.error);
  });
}


export async function reemplazarAuditoresLocal(auditores) {
  const db = await abrirBD();
  const tx = db.transaction('auditores', 'readwrite');
  const almacen = tx.objectStore('auditores');
  almacen.clear();
  (auditores || []).forEach(a => almacen.put(a));
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function reemplazarMembresiasLocal(membresias) {
  const db = await abrirBD();
  const tx = db.transaction('membresias', 'readwrite');
  const almacen = tx.objectStore('membresias');
  almacen.clear();
  (membresias || []).forEach(m => almacen.put(m));
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function guardarAuditoresLocal(auditores) {
  const db = await abrirBD();
  const tx = db.transaction('auditores', 'readwrite');
  const almacen = tx.objectStore('auditores');
  auditores.forEach(a => almacen.put(a));
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function guardarMembresiasLocal(membresias) {
  const db = await abrirBD();
  const tx = db.transaction('membresias', 'readwrite');
  const almacen = tx.objectStore('membresias');
  membresias.forEach(m => almacen.put(m));
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function obtenerAuditoresLocal() {
  return conTransaccion('auditores', 'readonly', (almacen) => {
    return new Promise((resolve, reject) => {
      const req = almacen.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }).then(p => p);
}

export async function obtenerMembresiasLocal() {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('membresias', 'readonly');
    const req = tx.objectStore('membresias').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function guardarCatalogosLocal(catalogos) {
  const db = await abrirBD();
  const tx = db.transaction('catalogos', 'readwrite');
  tx.objectStore('catalogos').put({ clave: 'catalogos', valor: catalogos });
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function obtenerCatalogosLocal() {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('catalogos', 'readonly');
    const req = tx.objectStore('catalogos').get('catalogos');
    req.onsuccess = () => resolve(req.result ? req.result.valor : {});
    req.onerror = () => reject(req.error);
  });
}

export async function guardarMetadato(clave, valor) {
  const db = await abrirBD();
  const tx = db.transaction('metadatos', 'readwrite');
  tx.objectStore('metadatos').put({ clave, valor });
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function obtenerMetadato(clave) {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('metadatos', 'readonly');
    const req = tx.objectStore('metadatos').get(clave);
    req.onsuccess = () => resolve(req.result ? req.result.valor : null);
    req.onerror = () => reject(req.error);
  });
}

/** Cola de gestiones (comunicaciones) creadas sin conexión, pendientes de sincronizar. */
export async function agregarGestionPendiente(gestion) {
  const db = await abrirBD();
  const tx = db.transaction('cola_gestiones', 'readwrite');
  tx.objectStore('cola_gestiones').add(gestion);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

export async function obtenerGestionesPendientes() {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cola_gestiones', 'readonly');
    const req = tx.objectStore('cola_gestiones').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function limpiarGestionPendiente(idLocal) {
  const db = await abrirBD();
  const tx = db.transaction('cola_gestiones', 'readwrite');
  tx.objectStore('cola_gestiones').delete(idLocal);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}

/** Borra toda la información local del dispositivo (botón de seguridad / cierre de sesión). */
export async function borrarTodoLocal() {
  const db = await abrirBD();
  const nombres = ['auditores', 'membresias', 'catalogos', 'metadatos', 'cola_gestiones'];
  const tx = db.transaction(nombres, 'readwrite');
  nombres.forEach(n => tx.objectStore(n).clear());
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}
