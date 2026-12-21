/* =============================================================================
   Cafetería Origen — lógica de la cola de la barra
   ============================================================================= */
(function () {
  'use strict';

  var REFRESH_INTERVAL = 10000;

  var OPERACION_COLA_BARRA = {
    operationName: 'ColaBarra',
    query: [
      'query ColaBarra($limit: Int!, $offset: Int!) {',
      '  pendientes: pedidos(estado: PENDIENTE, limit: $limit, offset: $offset) {',
      '    id estado creadoEn',
      '    mesa { numero }',
      '    items { cantidad subtotal producto { id nombre } }',
      '  }',
      '  enPreparacion: pedidos(estado: EN_PREPARACION, limit: $limit, offset: $offset) {',
      '    id estado creadoEn',
      '    mesa { numero }',
      '    items { cantidad subtotal producto { id nombre } }',
      '  }',
      '}',
    ].join('\n'),
  };

  var OPERACION_CAMBIAR_ESTADO = {
    operationName: 'CambiarEstadoPedido',
    query: [
      'mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {',
      '  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }',
      '}',
    ].join('\n'),
  };

  var OPERACION_TOKEN_CSRF = {
    operationName: 'TokenE2E',
    query: 'query TokenE2E { csrfToken }',
  };
  var OPERACION_INICIAR_SESION = {
    operationName: 'IniciarSesionBarra',
    query: 'mutation IniciarSesionBarra($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id usuario nombre rol } }',
  };

  var refreshTimer = null;
  var ultimaCola = { pendientes: [], enPreparacion: [] };
  var csrfToken = null;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function money(valor) {
    return Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  }

  function nodoTexto(etiqueta, valor, clase) {
    var nodo = document.createElement(etiqueta);
    nodo.textContent = valor == null ? '' : String(valor);
    if (clase) nodo.className = clase;
    return nodo;
  }

  function prepararTabla(tabla) {
    tabla.replaceChildren();
    var encabezado = tabla.createTHead().insertRow();
    ['#', 'Mesa', 'Estado', 'Items', 'Total', 'Fecha', 'Acción'].forEach(function (titulo) {
      encabezado.append(nodoTexto('th', titulo));
    });
    return tabla.createTBody();
  }

  function mostrarFeedback(mensaje, esError) {
    var el = $('#barra-estado');
    el.className = 'barra-estado ' + (esError ? 'is-error' : '');
    el.textContent = mensaje;
  }

  function limpiarFeedback() {
    var el = $('#barra-estado');
    el.className = 'barra-estado';
    el.textContent = '';
  }

  function renderizarColumna(tablaId, vacioId, pedidos, estadoEsperado, accionTexto, estadoSiguiente) {
    var tabla = $('#' + tablaId);
    var vacio = $('#' + vacioId);
    var cuerpo = prepararTabla(tabla);

    if (!pedidos || pedidos.length === 0) {
      tabla.hidden = true;
      vacio.textContent = estadoEsperado === 'PENDIENTE'
        ? 'No hay pedidos pendientes.'
        : 'No hay pedidos en preparación.';
      vacio.hidden = false;
      return;
    }

    tabla.hidden = false;
    vacio.hidden = true;

    pedidos.forEach(function (pedido) {
      var fila = cuerpo.insertRow();
      var itemsTexto = (pedido.items || []).map(function (item) {
        return item.cantidad + '×' + (item.producto && item.producto.nombre ? item.producto.nombre : 'Producto');
      }).join(', ');
      var total = (pedido.items || []).reduce(function (sum, item) { return sum + Number(item.subtotal || 0); }, 0);

      fila.append(
        nodoTexto('td', pedido.id),
        nodoTexto('td', pedido.mesa && pedido.mesa.numero ? pedido.mesa.numero : 'Retiro')
      );
      fila.insertCell().append(
        nodoTexto('span', pedido.estado, 'badge badge-' + pedido.estado.toLowerCase().replace('_', '-'))
      );
      fila.append(
        nodoTexto('td', itemsTexto),
        nodoTexto('td', money(total), 'num'),
        nodoTexto('td', new Date(pedido.creadoEn).toLocaleString('es-AR'))
      );

      var celdaAccion = fila.insertCell();
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = accionTexto;
      btn.dataset.pedidoId = pedido.id;
      btn.dataset.estadoSiguiente = estadoSiguiente;
      btn.addEventListener('click', manejarCambioEstado);
      celdaAccion.append(btn);
    });
  }

  async function obtenerCsrf() {
    if (csrfToken) return csrfToken;
    var resp = await window.GraphQLClient.consultar(OPERACION_TOKEN_CSRF, {});
    if (!resp.ok || !resp.body.data || !resp.body.data.csrfToken) {
      throw new Error('No se pudo obtener token CSRF');
    }
    csrfToken = resp.body.data.csrfToken;
    return csrfToken;
  }

  async function cargarCola(esInicial) {
    if (esInicial) {
      mostrarFeedback('Cargando cola…', false);
    }
    try {
      var token = await obtenerCsrf();
      var resp = await window.GraphQLClient.consultar(OPERACION_COLA_BARRA, { limit: 20, offset: 0 }, { csrfToken: token });

      if (resp.body.errors && resp.body.errors.length > 0) {
        var error = resp.body.errors[0];
        var codigo = error.extensions && error.extensions.code;
        var mensaje = error.message || 'Error desconocido';

        if (codigo === 'TOO_MANY_REQUESTS') {
          mostrarFeedback('Demasiadas peticiones. Esperá un momento.', true);
          return;
        }
        if (codigo === 'UNAUTHENTICATED') {
          volverAlLogin('Tenés que iniciar sesión.', true);
          return;
        }
        if (codigo === 'FORBIDDEN') {
          volverAlLogin('No tenés permiso para ver la cola.', true);
          return;
        }

        if (esInicial) {
          mostrarFeedback('Error al cargar la cola: ' + mensaje, true);
          return;
        }
        mostrarFeedback('Error al actualizar: ' + mensaje + ' (se muestra la última cola válida)', true);
        return;
      }

      if (!resp.body.data) {
        if (esInicial) {
          mostrarFeedback('No se recibió respuesta del servidor.', true);
          return;
        }
        mostrarFeedback('Respuesta inválida (se muestra la última cola válida)', true);
        return;
      }

      ultimaCola.pendientes = resp.body.data.pendientes || [];
      ultimaCola.enPreparacion = resp.body.data.enPreparacion || [];

      renderizarColumna('tabla-pendientes', 'vacio-pendientes', ultimaCola.pendientes, 'PENDIENTE', 'Comenzar preparación', 'EN_PREPARACION');
      renderizarColumna('tabla-en-preparacion', 'vacio-en-preparacion', ultimaCola.enPreparacion, 'EN_PREPARACION', 'Marcar listo', 'LISTO');

      limpiarFeedback();
      $('#btn-refrescar').disabled = false;

    } catch (err) {
      if (esInicial) {
        mostrarFeedback('Error de conexión: ' + err.message, true);
      } else {
        mostrarFeedback('Error de red (se muestra la última cola válida): ' + err.message, true);
      }
    }
  }

  async function manejarCambioEstado(evento) {
    var btn = evento.currentTarget;
    var id = btn.dataset.pedidoId;
    var estado = btn.dataset.estadoSiguiente;
    btn.disabled = true;

    try {
      var token = await obtenerCsrf();
      var resp = await window.GraphQLClient.consultar(OPERACION_CAMBIAR_ESTADO, { id: id, estado: estado }, { csrfToken: token });

      if (resp.body.errors && resp.body.errors.length > 0) {
        var error = resp.body.errors[0];
        var codigo = error.extensions && error.extensions.code;
        var mensaje = error.message || 'Error al cambiar el estado';

        if (codigo === 'TOO_MANY_REQUESTS') {
          mostrarFeedback('Demasiadas peticiones. Esperá un momento.', true);
        } else if (codigo === 'UNAUTHENTICATED') {
          volverAlLogin('Tenés que iniciar sesión.', true);
        } else if (codigo === 'FORBIDDEN') {
          mostrarFeedback('No tenés permiso para esta acción.', true);
        } else if (codigo === 'BAD_USER_INPUT') {
          mostrarFeedback('No se puede cambiar el estado: ' + mensaje, true);
        } else if (codigo === 'NOT_FOUND') {
          mostrarFeedback('El pedido no existe.', true);
        } else {
          mostrarFeedback('Error interno.', true);
        }
        btn.disabled = false;
        return;
      }

      if (!resp.body.data || !resp.body.data.cambiarEstadoPedido) {
        mostrarFeedback('Respuesta inválida del servidor.', true);
        btn.disabled = false;
        return;
      }

      await cargarCola(false);

    } catch (err) {
      mostrarFeedback('Error de conexión: ' + err.message, true);
      btn.disabled = false;
    }
  }

  function iniciarRefresco() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () { cargarCola(false); }, REFRESH_INTERVAL);
  }

  function detenerRefresco() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
  }

  function volverAlLogin(mensaje, esError) {
    $('#vista-cola').hidden = true;
    $('#vista-login').hidden = false;
    $('#login-feedback').textContent = mensaje;
    $('#login-feedback').className = 'form-feedback ' + (esError ? 'is-error' : 'is-ok');
    detenerRefresco();
  }

  function mostrarCola() {
    $('#vista-login').hidden = true;
    $('#vista-cola').hidden = false;
    $('#barra-user').replaceChildren(
      'Sesión de ', nodoTexto('strong', window.barraUsuario.nombre),
      ' · rol: ', nodoTexto('strong', window.barraUsuario.rol)
    );
    cargarCola(true);
    iniciarRefresco();
  }

  function iniciarSesion(evento) {
    evento.preventDefault();
    var formulario = evento.currentTarget;
    var boton = formulario.querySelector('button[type="submit"]');
    if (boton.disabled) return;
    boton.disabled = true;

    var caja = $('#login-feedback');
    caja.className = 'form-feedback';
    caja.textContent = 'Iniciando sesión…';

    obtenerCsrf().then(function (token) {
      return window.GraphQLClient.consultar(OPERACION_INICIAR_SESION, {
        usuario: $('#login-usuario').value,
        contrasena: $('#login-password').value,
      }, { csrfToken: token });
    }).then(function (resp) {
        var error = resp.body && resp.body.errors && resp.body.errors[0];
        var usuario = resp.body && resp.body.data && resp.body.data.login;
        if (!resp.ok || error || !usuario) {
          caja.className = 'form-feedback is-error';
          caja.textContent = error && error.extensions && error.extensions.code === 'TOO_MANY_REQUESTS'
            ? 'Demasiados intentos. Esperá unos minutos y volvé a probar.'
            : 'No pudimos iniciar sesión. Revisá tus datos e intentá nuevamente.';
          $('#login-password').value = '';
          boton.disabled = false;
          return;
        }
        window.barraUsuario = { id: usuario.id, username: usuario.usuario, nombre: usuario.nombre, rol: String(usuario.rol).toLowerCase() };
        if (window.barraUsuario.rol !== 'barista' && window.barraUsuario.rol !== 'admin') {
          caja.className = 'form-feedback is-error';
          caja.textContent = 'Solo personal de barra puede acceder.';
          boton.disabled = false;
          return;
        }
        csrfToken = null;
        formulario.reset();
        mostrarCola();
      }).catch(function () {
        caja.className = 'form-feedback is-error';
        caja.textContent = 'No pudimos iniciar sesión. Intentá nuevamente.';
        $('#login-password').value = '';
        boton.disabled = false;
      });
  }

  function cerrarSesion() {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).finally(function () {
      window.barraUsuario = null;
      volverAlLogin('Sesión cerrada.', false);
    });
  }

  function init() {
    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);
    $('#btn-refrescar').addEventListener('click', function () { cargarCola(false); });

    fetch('/api/auth/yo', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (resp) {
        var u = resp.ok && resp.data && resp.data.data && resp.data.data.usuario ? resp.data.data.usuario : resp.data && resp.data.usuario;
        if (u && (u.rol === 'barista' || u.rol === 'admin')) {
          window.barraUsuario = u;
          mostrarCola();
        }
      })
      .catch(function () { /* sin sesión previa */ });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
