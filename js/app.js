// app.js — punto de entrada del frontend. Arranca sesión, sincronización, router y navegación.

import { actualizarEstado, obtenerEstado, suscribirse } from './state.js';
import { inicializarBotonGoogle, validarSesionConBackend, obtenerSesionOfflineValida, cerrarSesion, obtenerIdTokenGuardado } from './auth.js';
import { llamarApi } from './api.js';
import { elemento, mostrarToast } from './utils.js';
import {
  reemplazarAuditoresLocal, reemplazarMembresiasLocal, guardarCatalogosLocal,
  obtenerCatalogosLocal, guardarMetadato, obtenerMetadato
} from './db.js';
import { registrarRuta, definirRutaPorDefecto, iniciarRouter, navegarA } from './router.js';

import * as Dashboard from './dashboard.js';
import * as Auditores from './auditores.js';
import * as Membresias from './membresias.js';
import * as Comunicaciones from './comunicaciones.js';
import * as Admin from './admin.js';

let sincronizando = false;

document.addEventListener('DOMContentLoaded', iniciar);

async function iniciar() {
  registrarServiceWorker();

  const raiz = document.getElementById('app');
  raiz.innerHTML = '';

  const idToken = obtenerIdTokenGuardado();
  if (idToken && navigator.onLine) {
    const sesion = await validarSesionConBackend();
    if (sesion) return montarAppPrincipal(raiz);
  }
  if (!navigator.onLine) {
    const sesionOffline = await obtenerSesionOfflineValida();
    if (sesionOffline) return montarAppPrincipal(raiz);
  }
  montarPantallaLogin(raiz);
}

function montarPantallaLogin(raiz) {
  const pantalla = elemento('div', { class: 'pantalla-login' }, [
    elemento('img', { class: 'logo', src: 'icons/icon-192.png', alt: 'Logo IAIRD Filial Norte', onerror: (e) => { e.target.style.opacity = 0.4; } }),
    elemento('h1', {}, 'Base de Datos — IAIRD Filial Norte'),
    elemento('p', {}, navigator.onLine ? 'Acceso privado y exclusivo para usuarios autorizados del IAIRD Filial Norte.' : 'No hay conexión y no existe una sesión offline válida en este dispositivo.'),
    elemento('div', { id: 'boton-google' })
  ]);
  raiz.appendChild(pantalla);

  inicializarBotonGoogle('boton-google', (sesion) => {
    if (sesion) {
      raiz.innerHTML = '';
      montarAppPrincipal(raiz);
    } else {
      mostrarToast('Este correo no está autorizado para acceder a la aplicación.', 'error');
    }
  });
}

function montarAppPrincipal(raiz) {
  const sesion = obtenerEstado().sesion;

  const barraSuperior = elemento('div', { class: 'barra-superior' }, [
    elemento('div', { class: 'marca' }, [
      elemento('img', { src: 'icons/icon-192.png', alt: '', onerror: (e) => e.target.remove() }),
      elemento('span', {}, 'IAIRD Filial Norte')
    ]),
    elemento('div', { class: 'usuario' }, [
      elemento('span', {}, `${sesion.nombre} (${sesion.rol})`),
      elemento('button', { class: 'secundario', onclick: sincronizarAhora }, '🔄'),
      elemento('button', { class: 'secundario', onclick: manejarCerrarSesion }, 'Salir')
    ])
  ]);

  const avisoOffline = elemento('div', { class: 'aviso-offline oculto', id: 'aviso-offline' }, 'Sin conexión — mostrando la última copia sincronizada.');

  const enlaces = [
    { ruta: 'dashboard', texto: 'Dashboard', icono: '📊' },
    { ruta: 'auditores', texto: 'Directorio', icono: '👥' },
    { ruta: 'membresias', texto: 'Membresías', icono: '🪪' }
  ];
  if (sesion.rol === 'Gestión' || sesion.rol === 'Administrador') {
    enlaces.push({ ruta: 'comunicaciones', texto: 'Comunicaciones', icono: '💬' });
    enlaces.push({ ruta: 'admin', texto: sesion.rol === 'Administrador' ? 'Administración' : 'Gestión', icono: '⚙️' });
  }

  const menuLateral = elemento('nav', { class: 'menu-lateral' },
    enlaces.map(e => elemento('a', { href: '#' + e.ruta, 'data-ruta': e.ruta }, `${e.icono} ${e.texto}`))
  );
  const navInferior = elemento('nav', { class: 'nav-inferior' },
    enlaces.map(e => elemento('a', { href: '#' + e.ruta, 'data-ruta': e.ruta }, [
      elemento('span', {}, e.icono), elemento('span', {}, e.texto)
    ]))
  );

  const contenido = elemento('main', { class: 'contenido' });

  raiz.append(
    barraSuperior,
    avisoOffline,
    elemento('div', { class: 'contenedor-app' }, [menuLateral, contenido]),
    navInferior
  );

  registrarRuta('dashboard', Dashboard.render);
  registrarRuta('auditores', Auditores.render);
  registrarRuta('membresias', Membresias.render);
  registrarRuta('comunicaciones', Comunicaciones.render);
  registrarRuta('admin', Admin.render);
  definirRutaPorDefecto('dashboard');
  iniciarRouter(contenido);

  suscribirse((estado) => {
    document.getElementById('aviso-offline')?.classList.toggle('oculto', estado.enLinea);
  });

  cargarCatalogosLocalesYSincronizar();
  window.addEventListener('online', () => {
    if (!obtenerIdTokenGuardado()) {
      mostrarToast('Conexión recuperada. Inicia sesión nuevamente para sincronizar.', 'info');
      return;
    }
    sincronizarAhora();
  });
}

async function manejarCerrarSesion() {
  await cerrarSesion();
  window.location.hash = '';
  window.location.reload();
}

async function cargarCatalogosLocalesYSincronizar() {
  const catalogosLocales = await obtenerCatalogosLocal();
  if (catalogosLocales) actualizarEstado({ catalogos: catalogosLocales });
  await sincronizarAhora();
}

/** Sincroniza una instantánea completa y reemplaza la copia local para evitar registros obsoletos. */
async function sincronizarAhora() {
  if (sincronizando || !navigator.onLine) return;
  sincronizando = true;
  try {
    const ultimaSync = await obtenerMetadato('ultimaSincronizacion');
    const respuesta = await llamarApi('sincronizarCambios', { desde: ultimaSync });
    if (!respuesta.ok) {
      mostrarToast('No se pudo sincronizar: ' + (respuesta.error?.message || ''), 'error');
      return;
    }
    const { auditores, membresias, catalogos, servidorFecha } = respuesta.data;
    await reemplazarAuditoresLocal(auditores || []);
    await reemplazarMembresiasLocal(membresias || []);
    if (catalogos) { await guardarCatalogosLocal(catalogos); actualizarEstado({ catalogos }); }
    await guardarMetadato('ultimaSincronizacion', servidorFecha);
    actualizarEstado({ ultimaSincronizacion: servidorFecha });
  } catch (error) {
    mostrarToast('La sincronización no pudo completarse.', 'error');
  } finally {
    sincronizando = false;
  }
}

function registrarServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {
      console.warn('No se pudo registrar el Service Worker.');
    });
  }
}
