// auth.js — Google Identity Services, validación en backend y sesión offline limitada.

import { actualizarEstado } from './state.js';
import { llamarApi } from './api.js';
import { obtenerIdTokenGuardado, guardarIdToken, borrarIdToken } from './session.js';
import { borrarTodoLocal, guardarMetadato, obtenerMetadato } from './db.js';

export const GIS_CLIENT_ID = '772700311098-mg7am75u87cc7h7e5t25cjnuarb1r77u.apps.googleusercontent.com';

const HORAS_SESION_OFFLINE = 12;

export { obtenerIdTokenGuardado } from './session.js';

function decodificarPayloadJwt(token) {
  try {
    let parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    parte += '='.repeat((4 - (parte.length % 4)) % 4);
    return JSON.parse(decodeURIComponent(atob(parte).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  } catch (_) {
    return null;
  }
}

export function inicializarBotonGoogle(contenedorId, alIniciarSesion, intento = 0) {
  const contenedor = document.getElementById(contenedorId);
  if (GIS_CLIENT_ID.includes('REEMPLAZA_CON_')) {
    if (contenedor) contenedor.textContent = 'Falta configurar el Client ID de Google.';
    return;
  }
  if (!window.google?.accounts) {
    if (intento < 50) {
      setTimeout(() => inicializarBotonGoogle(contenedorId, alIniciarSesion, intento + 1), 200);
    } else if (contenedor) {
      contenedor.textContent = 'No se pudo cargar el acceso con Google. Revisa la conexión y vuelve a abrir la aplicación.';
    }
    return;
  }
  window.google.accounts.id.initialize({
    client_id: GIS_CLIENT_ID,
    callback: async (respuesta) => {
      guardarIdToken(respuesta.credential);
      const sesion = await validarSesionConBackend();
      if (sesion) alIniciarSesion(sesion);
      else {
        borrarIdToken();
        alIniciarSesion(null);
      }
    }
  });
  window.google.accounts.id.renderButton(
    document.getElementById(contenedorId),
    { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es' }
  );
}

export async function validarSesionConBackend() {
  const token = obtenerIdTokenGuardado();
  if (!token) return null;
  const respuesta = await llamarApi('obtenerSesion', {});
  if (!respuesta.ok) return null;

  const payload = decodificarPayloadJwt(token);
  const sesion = respuesta.data;
  actualizarEstado({ sesion, modoOffline: false });
  await guardarMetadato('sesionOffline', {
    sesion,
    validadaEn: Date.now(),
    exp: Number(payload?.exp || 0)
  });
  return sesion;
}

/**
 * Permite abrir la copia local solo durante una ventana corta tras una
 * autenticación exitosa previa. No concede permisos de escritura.
 */
export async function obtenerSesionOfflineValida() {
  const guardada = await obtenerMetadato('sesionOffline');
  if (!guardada?.sesion || !guardada.validadaEn) return null;
  const edadHoras = (Date.now() - Number(guardada.validadaEn)) / 3600000;
  if (edadHoras > HORAS_SESION_OFFLINE) return null;
  if (guardada.exp && Date.now() >= Number(guardada.exp) * 1000) return null;
  actualizarEstado({ sesion: guardada.sesion, modoOffline: true });
  return guardada.sesion;
}

export async function cerrarSesion() {
  borrarIdToken();
  actualizarEstado({ sesion: null, modoOffline: false });
  await borrarTodoLocal();
  window.google?.accounts?.id.disableAutoSelect();
}
