// router.js — enrutador basado en hash (#dashboard, #auditores, #membresias, ...).
// Cada ruta apunta a una función "render(contenedor, parametros)" del módulo correspondiente.

const rutas = {};
let contenedorPrincipal = null;
let rutaPorDefecto = 'dashboard';

export function registrarRuta(nombre, render) {
  rutas[nombre] = render;
}

export function definirRutaPorDefecto(nombre) {
  rutaPorDefecto = nombre;
}

export function iniciarRouter(contenedor) {
  contenedorPrincipal = contenedor;
  window.addEventListener('hashchange', procesarRuta);
  procesarRuta();
}

export function navegarA(nombreRuta) {
  window.location.hash = '#' + nombreRuta;
}

function procesarRuta() {
  const hash = window.location.hash.replace('#', '') || rutaPorDefecto;
  const [nombre, queryString] = hash.split('?');
  const parametros = Object.fromEntries(new URLSearchParams(queryString || ''));

  const render = rutas[nombre] || rutas[rutaPorDefecto];
  if (!render || !contenedorPrincipal) return;

  contenedorPrincipal.innerHTML = '';
  marcarEnlaceActivo(nombre);
  render(contenedorPrincipal, parametros);
}

function marcarEnlaceActivo(nombreRuta) {
  document.querySelectorAll('[data-ruta]').forEach(el => {
    el.classList.toggle('activo', el.getAttribute('data-ruta') === nombreRuta);
  });
}
