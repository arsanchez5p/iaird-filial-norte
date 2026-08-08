// dashboard.js — indicadores y gráficos nativos, sin dependencias externas.
// Los gráficos funcionan tanto en línea como con la copia local de IndexedDB.

import { llamarApi } from './api.js';
import { elemento } from './utils.js';
import { tarjetaIndicador, indicadorCargando, avisoError } from './components.js';
import { obtenerAuditoresLocal, obtenerMembresiasLocal } from './db.js';

const COLORES = ['#1E6FA8', '#1E8E4E', '#B8860B', '#C0392B', '#0B3D66', '#7C8896', '#6F42C1', '#198754'];

export async function render(contenedor) {
  contenedor.appendChild(indicadorCargando('Cargando dashboard…'));
  let respuesta = navigator.onLine ? await llamarApi('obtenerDashboard', {}) : { ok: false };
  if (!respuesta.ok) respuesta = await dashboardLocal();
  contenedor.innerHTML = '';
  if (!respuesta.ok) return contenedor.appendChild(avisoError('No hay datos sincronizados para mostrar.'));

  const { tarjetas, graficos } = respuesta.data;
  contenedor.appendChild(elemento('div', { class: 'tarjetas' }, [
    tarjetaIndicador(tarjetas.totalAuditores, 'Total de auditores'),
    tarjetaIndicador(tarjetas.nuevosDelMes, 'Nuevos este mes'),
    tarjetaIndicador(tarjetas.miembrosActivos, 'Miembros activos'),
    tarjetaIndicador(tarjetas.miembrosProximosVencer, 'Próximos a vencer'),
    tarjetaIndicador(tarjetas.miembrosInactivos, 'Miembros inactivos'),
    tarjetaIndicador(tarjetas.profesionalesCertificados, 'Certificados'),
    tarjetaIndicador(tarjetas.sinInformacionMembresia, 'Sin info. de membresía'),
    tarjetaIndicador(tarjetas.comunicacionesPendientes || 0, 'Comunicaciones pendientes')
  ]));

  const zona = elemento('div', { class: 'zona-graficos' });
  contenedor.appendChild(zona);

  dibujarBarras(zona, 'Auditores por provincia', graficos.porProvincia);
  dibujarBarras(zona, 'Auditores por sector', graficos.porSector);
  dibujarBarras(zona, 'Áreas de experiencia más frecuentes', graficos.areasExperienciaFrecuentes);
  dibujarBarras(zona, 'Certificaciones más frecuentes', graficos.certificacionesFrecuentes);
  dibujarLinea(zona, 'Evolución mensual de registros', graficos.evolucionMensual);
  dibujarDona(zona, 'Estado de las membresías', graficos.estadoMembresias);
}

async function dashboardLocal() {
  const [auditores, membresias] = await Promise.all([obtenerAuditoresLocal(), obtenerMembresiasLocal()]);
  if (!auditores.length && !membresias.length) return { ok: false };

  const contar = (arr, campo) => arr.reduce((o, x) => {
    const k = x[campo] || 'Sin dato';
    o[k] = (o[k] || 0) + 1;
    return o;
  }, {});

  const contarLista = (arr, campo) => arr.reduce((o, x) => {
    String(x[campo] || '').split(',').map(v => v.trim()).filter(Boolean).forEach(k => {
      o[k] = (o[k] || 0) + 1;
    });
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
  membresias.forEach(m => {
    const k = m.Estado_Calculado || 'Sin información';
    estados[k] = (estados[k] || 0) + 1;
  });

  const inicio = new Date();
  inicio.setDate(1);
  inicio.setHours(0, 0, 0, 0);

  return {
    ok: true,
    data: {
      tarjetas: {
        totalAuditores: auditores.length,
        nuevosDelMes: auditores.filter(a => a.Fecha_Registro && new Date(a.Fecha_Registro) >= inicio).length,
        miembrosActivos: estados.Activo || 0,
        miembrosProximosVencer: estados['Próximo a vencer'] || 0,
        miembrosInactivos: estados.Inactivo || 0,
        profesionalesCertificados: auditores.filter(a => String(a.Certificaciones || '').trim()).length,
        sinInformacionMembresia: estados['Sin información'] || 0,
        comunicacionesPendientes: 0
      },
      graficos: {
        porProvincia: contar(auditores, 'Provincia'),
        porSector: contar(auditores, 'Sector'),
        areasExperienciaFrecuentes: contarLista(auditores, 'Areas_Experiencia'),
        certificacionesFrecuentes: contarLista(auditores, 'Certificaciones'),
        evolucionMensual: evolucion,
        estadoMembresias: estados
      }
    }
  };
}

function crearCajaGrafico(padre, titulo) {
  const caja = elemento('section', { class: 'ficha-seccion grafico-card', 'aria-label': titulo }, [
    elemento('h2', {}, titulo)
  ]);
  padre.appendChild(caja);
  return caja;
}

function entradasOrdenadas(datos, limite = 12) {
  return Object.entries(datos || {})
    .filter(([, valor]) => Number(valor) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, limite);
}

function dibujarBarras(padre, titulo, datos) {
  const caja = crearCajaGrafico(padre, titulo);
  const entradas = entradasOrdenadas(datos);
  if (!entradas.length) return caja.appendChild(elemento('p', { class: 'texto-pequeno' }, 'Sin datos suficientes.'));

  const maximo = Math.max(...entradas.map(([, v]) => Number(v)), 1);
  const lista = elemento('div', { class: 'grafico-barras' });

  entradas.forEach(([etiqueta, valor], indice) => {
    const porcentaje = Math.max(3, Math.round((Number(valor) / maximo) * 100));
    const fila = elemento('div', { class: 'barra-fila' }, [
      elemento('div', { class: 'barra-meta' }, [
        elemento('span', { class: 'barra-etiqueta', title: etiqueta }, etiqueta),
        elemento('strong', { class: 'barra-valor' }, String(valor))
      ]),
      elemento('div', { class: 'barra-pista', role: 'img', 'aria-label': `${etiqueta}: ${valor}` }, [
        elemento('div', {
          class: 'barra-relleno',
          style: `width:${porcentaje}%;--color-barra:${COLORES[indice % COLORES.length]}`
        })
      ])
    ]);
    lista.appendChild(fila);
  });

  caja.appendChild(lista);
}

function dibujarLinea(padre, titulo, datos) {
  const caja = crearCajaGrafico(padre, titulo);
  const entradas = Object.entries(datos || {}).sort((a, b) => a[0].localeCompare(b[0]));
  if (!entradas.length) return caja.appendChild(elemento('p', { class: 'texto-pequeno' }, 'Sin datos suficientes.'));

  const ancho = 720;
  const alto = 230;
  const margenX = 42;
  const margenY = 28;
  const maximo = Math.max(...entradas.map(([, v]) => Number(v)), 1);
  const pasoX = entradas.length > 1 ? (ancho - margenX * 2) / (entradas.length - 1) : 0;
  const puntos = entradas.map(([label, value], i) => {
    const x = entradas.length === 1 ? ancho / 2 : margenX + i * pasoX;
    const y = alto - margenY - (Number(value) / maximo) * (alto - margenY * 2);
    return { label, value: Number(value), x, y };
  });

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  svg.setAttribute('class', 'grafico-linea');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', titulo);

  const base = document.createElementNS(ns, 'line');
  base.setAttribute('x1', margenX);
  base.setAttribute('y1', alto - margenY);
  base.setAttribute('x2', ancho - margenX);
  base.setAttribute('y2', alto - margenY);
  base.setAttribute('class', 'linea-eje');
  svg.appendChild(base);

  if (puntos.length > 1) {
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('points', puntos.map(p => `${p.x},${p.y}`).join(' '));
    poly.setAttribute('class', 'linea-serie');
    svg.appendChild(poly);
  }

  puntos.forEach((p) => {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', p.x);
    circle.setAttribute('cy', p.y);
    circle.setAttribute('r', '5');
    circle.setAttribute('class', 'linea-punto');
    const titleNode = document.createElementNS(ns, 'title');
    titleNode.textContent = `${p.label}: ${p.value}`;
    circle.appendChild(titleNode);
    svg.appendChild(circle);

    const valor = document.createElementNS(ns, 'text');
    valor.setAttribute('x', p.x);
    valor.setAttribute('y', Math.max(14, p.y - 11));
    valor.setAttribute('text-anchor', 'middle');
    valor.setAttribute('class', 'linea-texto-valor');
    valor.textContent = String(p.value);
    svg.appendChild(valor);

    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', p.x);
    label.setAttribute('y', alto - 8);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('class', 'linea-texto-eje');
    label.textContent = formatearMes(p.label);
    svg.appendChild(label);
  });

  caja.appendChild(svg);
}

function dibujarDona(padre, titulo, datos) {
  const caja = crearCajaGrafico(padre, titulo);
  const entradas = Object.entries(datos || {}).filter(([, valor]) => Number(valor) > 0);
  if (!entradas.length) return caja.appendChild(elemento('p', { class: 'texto-pequeno' }, 'Sin datos suficientes.'));

  const total = entradas.reduce((s, [, v]) => s + Number(v), 0);
  let acumulado = 0;
  const segmentos = entradas.map(([etiqueta, valor], indice) => {
    const inicio = (acumulado / total) * 360;
    acumulado += Number(valor);
    const fin = (acumulado / total) * 360;
    return { etiqueta, valor: Number(valor), color: COLORES[indice % COLORES.length], inicio, fin };
  });

  const gradiente = segmentos.map(s => `${s.color} ${s.inicio}deg ${s.fin}deg`).join(', ');
  const dona = elemento('div', {
    class: 'grafico-dona',
    role: 'img',
    'aria-label': entradas.map(([e, v]) => `${e}: ${v}`).join(', '),
    style: `background: conic-gradient(${gradiente})`
  }, [
    elemento('div', { class: 'grafico-dona-centro' }, [
      elemento('strong', {}, String(total)),
      elemento('span', {}, 'membresías')
    ])
  ]);

  const leyenda = elemento('div', { class: 'grafico-leyenda' }, segmentos.map(s =>
    elemento('div', { class: 'leyenda-item' }, [
      elemento('span', { class: 'leyenda-color', style: `--color-leyenda:${s.color}` }),
      elemento('span', { class: 'leyenda-texto' }, s.etiqueta),
      elemento('strong', {}, String(s.valor))
    ])
  ));

  caja.appendChild(elemento('div', { class: 'grafico-dona-layout' }, [dona, leyenda]));
}

function formatearMes(valor) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(valor));
  if (!match) return String(valor);
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${meses[Number(match[2]) - 1]} ${match[1].slice(-2)}`;
}
