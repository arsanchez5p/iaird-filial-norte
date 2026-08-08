// utils.js — funciones auxiliares compartidas por todos los módulos del frontend.
// No contiene datos ni credenciales.

export function debounce(fn, esperaMs) {
  let temporizador;
  return function (...args) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => fn.apply(this, args), esperaMs);
  };
}

export function formatearFecha(fechaISO) {
  if (!fechaISO) return '—';
  const texto = String(fechaISO);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0) : new Date(fechaISO);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-DO', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatearMoneda(monto, moneda = 'RD$') {
  const numero = Number(monto) || 0;
  return moneda + ' ' + numero.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Normaliza un teléfono dominicano a formato E.164 sin el signo +, listo para wa.me */
export function normalizarTelefonoParaWhatsApp(telefono) {
  let digitos = String(telefono || '').replace(/\D/g, '');
  if (digitos.length === 10) digitos = '1' + digitos;
  return digitos;
}

export function esTelefonoValido(telefono) {
  const digitos = String(telefono || '').replace(/\D/g, '');
  return digitos.length === 10 || (digitos.length === 11 && digitos.startsWith('1'));
}

export function esCorreoValido(correo) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(correo || '').trim());
}

/** Escapa texto antes de insertarlo como HTML (defensa adicional en el cliente). */
export function escaparHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto === null || texto === undefined ? '' : String(texto);
  return div.innerHTML;
}

export function claseEstadoMembresia(estado) {
  switch (estado) {
    case 'Activo': return 'estado-activo';
    case 'Próximo a vencer': return 'estado-proximo';
    case 'Inactivo': return 'estado-inactivo';
    default: return 'estado-sininfo';
  }
}

export function elemento(tag, atributos = {}, hijos = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (['disabled', 'checked', 'selected', 'required', 'readOnly'].includes(k)) el[k] = Boolean(v);
    else if (k === 'value') el.value = v;
    else if (v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  (Array.isArray(hijos) ? hijos : [hijos]).forEach(h => {
    if (h === null || h === undefined) return;
    el.appendChild(typeof h === 'string' ? document.createTextNode(h) : h);
  });
  return el;
}

export function mostrarToast(mensaje, tipo = 'info') {
  let contenedor = document.getElementById('toast-contenedor');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = 'toast-contenedor';
    contenedor.style.cssText = 'position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:100;display:flex;flex-direction:column;gap:6px;width:calc(100% - 32px);max-width:420px;';
    document.body.appendChild(contenedor);
  }
  const colores = { info: '#1E6FA8', exito: '#1E8E4E', error: '#C0392B' };
  const toast = document.createElement('div');
  toast.textContent = mensaje;
  toast.style.cssText = `background:${colores[tipo] || colores.info};color:#fff;padding:10px 14px;border-radius:8px;font-size:0.85rem;box-shadow:0 2px 8px rgba(0,0,0,0.2);`;
  contenedor.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}
