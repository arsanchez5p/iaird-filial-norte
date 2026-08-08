// dashboard.js — indicadores y gráficos, con resumen local cuando no hay conexión.

import { llamarApi } from './api.js';
import { elemento } from './utils.js';
import { tarjetaIndicador, indicadorCargando, avisoError } from './components.js';
import { obtenerAuditoresLocal, obtenerMembresiasLocal } from './db.js';

export async function render(contenedor) {
  contenedor.appendChild(indicadorCargando('Cargando dashboard…'));
  let respuesta = navigator.onLine ? await llamarApi('obtenerDashboard', {}) : { ok: false };
  if (!respuesta.ok) respuesta = await dashboardLocal();
  contenedor.innerHTML = '';
  if (!respuesta.ok) return contenedor.appendChild(avisoError('No hay datos sincronizados para mostrar.'));

  const { tarjetas, graficos } = respuesta.data;
  contenedor.appendChild(elemento('div', { class: 'tarjetas' }, [
    tarjetaIndicador(tarjetas.totalAuditores, 'Total de auditores'), tarjetaIndicador(tarjetas.nuevosDelMes, 'Nuevos este mes'),
    tarjetaIndicador(tarjetas.miembrosActivos, 'Miembros activos'), tarjetaIndicador(tarjetas.miembrosProximosVencer, 'Próximos a vencer'),
    tarjetaIndicador(tarjetas.miembrosInactivos, 'Miembros inactivos'), tarjetaIndicador(tarjetas.profesionalesCertificados, 'Certificados'),
    tarjetaIndicador(tarjetas.sinInformacionMembresia, 'Sin info. de membresía'), tarjetaIndicador(tarjetas.comunicacionesPendientes || 0, 'Comunicaciones pendientes')
  ]));
  const zona = elemento('div', { style: 'display:grid;grid-template-columns:1fr;gap:16px;' });
  contenedor.appendChild(zona);
  dibujar(zona, 'Auditores por provincia', 'bar', graficos.porProvincia);
  dibujar(zona, 'Auditores por sector', 'bar', graficos.porSector);
  dibujar(zona, 'Áreas de experiencia más frecuentes', 'bar', graficos.areasExperienciaFrecuentes);
  dibujar(zona, 'Certificaciones más frecuentes', 'bar', graficos.certificacionesFrecuentes);
  dibujar(zona, 'Evolución mensual de registros', 'line', graficos.evolucionMensual);
  dibujar(zona, 'Estado de las membresías', 'doughnut', graficos.estadoMembresias);
}

async function dashboardLocal() {
  const [auditores, membresias] = await Promise.all([obtenerAuditoresLocal(), obtenerMembresiasLocal()]);
  if (!auditores.length && !membresias.length) return { ok: false };
  const contar = (arr, campo) => arr.reduce((o, x) => { const k = x[campo] || 'Sin dato'; o[k] = (o[k] || 0) + 1; return o; }, {});
  const contarLista = (arr, campo) => arr.reduce((o, x) => {
    String(x[campo] || '').split(',').map(v => v.trim()).filter(Boolean).forEach(k => { o[k] = (o[k] || 0) + 1; });
    return o;
  }, {});
  const evolucion = auditores.reduce((o, a) => {
    if (!a.Fecha_Registro) return o;
    const d = new Date(a.Fecha_Registro);
    if (Number.isNaN(d.getTime())) return o;
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    o[k] = (o[k] || 0) + 1;
    return o;
  }, {});
  const estados = { Activo: 0, 'Próximo a vencer': 0, Inactivo: 0, 'Sin información': 0 };
  membresias.forEach(m => { const k = m.Estado_Calculado || 'Sin información'; estados[k] = (estados[k] || 0) + 1; });
  const inicio = new Date(); inicio.setDate(1); inicio.setHours(0,0,0,0);
  return { ok: true, data: {
    tarjetas: {
      totalAuditores: auditores.length,
      nuevosDelMes: auditores.filter(a => a.Fecha_Registro && new Date(a.Fecha_Registro) >= inicio).length,
      miembrosActivos: estados.Activo || 0, miembrosProximosVencer: estados['Próximo a vencer'] || 0,
      miembrosInactivos: estados.Inactivo || 0, profesionalesCertificados: auditores.filter(a => String(a.Certificaciones || '').trim()).length,
      sinInformacionMembresia: estados['Sin información'] || 0, comunicacionesPendientes: 0
    },
    graficos: {
      porProvincia: contar(auditores, 'Provincia'),
      porSector: contar(auditores, 'Sector'),
      areasExperienciaFrecuentes: contarLista(auditores, 'Areas_Experiencia'),
      certificacionesFrecuentes: contarLista(auditores, 'Certificaciones'),
      evolucionMensual: evolucion,
      estadoMembresias: estados
    }
  }};
}

function dibujar(padre, titulo, tipo, datos) {
  const caja = elemento('div', { class: 'ficha-seccion' }, [elemento('h2', {}, titulo)]);
  const canvas = elemento('canvas', { height: '200' }); caja.appendChild(canvas); padre.appendChild(caja);
  let labels = Object.keys(datos || {});
  if (tipo === 'line') labels = labels.sort();
  const values = labels.map(k => datos[k]);
  if (!labels.length) return caja.appendChild(elemento('p', { class: 'texto-pequeno' }, 'Sin datos suficientes.'));
  if (!window.Chart) return caja.appendChild(elemento('p', { class: 'texto-pequeno' }, 'Gráfico no disponible sin conexión.'));
  new window.Chart(canvas, { type: tipo, data: { labels, datasets: [{ label: titulo, data: values, backgroundColor: ['#1E6FA8','#1E8E4E','#B8860B','#C0392B','#0B3D66','#7C8896'] }] }, options: { responsive: true, plugins: { legend: { display: tipo === 'doughnut' } } } });
}
