// comunicaciones.js — preparación de mensajes (WhatsApp/correo) y registro de gestiones.
// Nunca envía nada automáticamente: solo abre el cliente de WhatsApp/correo con el mensaje listo.

import { llamarApi } from './api.js';
import { elemento, normalizarTelefonoParaWhatsApp, mostrarToast } from './utils.js';
import { indicadorCargando, avisoError, estadoVacio, campoFormulario, botonesModal, abrirModal } from './components.js';
import { obtenerEstado } from './state.js';

const MOTIVOS_MENSAJE = {
  'Renovación de membresía': (nombre) => `Hola ${nombre}, le saludamos del IAIRD Filial Norte. Le recordamos que su membresía requiere renovación. ¿Podría confirmarnos si desea continuar con el proceso?`,
  'Actualización de datos': (nombre) => `Hola ${nombre}, del IAIRD Filial Norte le escribimos para actualizar su información en nuestra base de datos de auditores. ¿Podría confirmarnos si sus datos siguen vigentes?`,
  'Invitación a evento': (nombre) => `Hola ${nombre}, le invitamos de parte del IAIRD Filial Norte a nuestro próximo evento. Le compartiremos los detalles a la brevedad.`,
  'Recordatorio de pago': (nombre) => `Hola ${nombre}, le recordamos desde el IAIRD Filial Norte que tiene un pago pendiente relacionado con su membresía. Quedamos atentos.`
};

/** Abre WhatsApp Web/App con un mensaje preparado, verificando primero la autorización. */
export function abrirWhatsAppParaAuditor(auditor) {
  if (auditor.Autoriza_Comunicaciones !== 'Sí') {
    mostrarToast('Este auditor no autorizó recibir comunicaciones.', 'error');
    return;
  }
  if (!auditor.Telefono) {
    mostrarToast('Este auditor no tiene teléfono registrado.', 'error');
    return;
  }
  const numero = normalizarTelefonoParaWhatsApp(auditor.Telefono);
  const mensaje = MOTIVOS_MENSAJE['Actualización de datos'](primerNombre(auditor.Nombre_Completo));
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`, '_blank');
}

/** Abre el cliente de correo con asunto y cuerpo preparados. */
export function prepararCorreoParaAuditor(auditor) {
  if (auditor.Autoriza_Comunicaciones !== 'Sí') {
    mostrarToast('Este auditor no autorizó recibir comunicaciones.', 'error');
    return;
  }
  if (!auditor.Correo) {
    mostrarToast('Este auditor no tiene correo registrado.', 'error');
    return;
  }
  const asunto = 'IAIRD Filial Norte — Seguimiento';
  const cuerpo = MOTIVOS_MENSAJE['Actualización de datos'](primerNombre(auditor.Nombre_Completo));
  window.location.href = `mailto:${auditor.Correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}

function primerNombre(nombreCompleto) {
  return String(nombreCompleto || '').trim().split(' ')[0] || 'estimado(a) colega';
}

/** Vista principal del módulo: historial + formulario para registrar una nueva gestión. */
export async function render(contenedor, parametros) {
  const idAuditorPreseleccionado = parametros?.id || '';
  if (!navigator.onLine) {
    contenedor.appendChild(avisoError('Las comunicaciones requieren conexión para proteger la trazabilidad.'));
    return;
  }

  contenedor.appendChild(elemento('button', { class: 'principal', onclick: () => abrirFormularioGestion(idAuditorPreseleccionado, recargar) }, '+ Registrar gestión'));

  const listaEl = elemento('div', { id: 'lista-comunicaciones', style: 'margin-top:14px;' });
  contenedor.appendChild(listaEl);

  await recargar();

  async function recargar() {
    listaEl.innerHTML = '';
    listaEl.appendChild(indicadorCargando('Cargando comunicaciones…'));
    const respuesta = await llamarApi('listarComunicaciones', idAuditorPreseleccionado ? { idAuditor: idAuditorPreseleccionado } : {});
    listaEl.innerHTML = '';

    if (!respuesta.ok) {
      listaEl.appendChild(avisoError(respuesta.error?.message || 'Error al cargar comunicaciones.'));
      return;
    }
    const registros = respuesta.data;
    if (registros.length === 0) {
      listaEl.appendChild(estadoVacio('💬', 'Sin comunicaciones registradas todavía.'));
      return;
    }
    registros.forEach(c => listaEl.appendChild(
      elemento('div', { class: 'tarjeta-auditor' }, [
        elemento('div', { class: 'info' }, [
          elemento('h3', {}, c.Motivo),
          elemento('p', {}, `${c.Canal} · ${c.Estado} · ${c.Fecha_Programada || ''}`)
        ])
      ])
    ));
  }
}

function abrirFormularioGestion(idAuditorInicial, alGuardar) {
  const rol = obtenerEstado().sesion?.rol;
  if (rol !== 'Gestión' && rol !== 'Administrador') {
    mostrarToast('Tu rol no tiene permiso para registrar gestiones.', 'error');
    return;
  }

  const inputAuditor = document.createElement('input');
  inputAuditor.value = idAuditorInicial;
  inputAuditor.placeholder = 'ID_Auditor (ej. AUD-0001)';

  const selectMotivo = document.createElement('select');
  Object.keys(MOTIVOS_MENSAJE).forEach(m => selectMotivo.appendChild(elemento('option', { value: m }, m)));

  const selectCanal = document.createElement('select');
  ['WhatsApp', 'Correo electrónico', 'Llamada'].forEach(c => selectCanal.appendChild(elemento('option', { value: c }, c)));

  const selectEstado = document.createElement('select');
  ['Pendiente', 'Preparado', 'Enviado', 'Respondido', 'Sin respuesta', 'Número incorrecto', 'Correo rechazado', 'No autorizado', 'Cancelado']
    .forEach(e => selectEstado.appendChild(elemento('option', { value: e }, e)));

  const textareaMensaje = document.createElement('textarea');
  textareaMensaje.rows = 3;
  textareaMensaje.value = MOTIVOS_MENSAJE[selectMotivo.value]('estimado(a) colega');
  selectMotivo.addEventListener('change', () => {
    textareaMensaje.value = MOTIVOS_MENSAJE[selectMotivo.value]('estimado(a) colega');
  });

  const contenido = elemento('div', {}, [
    campoFormulario('ID del auditor', inputAuditor),
    campoFormulario('Motivo', selectMotivo),
    campoFormulario('Canal', selectCanal),
    campoFormulario('Estado', selectEstado),
    campoFormulario('Mensaje', textareaMensaje),
    elemento('div', { id: 'error-gestion' })
  ]);

  const cerrar = abrirModal('Registrar gestión', contenido);
  contenido.appendChild(botonesModal(cerrar, async () => {
    const respuesta = await llamarApi('registrarComunicacion', {
      idAuditor: inputAuditor.value.trim(),
      motivo: selectMotivo.value,
      canal: selectCanal.value,
      estado: selectEstado.value,
      mensaje: textareaMensaje.value
    });
    if (respuesta.ok) {
      mostrarToast('Gestión registrada.', 'exito');
      cerrar();
      alGuardar();
    } else {
      document.getElementById('error-gestion').textContent = respuesta.error?.message || 'Error al guardar.';
    }
  }));
}
