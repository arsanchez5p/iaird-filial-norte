// components.js — piezas de interfaz reutilizables entre módulos.

import { elemento, claseEstadoMembresia } from './utils.js';

export function tarjetaIndicador(valor, etiqueta) {
  return elemento('div', { class: 'tarjeta' }, [
    elemento('div', { class: 'valor' }, String(valor)),
    elemento('div', { class: 'etiqueta' }, etiqueta)
  ]);
}

export function etiquetaEstadoMembresia(estado) {
  return elemento('span', { class: 'etiqueta-estado ' + claseEstadoMembresia(estado) }, estado || 'Sin información');
}

export function indicadorCargando(texto = 'Cargando…') {
  return elemento('div', { class: 'cargando' }, [
    elemento('div', { class: 'spinner' }),
    elemento('span', {}, texto)
  ]);
}

export function estadoVacio(icono, texto) {
  return elemento('div', { class: 'estado-vacio' }, [
    elemento('div', { class: 'icono' }, icono),
    elemento('p', {}, texto)
  ]);
}

export function avisoError(mensaje) {
  return elemento('div', { class: 'aviso-error' }, mensaje);
}

/** Muestra un modal genérico. Devuelve una función para cerrarlo. */
export function abrirModal(tituloTexto, contenidoEl) {
  const overlay = elemento('div', { class: 'overlay-modal', onclick: (e) => { if (e.target === overlay) cerrar(); } });
  const modal = elemento('div', { class: 'modal' }, [
    elemento('h2', {}, tituloTexto),
    contenidoEl
  ]);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  function cerrar() { overlay.remove(); }
  return cerrar;
}

export function campoFormulario(etiquetaTexto, inputEl) {
  return elemento('div', { class: 'fila-formulario' }, [
    elemento('label', {}, etiquetaTexto),
    inputEl
  ]);
}

export function botonesModal(onCancelar, onConfirmar, textoConfirmar = 'Guardar') {
  return elemento('div', { class: 'acciones-modal' }, [
    elemento('button', { class: 'secundario-claro', onclick: onCancelar }, 'Cancelar'),
    elemento('button', { class: 'principal', onclick: onConfirmar }, textoConfirmar)
  ]);
}
