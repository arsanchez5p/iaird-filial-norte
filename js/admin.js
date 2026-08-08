// admin.js — funciones administrativas: crear auditor, tarifas, usuarios,
// duplicados, exportación y registro de actividad. Cada acción respeta el
// permiso ya validado también en el backend (esto es solo UX, no seguridad real).

import { llamarApi } from './api.js';
import { elemento, mostrarToast, esCorreoValido } from './utils.js';
import { indicadorCargando, avisoError, estadoVacio, campoFormulario, botonesModal, abrirModal } from './components.js';
import { obtenerEstado } from './state.js';
import { borrarTodoLocal } from './db.js';
import { navegarA } from './router.js';

export async function render(contenedor) {
  const rol = obtenerEstado().sesion?.rol;
  if (rol !== 'Gestión' && rol !== 'Administrador') {
    contenedor.appendChild(avisoError('No tienes permiso para ver esta sección.'));
    return;
  }

  const botones = elemento('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
    boton('➕ Crear auditor', crearAuditor, rol === 'Administrador'),
    boton('🔍 Revisar posibles duplicados', revisarDuplicados, rol === 'Administrador'),
    boton('💲 Administrar tarifas', administrarTarifas, rol === 'Administrador'),
    boton('📚 Administrar catálogos', administrarCatalogos, rol === 'Administrador'),
    boton('👤 Administrar usuarios autorizados', administrarUsuarios, rol === 'Administrador'),
    boton('📤 Exportar datos', exportarDatos, rol === 'Administrador'),
    boton('🕒 Registro de actividad', verActividad, rol === 'Administrador'),
    boton('🗑️ Borrar datos locales de este dispositivo', confirmarBorradoLocal, true)
  ]);
  contenedor.appendChild(botones);

  const panel = elemento('div', { id: 'panel-admin', style: 'margin-top:16px;' });
  contenedor.appendChild(panel);

  function boton(texto, onclick, habilitado) {
    return elemento('button', { class: 'secundario-claro', disabled: !habilitado, onclick }, texto);
  }

  function crearAuditor() {
    const campos = {
      nombreCompleto: input(), provincia: input(), municipio: input(), correo: input(),
      telefono: input(), empresa: input(), cargo: input(), sector: input()
    };
    const contenido = elemento('div', {}, [
      campoFormulario('Nombre completo', campos.nombreCompleto),
      campoFormulario('Provincia', campos.provincia),
      campoFormulario('Municipio', campos.municipio),
      campoFormulario('Correo', campos.correo),
      campoFormulario('Teléfono', campos.telefono),
      campoFormulario('Empresa', campos.empresa),
      campoFormulario('Cargo', campos.cargo),
      campoFormulario('Sector', campos.sector),
      elemento('div', { id: 'error-crear-auditor' })
    ]);
    const cerrar = abrirModal('Crear auditor', contenido);
    contenido.appendChild(botonesModal(cerrar, async () => {
      if (!campos.nombreCompleto.value.trim()) {
        document.getElementById('error-crear-auditor').textContent = 'El nombre es obligatorio.';
        return;
      }
      if (campos.correo.value && !esCorreoValido(campos.correo.value)) {
        document.getElementById('error-crear-auditor').textContent = 'El correo no es válido.';
        return;
      }
      const respuesta = await llamarApi('crearAuditor', {
        nombreCompleto: campos.nombreCompleto.value, provincia: campos.provincia.value,
        municipio: campos.municipio.value, correo: campos.correo.value, telefono: campos.telefono.value,
        empresa: campos.empresa.value, cargo: campos.cargo.value, sector: campos.sector.value
      });
      if (respuesta.ok) {
        mostrarToast('Auditor creado: ' + respuesta.data.idAuditor, 'exito');
        cerrar();
        navegarA('auditores?id=' + respuesta.data.idAuditor);
      } else {
        document.getElementById('error-crear-auditor').textContent = respuesta.error?.message || 'Error al crear.';
      }
    }));
  }

  async function revisarDuplicados() {
    panel.innerHTML = '';
    panel.appendChild(indicadorCargando('Buscando posibles duplicados…'));
    const respuesta = await llamarApi('buscarDuplicados', {});
    panel.innerHTML = '';
    if (!respuesta.ok) { panel.appendChild(avisoError(respuesta.error?.message)); return; }
    if (respuesta.data.length === 0) { panel.appendChild(estadoVacio('✅', 'No se detectaron posibles duplicados.')); return; }

    respuesta.data.forEach(g => panel.appendChild(
      elemento('div', { class: 'ficha-seccion' }, [
        elemento('p', {}, `${g.nombreA} (${g.idA})  ⇄  ${g.nombreB} (${g.idB})`),
        elemento('p', { class: 'texto-pequeno' }, 'Coincidencias: ' + g.razones.join(', ')),
        elemento('p', { class: 'texto-pequeno' }, 'Revisa ambos registros manualmente en el directorio antes de consolidar.')
      ])
    ));
  }

  async function administrarTarifas() {
    panel.innerHTML = '';
    panel.appendChild(elemento('button', { class: 'principal', onclick: nuevaTarifa }, '+ Nueva tarifa'));
    panel.appendChild(indicadorCargando('Cargando tarifas…'));
    const respuesta = await llamarApi('obtenerTarifas', {});
    panel.querySelector('.cargando')?.remove();
    if (!respuesta.ok) { panel.appendChild(avisoError(respuesta.error?.message)); return; }
    respuesta.data.forEach(t => panel.appendChild(
      elemento('div', { class: 'tarjeta-auditor' }, [
        elemento('div', { class: 'info' }, [
          elemento('h3', {}, `${t.Categoria_Membresia || 'Sin categoría'} — ${t.Año || 'Sin año'}`),
          elemento('p', {}, `${t.Moneda || 'RD$'} ${t.Cuota_Nacional || 0} nacional · ${t.Moneda || 'RD$'} ${t.Cuota_Global || 0} global · ${t.Moneda || 'RD$'} ${t.Cargo_Reactivacion || 0} reactivación`)
        ]),
        elemento('div', { class: 'acciones' }, [
          elemento('button', { class: 'secundario-claro', onclick: () => nuevaTarifa(t) }, 'Editar')
        ])
      ])
    ));

    function nuevaTarifa(t = {}) {
      const campos = {
        anio: input(t.Año || ''), categoria: input(t.Categoria_Membresia || ''),
        cuotaNacional: input(t.Cuota_Nacional || 0), cuotaGlobal: input(t.Cuota_Global || 0),
        cargoReactivacion: input(t.Cargo_Reactivacion || 0), moneda: input(t.Moneda || 'RD$'),
        fuente: input(t.Fuente || ''), observaciones: input(t.Observaciones || '')
      };
      const contenido = elemento('div', {}, [
        campoFormulario('Año', campos.anio), campoFormulario('Categoría de membresía', campos.categoria),
        campoFormulario('Cuota nacional', campos.cuotaNacional), campoFormulario('Cuota global', campos.cuotaGlobal),
        campoFormulario('Cargo de reactivación', campos.cargoReactivacion), campoFormulario('Moneda', campos.moneda),
        campoFormulario('Fuente', campos.fuente), campoFormulario('Observaciones', campos.observaciones),
        elemento('div', { id: 'error-tarifa' })
      ]);
      const cerrar = abrirModal(t.ID_Tarifa ? 'Editar tarifa' : 'Nueva tarifa', contenido);
      contenido.appendChild(botonesModal(cerrar, async () => {
        const respuestaGuardar = await llamarApi('guardarTarifa', {
          idTarifa: t.ID_Tarifa || '', anio: campos.anio.value, categoriaMembresia: campos.categoria.value,
          cuotaNacional: campos.cuotaNacional.value || 0, cuotaGlobal: campos.cuotaGlobal.value || 0,
          cargoReactivacion: campos.cargoReactivacion.value || 0, moneda: campos.moneda.value,
          fuente: campos.fuente.value, observaciones: campos.observaciones.value, activa: t.Activa !== 'No'
        });
        if (respuestaGuardar.ok) { mostrarToast('Tarifa guardada.', 'exito'); cerrar(); administrarTarifas(); }
        else document.getElementById('error-tarifa').textContent = respuestaGuardar.error?.message || 'Error al guardar.';
      }));
    }
  }

  async function administrarCatalogos() {
    panel.innerHTML = '';
    panel.appendChild(indicadorCargando('Cargando catálogos…'));
    const respuesta = await llamarApi('obtenerCatalogos', {});
    panel.innerHTML = '';
    if (!respuesta.ok) { panel.appendChild(avisoError(respuesta.error?.message)); return; }

    const nombres = Object.keys(respuesta.data || {}).sort();
    if (!nombres.length) { panel.appendChild(estadoVacio('📚', 'No hay catálogos configurados.')); return; }
    const select = document.createElement('select');
    nombres.forEach(n => select.appendChild(elemento('option', { value: n }, n)));
    const valor = input();
    valor.placeholder = 'Nuevo valor';
    const guardar = elemento('button', { class: 'principal' }, 'Agregar valor');
    const lista = elemento('div', { class: 'ficha-seccion' });
    const dibujarLista = () => {
      lista.innerHTML = '';
      lista.appendChild(elemento('h3', {}, select.value));
      (respuesta.data[select.value] || []).forEach(v => lista.appendChild(elemento('p', { class: 'texto-pequeno' }, String(v))));
    };
    select.addEventListener('change', dibujarLista);
    guardar.addEventListener('click', async () => {
      if (!valor.value.trim()) return mostrarToast('Escribe un valor para agregar.', 'error');
      const r = await llamarApi('guardarCatalogo', { catalogo: select.value, valor: valor.value.trim() });
      if (!r.ok) return mostrarToast(r.error?.message || 'No se pudo guardar.', 'error');
      respuesta.data[select.value] = [...(respuesta.data[select.value] || []), valor.value.trim()];
      valor.value = '';
      dibujarLista();
      mostrarToast('Valor agregado al catálogo.', 'exito');
    });
    panel.append(elemento('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;' }, [select, valor, guardar]), lista);
    dibujarLista();
  }

  async function administrarUsuarios() {
    panel.innerHTML = '';
    panel.appendChild(elemento('button', { class: 'principal', onclick: nuevoUsuario }, '+ Nuevo usuario'));
    panel.appendChild(indicadorCargando('Cargando usuarios…'));
    const respuesta = await llamarApi('listarUsuarios', {});
    panel.querySelector('.cargando')?.remove();
    if (!respuesta.ok) { panel.appendChild(avisoError(respuesta.error?.message)); return; }
    respuesta.data.forEach(u => panel.appendChild(
      elemento('div', { class: 'tarjeta-auditor' }, [
        elemento('div', { class: 'info' }, [elemento('h3', {}, u.nombre || u.correo), elemento('p', {}, `${u.correo} · ${u.rol} · ${u.estado}`)]),
        elemento('div', { class: 'acciones' }, [elemento('button', { class: 'secundario-claro', onclick: () => nuevoUsuario(u) }, 'Editar')])
      ])
    ));

    function nuevoUsuario(u = {}) {
      const campos = { correo: input(u.correo || ''), nombre: input(u.nombre || ''), rol: document.createElement('select'), estado: document.createElement('input') };
      ['Consulta', 'Gestión', 'Administrador'].forEach(r => campos.rol.appendChild(elemento('option', { value: r, selected: (u.rol || 'Consulta') === r }, r)));
      campos.estado.type = 'checkbox'; campos.estado.checked = (u.estado || 'Activo') === 'Activo';
      if (u.correo) campos.correo.disabled = true;
      const contenido = elemento('div', {}, [
        campoFormulario('Correo institucional', campos.correo), campoFormulario('Nombre', campos.nombre),
        campoFormulario('Rol', campos.rol), campoFormulario('Usuario activo', campos.estado), elemento('div', { id: 'error-usuario' })
      ]);
      const cerrar = abrirModal(u.correo ? 'Editar usuario autorizado' : 'Nuevo usuario autorizado', contenido);
      contenido.appendChild(botonesModal(cerrar, async () => {
        if (!esCorreoValido(campos.correo.value)) { document.getElementById('error-usuario').textContent = 'Correo inválido.'; return; }
        const respuestaGuardar = await llamarApi('administrarUsuario', { correo: campos.correo.value, nombre: campos.nombre.value, rol: campos.rol.value, estado: campos.estado.checked });
        if (respuestaGuardar.ok) { mostrarToast('Usuario guardado.', 'exito'); cerrar(); administrarUsuarios(); }
        else document.getElementById('error-usuario').textContent = respuestaGuardar.error?.message || 'Error al guardar.';
      }));
    }
  }

  async function exportarDatos() {
    panel.innerHTML = '';
    const select = document.createElement('select');
    ['auditores', 'membresias', 'comunicaciones'].forEach(t => select.appendChild(elemento('option', { value: t }, t)));
    const botonExportar = elemento('button', { class: 'principal' }, 'Descargar JSON');
    panel.append(select, botonExportar);

    botonExportar.addEventListener('click', async () => {
      const respuesta = await llamarApi('exportarDatos', { tipo: select.value });
      if (!respuesta.ok) { mostrarToast(respuesta.error?.message || 'Error al exportar.', 'error'); return; }
      const blob = new Blob([JSON.stringify(respuesta.data.registros, null, 2)], { type: 'application/json' });
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(blob);
      enlace.download = `iaird_${select.value}_${new Date().toISOString().slice(0, 10)}.json`;
      enlace.click();
      mostrarToast(`Exportados ${respuesta.data.cantidad} registros.`, 'exito');
    });
  }

  async function verActividad() {
    panel.innerHTML = '';
    panel.appendChild(indicadorCargando('Cargando registro de actividad…'));
    const respuesta = await llamarApi('obtenerRegistroActividad', { limite: 100 });
    panel.innerHTML = '';
    if (!respuesta.ok) { panel.appendChild(avisoError(respuesta.error?.message)); return; }
    if (respuesta.data.length === 0) { panel.appendChild(estadoVacio('🕒', 'Sin actividad registrada todavía.')); return; }
    respuesta.data.forEach(e => panel.appendChild(
      elemento('p', { class: 'texto-pequeno' }, `${e.Fecha_Hora} — ${e.Correo_Usuario} — ${e.Accion} (${e.Entidad} ${e.ID_Registro})`)
    ));
  }

  function confirmarBorradoLocal() {
    const contenido = elemento('div', {}, [
      elemento('p', {}, 'Esto eliminará la copia local del directorio y membresías guardada en este dispositivo. Podrás volver a sincronizar cuando tengas conexión.'),
    ]);
    const cerrar = abrirModal('¿Borrar datos locales?', contenido);
    contenido.appendChild(botonesModal(cerrar, async () => {
      await borrarTodoLocal();
      mostrarToast('Datos locales eliminados.', 'exito');
      cerrar();
    }, 'Sí, borrar'));
  }

  function input(valor = '') { const e = document.createElement('input'); e.value = valor; return e; }
}
