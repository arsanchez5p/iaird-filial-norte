// session.js — almacenamiento efímero del ID Token en la pestaña actual.
// El token no se guarda en IndexedDB, localStorage ni en el Service Worker.

const CLAVE_TOKEN_SESSION = 'iaird_id_token';

export function obtenerIdTokenGuardado() {
  return sessionStorage.getItem(CLAVE_TOKEN_SESSION);
}

export function guardarIdToken(token) {
  sessionStorage.setItem(CLAVE_TOKEN_SESSION, token);
}

export function borrarIdToken() {
  sessionStorage.removeItem(CLAVE_TOKEN_SESSION);
}
