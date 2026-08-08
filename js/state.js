// state.js — estado en memoria de la aplicación (nada se guarda en localStorage/sessionStorage
// salvo lo estrictamente necesario para la sesión, gestionado en auth.js).

const estado = {
  sesion: null,           // { correo, nombre, rol }
  enLinea: navigator.onLine,
  ultimaSincronizacion: null,
  catalogos: {},
  filtrosAuditores: {},
  modoOffline: false,
};

const suscriptores = new Set();

export function obtenerEstado() {
  return estado;
}

export function actualizarEstado(cambios) {
  Object.assign(estado, cambios);
  suscriptores.forEach(fn => fn(estado));
}

export function suscribirse(fn) {
  suscriptores.add(fn);
  return () => suscriptores.delete(fn);
}

window.addEventListener('online', () => actualizarEstado({ enLinea: true }));
window.addEventListener('offline', () => actualizarEstado({ enLinea: false }));
