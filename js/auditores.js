// auditores.js — directorio, filtros, ficha y edición según rol, con consulta offline.

import { llamarApi } from './api.js';
import { elemento, debounce, mostrarToast } from './utils.js';
import { indicadorCargando, avisoError, estadoVacio, etiquetaEstadoMembresia, abrirModal, campoFormulario, botonesModal } from './components.js';
import { obtenerEstado } from './state.js';
import { navegarA } from './router.js';
import { obtenerAuditoresLocal, obtenerMembresiasLocal } from './db.js';
import { abrirWhatsAppParaAuditor, prepararCorreoParaAuditor } from './comunicaciones.js';

let filtrosActuales = {};
let paginaActual = 1;

export async function render(contenedor, parametros) {
  if (parametros?.id) return renderFicha(contenedor, parametros.id);
  return renderDirectorio(contenedor);
}

async function obtenerListado(payload) {
  if (navigator.onLine) {
    const respuesta = await llamarApi('listarAuditores', payload);
    if (respuesta.ok) return respuesta;
  }
  const [auditores, membresias] = await Promise.all([obtenerAuditoresLocal(), obtenerMembresiasLocal()]);
  const mem = Object.fromEntries(membresias.map(m => [m.ID_Auditor, m]));
  const q = String(payload.q || '').toLowerCase();
  const filtrados = auditores.filter(a => {
    if (payload.provincia && a.Provincia !== payload.provincia) return false;
    if (payload.sector && a.Sector !== payload.sector) return false;
    if (payload.certificacion && !String(a.Certificaciones || '').includes(payload.certificacion)) return false;
    const estado = mem[a.ID_Auditor]?.Estado_Calculado || 'Sin información';
    if (payload.estadoMembresia && estado !== payload.estadoMembresia) return false;
    if (q && ![a.Nombre_Completo, a.Empresa, a.Cargo, a.Correo].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const porPagina = Number(payload.porPagina) || 20;
  const inicio = ((Number(payload.pagina) || 1) - 1) * porPagina;
  return { ok: true, data: { total: filtrados.length, porPagina, resultados: filtrados.slice(inicio, inicio + porPagina).map(a => ({
    idAuditor: a.ID_Auditor, nombre: a.Nombre_Completo, empresa: a.Empresa, cargo: a.Cargo,
    provincia: a.Provincia, sector: a.Sector, certificaciones: a.Certificaciones,
    estadoMembresia: mem[a.ID_Auditor]?.Estado_Calculado || 'Sin información'
  })) } };
}

async function renderDirectorio(contenedor) {
  const catalogos = obtenerEstado().catalogos || {};
  const barraBusqueda = elemento('div', { class: 'barra-busqueda' }, [
    elemento('input', { type: 'search', placeholder: 'Buscar por nombre, empresa, cargo o correo…', oninput: debounce(e => { filtrosActuales.q = e.target.value; paginaActual = 1; recargar(); }, 350) })
  ]);
  const panelFiltros = elemento('div', { class: 'panel-filtros' }, [
    crearSelect('provincia', 'Provincia', catalogos.Provincias),
    crearSelect('sector', 'Sector', catalogos.Sectores),
    crearSelect('certificacion', 'Certificación', catalogos.Certificaciones),
    crearSelect('estadoMembresia', 'Estado de membresía', ['Activo','Próximo a vencer','Inactivo','Sin información'])
  ]);
  const contador = elemento('span', { class: 'contador-resultados' });
  const lista = elemento('div', { class: 'lista-auditores' });
  const paginacion = elemento('div', { style: 'display:flex;justify-content:center;gap:8px;margin-top:14px;' });
  contenedor.append(barraBusqueda, panelFiltros, elemento('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, [
    contador, elemento('button', { class: 'secundario-claro', onclick: limpiar }, 'Limpiar filtros')
  ]), lista, paginacion);
  await recargar();

  function crearSelect(campo, etiqueta, opciones = []) {
    return elemento('select', { onchange: e => { filtrosActuales[campo] = e.target.value; paginaActual = 1; recargar(); } }, [
      elemento('option', { value: '' }, etiqueta), ...(opciones || []).map(op => elemento('option', { value: op }, op))
    ]);
  }
  function limpiar() { filtrosActuales = {}; paginaActual = 1; contenedor.querySelectorAll('input,select').forEach(e => e.value = ''); recargar(); }
  async function recargar() {
    lista.replaceChildren(indicadorCargando('Buscando…'));
    const r = await obtenerListado({ ...filtrosActuales, pagina: paginaActual, porPagina: 20 });
    lista.innerHTML = ''; paginacion.innerHTML = '';
    if (!r.ok) return lista.appendChild(avisoError(r.error?.message || 'No se pudo cargar el directorio.'));
    contador.textContent = `${r.data.total} ${r.data.total === 1 ? 'resultado' : 'resultados'}`;
    if (!r.data.resultados.length) return lista.appendChild(estadoVacio('🔍', 'No se encontraron auditores.'));
    r.data.resultados.forEach(a => lista.appendChild(tarjetaAuditor(a)));
    const paginas = Math.ceil(r.data.total / r.data.porPagina);
    if (paginas > 1) {
      paginacion.append(
        elemento('button', { class: 'secundario-claro', disabled: paginaActual <= 1, onclick: () => { paginaActual--; recargar(); } }, '← Anterior'),
        elemento('span', { class: 'texto-pequeno' }, `Página ${paginaActual} de ${paginas}`),
        elemento('button', { class: 'secundario-claro', disabled: paginaActual >= paginas, onclick: () => { paginaActual++; recargar(); } }, 'Siguiente →')
      );
    }
  }
}

function tarjetaAuditor(a) {
  return elemento('div', { class: 'tarjeta-auditor' }, [
    elemento('div', { class: 'info' }, [
      elemento('h3', {}, a.nombre),
      elemento('p', {}, [a.cargo, a.empresa].filter(Boolean).join(' — ')),
      elemento('p', {}, [a.provincia, a.sector].filter(Boolean).join(' · '))
    ]),
    elemento('div', { class: 'acciones' }, [
      etiquetaEstadoMembresia(a.estadoMembresia),
      elemento('button', { class: 'secundario-claro', onclick: () => navegarA('auditores?id=' + a.idAuditor) }, 'Ver ficha')
    ])
  ]);
}

async function obtenerFicha(idAuditor) {
  if (navigator.onLine) {
    const r = await llamarApi('obtenerFichaAuditor', { idAuditor });
    if (r.ok) return r;
  }
  const [auditores, membresias] = await Promise.all([obtenerAuditoresLocal(), obtenerMembresiasLocal()]);
  const auditor = auditores.find(a => a.ID_Auditor === idAuditor);
  if (!auditor) return { ok: false, error: { message: 'No existe una copia local de este auditor.' } };
  return { ok: true, data: { auditor, membresia: membresias.find(m => m.ID_Auditor === idAuditor) || null, comunicaciones: [] } };
}

async function renderFicha(contenedor, idAuditor) {
  contenedor.appendChild(indicadorCargando('Cargando ficha…'));
  const respuesta = await obtenerFicha(idAuditor);
  contenedor.innerHTML = '';
  if (!respuesta.ok) return contenedor.appendChild(avisoError(respuesta.error?.message || 'No se pudo cargar la ficha.'));

  const { auditor, membresia, comunicaciones = [] } = respuesta.data;
  const rol = obtenerEstado().sesion?.rol;
  const puedeEditar = navigator.onLine && (rol === 'Gestión' || rol === 'Administrador');
  contenedor.appendChild(elemento('button', { class: 'secundario-claro', onclick: () => navegarA('auditores') }, '← Volver al directorio'));
  contenedor.appendChild(seccion('Datos personales y de contacto', [
    fila('Nombre', auditor.Nombre_Completo), fila('Provincia', auditor.Provincia), fila('Municipio', auditor.Municipio),
    fila('Correo', auditor.Correo), fila('Teléfono', auditor.Telefono), fila('Medio de contacto', auditor.Medio_Contacto),
    fila('Autoriza comunicaciones', auditor.Autoriza_Comunicaciones)
  ]));
  contenedor.appendChild(seccion('Información profesional', [
    fila('Empresa', auditor.Empresa), fila('Cargo', auditor.Cargo), fila('Sector', auditor.Sector),
    fila('Áreas de experiencia', auditor.Areas_Experiencia), fila('Experiencia', auditor.Anos_Experiencia), fila('Certificaciones', auditor.Certificaciones)
  ]));
  contenedor.appendChild(seccion('Información de membresía', membresia ? [
    fila('Código nacional', membresia.Codigo_Miembro_Nacional), fila('Código global', membresia.Codigo_Miembro_Global),
    fila('Categoría', membresia.Categoria_Membresia), fila('Fecha de afiliación', fechaSimple(membresia.Fecha_Afiliacion)),
    fila('Última renovación', fechaSimple(membresia.Fecha_Ultima_Renovacion)), fila('Fecha de vencimiento', fechaSimple(membresia.Fecha_Vencimiento)),
    fila('Estado administrativo', membresia.Estado_Administrativo), fila('Estado calculado', membresia.Estado_Calculado),
    fila('Días restantes/vencidos', membresia.Dias_Para_Vencer), fila(`Total estimado (${membresia.Moneda || 'RD$'})`, membresia.Total_Estimado),
    fila('Observaciones', membresia.Observaciones)
  ] : [estadoVacio('ℹ️', 'Sin información de membresía.') ]));

  if (rol === 'Gestión' || rol === 'Administrador') {
    contenedor.appendChild(seccion('Seguimiento', [
      elemento('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        elemento('button', { class: 'principal', onclick: () => abrirWhatsAppParaAuditor(auditor) }, '📱 Abrir WhatsApp'),
        elemento('button', { class: 'secundario-claro', onclick: () => prepararCorreoParaAuditor(auditor) }, '✉️ Preparar correo'),
        puedeEditar ? elemento('button', { class: 'secundario-claro', onclick: () => navegarA('comunicaciones?id=' + auditor.ID_Auditor) }, '📝 Registrar gestión') : null
      ]),
      comunicaciones.length ? elemento('div', {}, comunicaciones.map(c => elemento('p', { class: 'texto-pequeno' }, `${fechaSimple(c.Fecha_Programada)} — ${c.Motivo} (${c.Estado})`))) : elemento('p', { class: 'texto-pequeno' }, 'Sin comunicaciones registradas.')
    ]));
  }

  if (puedeEditar) {
    contenedor.append(
      elemento('button', { class: 'principal', onclick: () => abrirEdicionAuditor(auditor) }, '✏️ Editar contacto'),
      elemento('button', { class: 'secundario-claro', style: 'margin-left:8px;', onclick: () => abrirEdicionMembresia(auditor.ID_Auditor, membresia || {}) }, '🪪 Actualizar membresía')
    );
  }
}

function seccion(titulo, hijos) { return elemento('div', { class: 'ficha-seccion' }, [elemento('h2', {}, titulo), elemento('div', { class: 'ficha-grid' }, hijos)]); }
function fila(etiqueta, valor) { return elemento('div', { class: 'campo' }, [elemento('label', {}, etiqueta), elemento('div', { class: 'valor-texto' }, valor === '' || valor === undefined || valor === null ? '—' : String(valor))]); }
function input(valor = '', tipo = 'text') { const e = document.createElement('input'); e.type = tipo; e.value = valor || ''; return e; }
function textarea(valor = '') { const e = document.createElement('textarea'); e.rows = 3; e.value = valor || ''; return e; }
function fechaInput(valor) { return input(fechaSimple(valor), 'date'); }
function fechaSimple(valor) { if (!valor) return ''; const m = String(valor).match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : new Date(valor).toISOString().slice(0, 10); }
function recargarFicha(id) { window.location.hash = '#auditores'; setTimeout(() => { window.location.hash = '#auditores?id=' + id; }, 20); }

function abrirEdicionAuditor(auditor) {
  const campos = { telefono: input(auditor.Telefono), correo: input(auditor.Correo, 'email'), observaciones: textarea(auditor.Observaciones_Administrativas) };
  const contenido = elemento('div', {}, [campoFormulario('Teléfono', campos.telefono), campoFormulario('Correo', campos.correo), campoFormulario('Observaciones administrativas', campos.observaciones), elemento('div', { id: 'error-edicion' })]);
  const cerrar = abrirModal('Editar auditor', contenido);
  contenido.appendChild(botonesModal(cerrar, async () => {
    const r = await llamarApi('editarAuditor', { idAuditor: auditor.ID_Auditor, telefono: campos.telefono.value, correo: campos.correo.value, observaciones: campos.observaciones.value });
    if (r.ok) { mostrarToast('Auditor actualizado.', 'exito'); cerrar(); recargarFicha(auditor.ID_Auditor); }
    else document.getElementById('error-edicion').textContent = r.error?.message || 'Error al guardar.';
  }));
}

function abrirEdicionMembresia(idAuditor, m) {
  const campos = {
    nacional: input(m.Codigo_Miembro_Nacional), global: input(m.Codigo_Miembro_Global), categoria: input(m.Categoria_Membresia),
    afiliacion: fechaInput(m.Fecha_Afiliacion), renovacion: fechaInput(m.Fecha_Ultima_Renovacion), vencimiento: fechaInput(m.Fecha_Vencimiento),
    administrativo: input(m.Estado_Administrativo), periodos: input(m.Periodos_Pendientes, 'number'), nacionalMonto: input(m.Cuota_Nacional_Pendiente, 'number'),
    globalMonto: input(m.Cuota_Global_Pendiente, 'number'), reactivacion: input(m.Cargo_Reactivacion, 'number'), descuento: input(m.Descuento_Ajuste, 'number'),
    moneda: input(m.Moneda || 'RD$'), fuente: input(m.Fuente_Informacion || 'Instituto nacional'), observaciones: textarea(m.Observaciones)
  };
  const contenido = elemento('div', {}, [
    campoFormulario('Código nacional', campos.nacional), campoFormulario('Código global', campos.global), campoFormulario('Categoría', campos.categoria),
    campoFormulario('Fecha de afiliación', campos.afiliacion), campoFormulario('Última renovación', campos.renovacion), campoFormulario('Fecha de vencimiento', campos.vencimiento),
    campoFormulario('Estado administrativo', campos.administrativo), campoFormulario('Períodos pendientes', campos.periodos),
    campoFormulario('Cuota nacional pendiente', campos.nacionalMonto), campoFormulario('Cuota global pendiente', campos.globalMonto),
    campoFormulario('Cargo de reactivación', campos.reactivacion), campoFormulario('Descuento o ajuste', campos.descuento),
    campoFormulario('Moneda', campos.moneda), campoFormulario('Fuente', campos.fuente), campoFormulario('Observaciones', campos.observaciones),
    elemento('div', { id: 'error-membresia' })
  ]);
  const cerrar = abrirModal('Actualizar membresía', contenido);
  contenido.appendChild(botonesModal(cerrar, async () => {
    const r = await llamarApi('actualizarMembresia', {
      idAuditor, codigoNacional: campos.nacional.value, codigoGlobal: campos.global.value, categoria: campos.categoria.value,
      fechaAfiliacion: campos.afiliacion.value, fechaUltimaRenovacion: campos.renovacion.value, fechaVencimiento: campos.vencimiento.value,
      estadoAdministrativo: campos.administrativo.value, periodosPendientes: campos.periodos.value,
      cuotaNacionalPendiente: campos.nacionalMonto.value, cuotaGlobalPendiente: campos.globalMonto.value,
      cargoReactivacion: campos.reactivacion.value, descuentoAjuste: campos.descuento.value,
      moneda: campos.moneda.value, fuenteInformacion: campos.fuente.value, observaciones: campos.observaciones.value
    });
    if (r.ok) { mostrarToast('Membresía actualizada.', 'exito'); cerrar(); recargarFicha(idAuditor); }
    else document.getElementById('error-membresia').textContent = r.error?.message || 'Error al guardar.';
  }));
}
