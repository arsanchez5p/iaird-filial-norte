// api.js — único punto de contacto con Google Apps Script.

import { obtenerIdTokenGuardado } from './session.js';

export const URL_API = 'https://script.google.com/macros/s/AKfycbzaoWsDkyf7fDgdTR7CkBppaz15NfwatcaWHqpJY9OKxACRWdnN4FjrZcb9iwwNu0W8pA/exec';
const REINTENTOS_MAXIMOS = 2;
const TIMEOUT_MS = 20000;

export async function llamarApi(action, payload = {}, intento = 0) {
  const idToken = obtenerIdTokenGuardado();
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  try {
    const respuesta = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, idToken, payload }),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'follow',
      signal: controlador.signal
    });
    if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
    return await respuesta.json();
  } catch (error) {
    if (intento < REINTENTOS_MAXIMOS && navigator.onLine) {
      await new Promise(r => setTimeout(r, 700 * (intento + 1)));
      return llamarApi(action, payload, intento + 1);
    }
    return { ok: false, error: { code: 'ERROR_RED', message: 'No se pudo contactar al servidor. Verifica la conexión o la URL del despliegue.' }, timestamp: new Date().toISOString() };
  } finally {
    clearTimeout(temporizador);
  }
}
