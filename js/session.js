// session.js — almacenamiento efímero y control de expiración del ID Token.
// El token NO se guarda en IndexedDB, localStorage ni en el Service Worker.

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

/**
 * Decodifica únicamente el payload del JWT para leer su fecha de expiración.
 * Esto NO valida la firma; la validación de seguridad continúa haciéndose
 * exclusivamente en el backend de Apps Script.
 */
function decodificarPayloadJwtLocal(token) {
  try {
    if (!token || token.split('.').length < 2) return null;
    let parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    parte += '='.repeat((4 - (parte.length % 4)) % 4);
    const json = decodeURIComponent(
      atob(parte)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(json);
  } catch (_) {
    return null;
  }
}

/** Devuelve el instante de expiración del token en milisegundos Unix. */
export function obtenerExpiracionIdToken(token = obtenerIdTokenGuardado()) {
  const payload = decodificarPayloadJwtLocal(token);
  const exp = Number(payload?.exp || 0);
  return exp > 0 ? exp * 1000 : 0;
}

/**
 * Indica si el token ya expiró. El margen opcional sirve para evitar iniciar
 * una operación justo cuando faltan pocos segundos para vencer.
 */
export function idTokenExpirado(margenSegundos = 0, token = obtenerIdTokenGuardado()) {
  if (!token) return true;
  const expiraEn = obtenerExpiracionIdToken(token);
  if (!expiraEn) return true;
  return Date.now() >= expiraEn - Math.max(0, Number(margenSegundos) || 0) * 1000;
}

/** Milisegundos que faltan para que expire el ID Token actual. */
export function milisegundosHastaExpirar(token = obtenerIdTokenGuardado()) {
  const expiraEn = obtenerExpiracionIdToken(token);
  if (!expiraEn) return 0;
  return Math.max(0, expiraEn - Date.now());
}
