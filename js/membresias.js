// membresias.js — vista por estado, con respaldo de la copia local.

import { llamarApi } from './api.js';
import { elemento } from './utils.js';
import { indicadorCargando, avisoError, estadoVacio, etiquetaEstadoMembresia } from './components.js';
import { navegarA } from './router.js';
import { obtenerMembresiasLocal, obtenerAuditoresLocal } from './db.js';

const PESTANAS = ['Activo', 'Próximo a vencer', 'Inactivo', 'Sin información'];

async function cargarMembresias(estado) {
  if (navigator.onLine) {
    const r = await llamarApi('listarMembresias', { estado });
    if (r.ok) return r;
  }
  const [membresias, auditores] = await Promise.all([obtenerMembresiasLocal(), obtenerAuditoresLocal()]);
  const nombres = Object.fromEntries(auditores.map(a => [a.ID_Auditor, a.Nombre_Completo]));
  return { ok: true, data: membresias.filter(m => m.Estado_Calculado === estado).map(m => ({
    idAuditor: m.ID_Auditor, nombre: nombres[m.ID_Auditor] || '(desconocido)', categoria: m.Categoria_Membresia,
    fechaVencimiento: fechaSimple(m.Fecha_Vencimiento), estadoCalculado: m.Estado_Calculado,
    diasParaVencer: m.Dias_Para_Vencer, totalEstimado: m.Total_Estimado, moneda: m.Moneda
  })) };
}

export async function render(contenedor) {
  let activa = 'Próximo a vencer';
  const lista = elemento('div');
  const pestañas = elemento('div', { class: 'pestanas' }, PESTANAS.map(p => elemento('button', {
    class: p === activa ? 'activa' : '', onclick: e => { activa = p; contenedor.querySelectorAll('.pestanas button').forEach(b => b.classList.remove('activa')); e.target.classList.add('activa'); cargar(); }
  }, p)));
  contenedor.append(pestañas, lista);
  await cargar();

  async function cargar() {
    lista.replaceChildren(indicadorCargando('Cargando membresías…'));
    const r = await cargarMembresias(activa);
    lista.innerHTML = '';
    if (!r.ok) return lista.appendChild(avisoError(r.error?.message || 'Error al cargar membresías.'));
    if (!r.data.length) return lista.appendChild(estadoVacio('📋', 'No hay membresías en este estado.'));
    r.data.sort((a,b) => (a.diasParaVencer ?? 999999) - (b.diasParaVencer ?? 999999)).forEach(m => lista.appendChild(fila(m)));
  }
}

function fila(m) {
  return elemento('div', { class: 'tarjeta-auditor' }, [
    elemento('div', { class: 'info' }, [
      elemento('h3', {}, m.nombre),
      elemento('p', {}, `${m.categoria || 'Sin categoría'} · Vence: ${m.fechaVencimiento || 'Sin fecha'}`),
      destacado(m.diasParaVencer) ? elemento('p', { style: 'color:var(--rojo-vencido);font-weight:600;' }, destacado(m.diasParaVencer)) : null
    ]),
    elemento('div', { class: 'acciones' }, [etiquetaEstadoMembresia(m.estadoCalculado), elemento('button', { class: 'secundario-claro', onclick: () => navegarA('auditores?id=' + m.idAuditor) }, 'Ver ficha')])
  ]);
}

function destacado(d) {
  if (d === null || d === undefined || d === '') return '';
  d = Number(d);
  if (d < 0) return `Vencida hace ${Math.abs(d)} día(s)`;
  if (d === 0) return 'Vence hoy';
  if (d <= 60) return `Vence en ${d} día(s)`;
  return '';
}
function fechaSimple(v) { if (!v) return ''; const m = String(v).match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; }
