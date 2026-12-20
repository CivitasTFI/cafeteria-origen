/* =============================================================================
   Cafetería Origen — lógica del panel de administración
   ============================================================================= */
(function () {
  'use strict';

  var API = '/api';
  var usuario = null;
  var productosCache = {};
  var csrfToken = null;
  var csrfTokenGraphQL = null;

  var OPERACION_LOGIN = {
    operationName: 'IniciarSesionPanel',
    query: 'mutation IniciarSesionPanel($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id usuario nombre rol } }',
  };
  var OPERACION_YO = {
    operationName: 'IdentidadPanel',
    query: 'query IdentidadPanel { yo { id usuario nombre rol } }',
  };
  var OPERACION_TOKEN_CSRF = {
    operationName: 'TokenCsrfPanel',
    query: 'query TokenCsrfPanel { csrfToken }',
  };
  var OPERACION_LOGOUT = {
    operationName: 'CerrarSesionPanel',
    query: 'mutation CerrarSesionPanel { logout }',
  };
  var OPERACION_USUARIOS = {
    operationName: 'UsuariosAdmin',
    query: 'query UsuariosAdmin($limit: Int, $offset: Int) { usuarios(limit: $limit, offset: $offset) { id usuario nombre rol } }',
  };
  var OPERACION_CAMBIAR_ROL = {
    operationName: 'CambiarRolAdmin',
    query: 'mutation CambiarRolAdmin($usuarioId: ID!, $rol: Rol!) { cambiarRol(usuarioId: $usuarioId, rol: $rol) { id usuario nombre rol } }',
  };
  var OPERACION_RESUMEN_ADMIN = {
    operationName: 'ResumenAdmin',
    query: 'query ResumenAdmin { resumenAdmin { facturado pedidosRegistrados ticketPromedio unidadesPorTipo { tipo unidades } masVendido { nombre unidades } } }',
  };
  var OPERACION_REPORTE_ORIGEN_ADMIN = {
    operationName: 'ReportePorOrigenAdmin',
    query: 'query ReportePorOrigenAdmin($desde: String, $hasta: String, $origen: String, $limit: Int, $offset: Int) { reportePorOrigen(desde: $desde, hasta: $hasta, origen: $origen, limit: $limit, offset: $offset) { origen unidades facturado productos(limit: $limit, offset: $offset) { nombre unidades facturado } } }',
  };
  var OPERACION_PROBAR_CONEXION_ADMIN = {
    operationName: 'ProbarConexionAdmin',
    query: 'mutation ProbarConexionAdmin($host: String!) { probarConexion(host: $host) }',
  };

  function consultarGraphQL(operacion, variables, opciones) {
    return window.GraphQLClient.consultar(operacion, variables || {}, opciones).then(function (resp) {
      var errores = resp.body && Array.isArray(resp.body.errors) ? resp.body.errors : [];
      if (!resp.ok || errores.length) {
        var error = errores[0];
        return {
          ok: false,
          status: resp.status,
          code: error && error.extensions ? error.extensions.code : null,
          data: { error: error && error.message ? error.message : 'No se pudo completar la operación.' },
        };
      }
      return { ok: true, status: resp.status, data: resp.body.data || {} };
    }, function () {
      return { ok: false, status: 0, data: { error: 'No se pudo conectar con el servidor.' } };
    });
  }

  function usuarioDesdeGraphQL(identidad) {
    if (!identidad) return null;
    return {
      id: identidad.id,
      username: identidad.usuario,
      nombre: identidad.nombre || identidad.usuario,
      rol: String(identidad.rol || '').toLowerCase(),
    };
  }

  function obtenerCsrf(contexto) {
    if (csrfToken) return Promise.resolve({ ok: true, data: { token: csrfToken } });
    return api('/csrf-token', { cache: 'no-store' }).then(function (resp) {
      if (!resp.ok || usuario !== contexto) return resp;
      if (typeof resp.data.token !== 'string' || !resp.data.token) {
        return { ok: false, status: resp.status, data: { error: 'No se pudo obtener el token de seguridad.' } };
      }
      csrfToken = resp.data.token;
      return resp;
    });
  }

  function headersConCsrf(token) {
    return {
      'Content-Type': 'application/json',
      'X-CSRF-Token': token,
    };
  }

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

  function prepararTabla(tabla, titulos, columnasNumericas) {
    tabla.replaceChildren();
    var encabezado = tabla.createTHead().insertRow();
    titulos.forEach(function (titulo, indice) {
      var clase = columnasNumericas && columnasNumericas.includes(indice) ? 'num' : '';
      encabezado.append(nodoTexto('th', titulo, clase));
    });
    return tabla.createTBody();
  }

  function crearSelector(clase, valores, seleccionado) {
    var select = document.createElement('select');
    select.className = clase;
    valores.forEach(function (valor) {
      var opcion = nodoTexto('option', valor);
      opcion.value = valor;
      opcion.defaultSelected = valor === seleccionado;
      select.append(opcion);
    });
    return select;
  }

  function api(url, opciones) {
    return fetch(API + url, opciones).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data || {} };
      });
    }, function () {
      return { ok: false, status: 0, data: { error: 'No se pudo conectar con el servidor.' } };
    });
  }

  function consultarSesion() {
    return consultarGraphQL(OPERACION_YO, {}, { cache: 'no-store' }).then(function (resp) {
      if (!resp.ok) return resp;
      if (!resp.data.yo) {
        return { ok: false, status: 401, data: { error: 'Necesitás iniciar sesión.' } };
      }
      resp.data.usuario = usuarioDesdeGraphQL(resp.data.yo);
      return resp;
    });
  }

  function obtenerCsrfGraphQL(contexto) {
    if (csrfTokenGraphQL) return Promise.resolve({ ok: true, data: { token: csrfTokenGraphQL } });
    return consultarGraphQL(OPERACION_TOKEN_CSRF, {}, { cache: 'no-store' }).then(function (resp) {
      if (!resp.ok || usuario !== contexto) return resp;
      if (typeof resp.data.csrfToken !== 'string' || !resp.data.csrfToken) {
        return { ok: false, status: resp.status, data: { error: 'No se pudo obtener el token de seguridad.' } };
      }
      csrfTokenGraphQL = resp.data.csrfToken;
      return { ok: true, status: resp.status, data: { token: csrfTokenGraphQL } };
    });
  }

  function conSesion(peticion, recibir) {
    var contexto = usuario;
    if (!contexto) return Promise.resolve();

    return peticion(contexto).then(function (resp) {
      if (usuario !== contexto) return;
      if (resp.status === 401) {
        volverAlLogin('La sesión ya no está activa. Volvé a iniciar sesión.', false);
        return;
      }
      return recibir(resp);
    });
  }

  function leerPanel(url, recibir) {
    return conSesion(function () { return api(url); }, recibir);
  }

  function escribirPanel(metodo, url, cuerpo, recibir) {
    return conSesion(function (contexto) {
      return obtenerCsrf(contexto).then(function (resp) {
        if (!resp.ok || usuario !== contexto) return resp;
        var token = resp.data.token;
        if (metodo === 'DELETE') {
          var separador = url.indexOf('?') >= 0 ? '&' : '?';
          return api(url + separador + '_csrf=' + encodeURIComponent(token), {
            method: metodo,
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': token },
          });
        }
        return api(url, {
          method: metodo,
          credentials: 'same-origin',
          headers: headersConCsrf(token),
          body: JSON.stringify(Object.assign({}, cuerpo, { _csrf: token })),
        });
      });
    }, recibir);
  }

  function feedback(el, mensaje, ok) {
    el.className = 'form-feedback ' + (ok ? 'is-ok' : 'is-error');
    el.textContent = mensaje;
  }

  /* ------------------------------------------------------------------ login */
  function iniciarSesion(evento) {
    evento.preventDefault();
    var boton = evento.currentTarget.querySelector('button[type="submit"]');
    if (usuario || boton.disabled) return;

    var caja = $('#login-feedback');
    var campoPassword = $('#login-password');
    var credenciales = { usuario: $('#login-usuario').value, contrasena: campoPassword.value };
    campoPassword.value = '';
    caja.className = 'form-feedback';
    caja.textContent = '';
    boton.disabled = true;

    consultarGraphQL(OPERACION_LOGIN, credenciales).then(function (resp) {
      if (!resp.ok) {
        feedback(caja, 'No pudimos iniciar sesión: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      csrfToken = null;
      csrfTokenGraphQL = null;
      usuario = usuarioDesdeGraphQL(resp.data.login);
      mostrarPanel();
    }).finally(function () {
      boton.disabled = false;
    });
  }

  function cerrarSesion() {
    var boton = $('#btn-logout');
    if (!usuario || boton.disabled) return;

    var aviso = $('#logout-feedback');
    aviso.hidden = true;
    boton.disabled = true;

    function mostrarError(resp) {
      feedback(aviso, 'No pudimos cerrar sesión: ' + (resp.data.error || 'error desconocido'), false);
      aviso.hidden = false;
    }

    obtenerCsrfGraphQL(contexto).then(function (tokenResp) {
      if (!tokenResp.ok || usuario !== contexto) return tokenResp;
      return consultarGraphQL(OPERACION_LOGOUT, {}, { csrfToken: tokenResp.data.token });
    }).then(function (resp) {
      if (resp.ok) {
        csrfTokenGraphQL = null;
        csrfToken = null;
        volverAlLogin('Sesión cerrada.', true);
        return;
      }
      if (resp.status === 403) {
        // CSRF puede rechazar el logout antes de que se compruebe la sesión.
        return conSesion(consultarSesion, function () { mostrarError(resp); });
      }
      mostrarError(resp);
    }).finally(function () {
      boton.disabled = false;
    });
  }

  function volverAlLogin(mensaje, ok) {
    usuario = null;
    csrfToken = null;
    csrfTokenGraphQL = null;
    productosCache = {};
    $('#vista-panel').hidden = true;
    $('#admin-user').replaceChildren();
    $('#panel-bienvenida').textContent = 'Panel';
    seleccionarTab(null);
    $$('#vista-panel table, #vista-panel .kpi-grid').forEach(function (el) { el.replaceChildren(); });
    $$('#vista-panel form').forEach(function (formulario) { formulario.reset(); });
    $$('#vista-panel .form-feedback, #vista-panel .output').forEach(function (el) { el.textContent = ''; });
    $('#login-password').value = '';
    $('#vista-login').hidden = false;
    feedback($('#login-feedback'), mensaje, ok);
    $('#login-usuario').focus();
  }

  function mostrarPanel() {
    var avisoLogout = nodoTexto('p', '', 'form-feedback');
    avisoLogout.id = 'logout-feedback';
    avisoLogout.setAttribute('role', 'status');
    avisoLogout.hidden = true;

    seleccionarTab('resumen');
    $('#vista-login').hidden = true;
    $('#vista-panel').hidden = false;
    $('#admin-user').replaceChildren(
      'Sesión de ', nodoTexto('strong', usuario.nombre),
      ' · rol: ', nodoTexto('strong', usuario.rol), avisoLogout
    );
    $('#panel-bienvenida').textContent = 'Hola, ' + usuario.nombre;
    cargarTodo();
  }

  function cargarTodo() {
    cargarResumen();
    cargarPedidos();
    cargarProductos();
    cargarUsuarios();
  }

  /* ---------------------------------------------------------------- resumen */
  function mostrarKpis(contenedor, kpis) {
    contenedor.replaceChildren();
    kpis.forEach(function (kpi) {
      var tarjeta = document.createElement('div');
      tarjeta.className = 'kpi';
      tarjeta.append(
        nodoTexto('div', kpi.label, 'kpi-label'),
        nodoTexto('div', kpi.value, 'kpi-value')
      );
      contenedor.append(tarjeta);
    });
  }

  function cargarResumen() {
    var resumenFeedback = $('#resumen-feedback');
    var reportesFeedback = $('#reportes-kpis-feedback');
    feedback(resumenFeedback, 'Cargando resumen…', true);
    feedback(reportesFeedback, 'Cargando indicadores…', true);
    conSesion(function () {
      return consultarGraphQL(OPERACION_RESUMEN_ADMIN, {}, { cache: 'no-store' });
    }, function (respuesta) {
      if (!respuesta.ok) {
        var mensaje = 'No se pudo cargar el resumen: ' + (respuesta.data.error || 'error desconocido');
        feedback(resumenFeedback, mensaje, false);
        feedback(reportesFeedback, mensaje, false);
        return;
      }

      var resumen = respuesta.data.resumenAdmin;
      var mas = resumen.masVendido;
      var unidadesPorTipo = resumen.unidadesPorTipo.map(function (fila) {
        return fila.tipo + ': ' + fila.unidades;
      }).join(' · ') || '—';
      mostrarKpis($('#kpis'), [
        { label: 'Facturación total', value: money(resumen.facturado) },
        { label: 'Pedidos registrados', value: resumen.pedidosRegistrados },
        { label: 'Ticket promedio', value: money(resumen.ticketPromedio) },
        { label: 'Producto más vendido', value: mas ? mas.nombre + ' (' + mas.unidades + ')' : '—' },
        { label: 'Unidades por tipo', value: unidadesPorTipo },
      ]);
      mostrarKpis($('#kpis-reportes'), [
        { label: 'Facturación', value: money(resumen.facturado) },
        { label: 'Pedidos', value: resumen.pedidosRegistrados },
        { label: 'Ticket promedio', value: money(resumen.ticketPromedio) },
        { label: 'Más vendido', value: mas ? mas.nombre + ' (' + mas.unidades + ')' : '—' },
      ]);
      feedback(resumenFeedback, 'Resumen actualizado.', true);
      feedback(reportesFeedback, 'Indicadores actualizados.', true);
    });
  }

  /* --------------------------------------------------------------- pedidos */
  function mostrarPedidos(tabla, filas, conAcciones) {
    var titulos = ['#', 'Mesa', 'Cliente', 'Estado', 'Total', 'Fecha'];
    if (conAcciones) titulos.push('Acciones');
    if (filas.length === 0) {
      tabla.replaceChildren();
      var celda = tabla.createTBody().insertRow().insertCell();
      celda.colSpan = titulos.length;
      celda.append(nodoTexto('p', 'No hay pedidos.', 'empty'));
      return;
    }

    var cuerpo = prepararTabla(tabla, titulos, [4]);
    var estados = ['abierto', 'preparando', 'listo', 'entregado'];
    filas.forEach(function (p) {
      var fila = cuerpo.insertRow();
      fila.append(nodoTexto('td', p.id), nodoTexto('td', p.mesa), nodoTexto('td', p.cliente));
      var estado = nodoTexto('span', p.estado, 'badge');
      if (estados.includes(p.estado)) estado.classList.add('badge-' + p.estado);
      fila.insertCell().append(estado);
      fila.append(
        nodoTexto('td', money(p.total), 'num'),
        nodoTexto('td', new Date(p.creado_en).toLocaleString('es-AR'))
      );
      if (conAcciones) {
        var select = crearSelector('sel-estado', estados, p.estado);
        select.dataset.pedido = p.id ?? '';
        fila.insertCell().append(select);
      }
    });
  }

  var OPERACION_PEDIDOS_LISTOS = {
    operationName: 'PedidosListosParaEntrega',
    query: [
      'query PedidosListosParaEntrega($limit: Int!, $offset: Int!) {',
      '  pedidos(estado: LISTO, limit: $limit, offset: $offset) {',
      '    id estado creadoEn',
      '    mesa { numero }',
      '    items { cantidad producto { nombre } }',
      '  }',
      '}',
    ].join('\n'),
  };

  var OPERACION_ENTREGAR_PEDIDO = {
    operationName: 'EntregarPedido',
    query: [
      'mutation EntregarPedido($id: ID!) {',
      '  cambiarEstadoPedido(id: $id, estado: ENTREGADO) { id estado }',
      '}',
    ].join('\n'),
  };

  function mensajeErrorGraphQL(error) {
    var codigo = error && error.extensions && error.extensions.code;
    if (codigo === 'UNAUTHENTICATED') return 'Tenés que iniciar sesión.';
    if (codigo === 'FORBIDDEN') return 'No tenés permiso para realizar esta acción.';
    if (codigo === 'BAD_USER_INPUT') return error.message || 'Los datos enviados no son válidos.';
    if (codigo === 'NOT_FOUND') return 'El pedido no existe.';
    if (codigo === 'TOO_MANY_REQUESTS') return 'Demasiadas peticiones. Esperá un momento antes de volver a intentar.';
    return 'No se pudo completar la operación. Intentá nuevamente.';
  }

  function mostrarPedidosListos(tabla, filas) {
    if (!tabla) return;
    var cuerpo = prepararTabla(tabla, ['#', 'Mesa', 'Ítems', 'Estado', 'Fecha', 'Acción']);
    if (!filas || !filas.length) {
      cuerpo.insertRow().append(nodoTexto('td', 'No hay pedidos listos para entrega.', 'muted'));
      return;
    }

    filas.forEach(function (p) {
      var fila = cuerpo.insertRow();
      var itemsTexto = (p.items || []).map(function (item) {
        return item.cantidad + '×' + (item.producto && item.producto.nombre ? item.producto.nombre : 'Producto');
      }).join(', ');
      fila.append(
        nodoTexto('td', p.id),
        nodoTexto('td', p.mesa && p.mesa.numero != null ? p.mesa.numero : 'Retiro'),
        nodoTexto('td', itemsTexto)
      );
      fila.insertCell().append(nodoTexto('span', p.estado, 'badge badge-listo'));
      fila.append(nodoTexto('td', new Date(p.creadoEn).toLocaleString('es-AR')));
      var boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'btn btn-primary btn-sm btn-entregar';
      boton.textContent = 'Marcar entregado';
      boton.dataset.pedido = p.id != null ? String(p.id) : '';
      fila.insertCell().append(boton);
    });
  }

  function cargarPedidos() {
    var contexto = usuario;
    var caja = $('#pedidos-feedback');
    if (!window.GraphQLClient) return;

    window.GraphQLClient.consultar(OPERACION_PEDIDOS_LISTOS, { limit: 20, offset: 0 }).then(function (resp) {
      if (usuario !== contexto) return;
      if (resp.body && resp.body.errors && resp.body.errors.length > 0) {
        var error = resp.body.errors[0];
        if (error && error.extensions && error.extensions.code === 'UNAUTHENTICATED') {
          volverAlLogin('Tu sesión expiró. Volvé a iniciar sesión.', false);
          return;
        }
        if (caja) feedback(caja, mensajeErrorGraphQL(error), false);
        return;
      }
      if (!resp.ok || !resp.body || !resp.body.data || !Array.isArray(resp.body.data.pedidos)) {
        if (caja) feedback(caja, 'No se pudieron cargar los pedidos listos.', false);
        return;
      }
      if (caja) {
        caja.className = 'form-feedback';
        caja.textContent = '';
      }
      mostrarPedidosListos($('#tabla-pedidos'), resp.body.data.pedidos);
    }).catch(function () {
      if (usuario !== contexto) return;
      if (caja) feedback(caja, 'Error de conexión al consultar pedidos listos.', false);
    });

    leerPanel('/pedidos', function (resp) {
      var pedidos = resp.data.pedidos || [];
      mostrarPedidos($('#tabla-ultimos'), pedidos.slice(0, 5), false);
    });
  }

  function cambiarEstado(evento) {
    var boton = evento.target.closest('.btn-entregar');
    if (!boton || boton.disabled || !window.GraphQLClient) return;
    var contexto = usuario;
    var id = boton.getAttribute('data-pedido');
    var caja = $('#pedidos-feedback');
    boton.disabled = true;

    obtenerCsrf(contexto).then(function (csrf) {
      if (!csrf.ok || usuario !== contexto) {
        if (caja) feedback(caja, (csrf.data && csrf.data.error) || 'No se pudo obtener el token de seguridad.', false);
        boton.disabled = false;
        return;
      }
      return window.GraphQLClient.consultar(
        OPERACION_ENTREGAR_PEDIDO,
        { id: id },
        { csrfToken: csrf.data.token }
      ).then(function (resp) {
        if (usuario !== contexto) return;
        if (resp.body && resp.body.errors && resp.body.errors.length > 0) {
          var error = resp.body.errors[0];
          if (error && error.extensions && error.extensions.code === 'UNAUTHENTICATED') {
            volverAlLogin('Tu sesión expiró. Volvé a iniciar sesión.', false);
            return;
          }
          if (caja) feedback(caja, mensajeErrorGraphQL(error), false);
          boton.disabled = false;
          return;
        }
        if (!resp.ok || !resp.body || !resp.body.data || !resp.body.data.cambiarEstadoPedido) {
          if (caja) feedback(caja, 'No se pudo completar la entrega del pedido.', false);
          boton.disabled = false;
          return;
        }
        if (caja) feedback(caja, 'Pedido #' + id + ' marcado como entregado.', true);
        cargarPedidos();
      });
    }).catch(function () {
      if (usuario !== contexto) return;
      if (caja) feedback(caja, 'Error de conexión al entregar el pedido.', false);
      boton.disabled = false;
    });
  }

  /* ------------------------------------------------------------- productos */
  function cargarProductos() {
    leerPanel('/productos', function (resp) {
      var productos = resp.data.productos || [];
      productosCache = {};
      var cuerpo = prepararTabla($('#tabla-productos'), ['#', 'Nombre', 'Tipo', 'Origen', 'Precio', 'Acciones'], [4]);

      productos.forEach(function (p) {
        productosCache[p.id] = p;
        var fila = cuerpo.insertRow();
        fila.append(
          nodoTexto('td', p.id),
          nodoTexto('td', p.nombre),
          nodoTexto('td', p.tipo),
          nodoTexto('td', p.variedad || '—'),
          nodoTexto('td', money(p.precio), 'num')
        );
        var borrar = nodoTexto('button', 'Borrar', 'link-danger');
        borrar.dataset.borrar = p.id ?? '';
        fila.insertCell().append(borrar);
      });
    });
  }

  function guardarProducto(evento) {
    evento.preventDefault();
    var caja = $('#producto-feedback');
    var id = $('#producto-id').value;

    var cuerpo = {
      nombre: $('#p-nombre').value,
      tipo: $('#p-tipo').value,
      variedad: $('#p-variedad').value || null,
      tamano: $('#p-tamano').value || null,
      gramos: $('#p-gramos').value ? Number($('#p-gramos').value) : null,
      precio_base: Number($('#p-precio-base').value || 0),
      precio_por_gramo: Number($('#p-precio-gramo').value || 0),
      descripcion: $('#p-descripcion').value,
    };

    var url = id ? '/admin/productos/' + id : '/admin/productos';

    escribirPanel(id ? 'PUT' : 'POST', url, cuerpo, function (resp) {
      if (!resp.ok) {
        feedback(caja, 'No se pudo guardar: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      feedback(caja, 'Producto guardado correctamente.', true);
      $('#form-producto').reset();
      $('#producto-id').value = '';
      cargarProductos();
    });
  }

  function borrarProducto(evento) {
    var btn = evento.target.closest('[data-borrar]');
    if (!btn) return;
    var id = btn.getAttribute('data-borrar');
    if (!confirm('¿Borrar el producto #' + id + '?')) return;

    escribirPanel('DELETE', '/admin/productos/' + id, null, function (resp) {
      if (!resp.ok) alert('No se pudo borrar: ' + (resp.data.error || 'error'));
      cargarProductos();
    });
  }

  function limpiarFormularioProducto() {
    $('#form-producto').reset();
    $('#producto-id').value = '';
  }

  /* ---------------------------------------------------------------- upload */
  function subirArchivo(evento) {
    evento.preventDefault();
    var contexto = usuario;
    if (!contexto) return;

    var caja = $('#upload-feedback');
    var input = $('#archivo-subida');
    if (!input.files || !input.files[0]) {
      feedback(caja, 'Elegí un archivo primero.', false);
      return;
    }

    var archivo = input.files[0];
    var lector = new FileReader();

    lector.onload = function () {
      if (usuario !== contexto) return;
      var base64 = String(lector.result).split(',')[1] || '';
      escribirPanel('POST', '/admin/subir-archivo', {
        nombre: archivo.name,
        contenidoBase64: base64,
      }, function (resp) {
        if (!resp.ok) {
          feedback(caja, 'No se pudo subir: ' + (resp.data.error || 'error desconocido'), false);
          return;
        }
        feedback(caja, 'Archivo subido a ' + resp.data.url, true);
      });
    };

    lector.readAsDataURL(archivo);
  }

  /* -------------------------------------------------------------- reportes */
  function fechaFiltroIso(valor) {
    if (!valor) return null;
    var fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? valor : fecha.toISOString();
  }

  function consultarVentas() {
    var caja = $('#reporte-feedback');
    var tabla = $('#tabla-ventas');
    var origen = $('#reporte-variedad').value.trim();
    feedback(caja, 'Consultando ventas…', true);
    conSesion(function () {
      return consultarGraphQL(OPERACION_REPORTE_ORIGEN_ADMIN, {
        desde: fechaFiltroIso($('#reporte-desde').value),
        hasta: fechaFiltroIso($('#reporte-hasta').value),
        origen: origen || null,
        limit: 20,
        offset: 0,
      }, { cache: 'no-store' });
    }, function (resp) {
      if (!resp.ok) {
        feedback(caja, 'No se pudo consultar el reporte: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      var grupos = Array.isArray(resp.data.reportePorOrigen) ? resp.data.reportePorOrigen : [];
      var cuerpo = prepararTabla(tabla, ['Origen', 'Producto', 'Unidades', 'Total'], [2, 3]);
      grupos.forEach(function (grupo) {
        (Array.isArray(grupo.productos) ? grupo.productos : []).forEach(function (producto) {
          cuerpo.insertRow().append(
            nodoTexto('td', grupo.origen),
            nodoTexto('td', producto.nombre),
            nodoTexto('td', producto.unidades, 'num'),
            nodoTexto('td', money(producto.facturado), 'num')
          );
        });
      });
      var hayProductos = grupos.some(function (grupo) {
        return Array.isArray(grupo.productos) && grupo.productos.length > 0;
      });
      if (!hayProductos) {
        var filaVacia = cuerpo.insertRow().insertCell();
        filaVacia.colSpan = 4;
        filaVacia.append(nodoTexto('p', 'No hay ventas para los filtros seleccionados.', 'empty'));
      }
      feedback(caja, hayProductos ? 'Consulta realizada.' : 'No hay ventas para los filtros seleccionados.', true);
    });
  }

  /* -------------------------------------------------------------- usuarios */
  function cargarUsuarios() {
    var caja = $('#usuarios-feedback');
    feedback(caja, 'Cargando usuarios…', true);
    conSesion(function () {
      return consultarGraphQL(OPERACION_USUARIOS, { limit: 20, offset: 0 }, { cache: 'no-store' });
    }, function (resp) {
      if (!resp.ok) {
        feedback(caja, 'No se pudieron cargar los usuarios: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      var usuarios = Array.isArray(resp.data.usuarios) ? resp.data.usuarios : [];
      var cuerpo = prepararTabla($('#tabla-usuarios'), ['#', 'Usuario', 'Nombre', 'Rol', 'Acciones']);
      var roles = ['cliente', 'mozo', 'barista', 'admin'];
      usuarios.forEach(function (u) {
        var fila = cuerpo.insertRow();
        var rol = String(u.rol || '').toLowerCase();
        fila.append(nodoTexto('td', u.id), nodoTexto('td', u.usuario), nodoTexto('td', u.nombre || u.usuario));
        fila.insertCell().append(nodoTexto('span', rol, rol === 'admin' ? 'badge badge-admin' : 'badge'));
        var select = crearSelector('sel-rol', roles, rol);
        select.dataset.usuarioId = u.id ?? '';
        select.dataset.rolActual = rol;
        fila.insertCell().append(select);
      });
      feedback(caja, usuarios.length ? 'Usuarios cargados.' : 'No hay usuarios para mostrar.', true);
    });
  }

  function cambiarRol(evento) {
    var select = evento.target.closest('.sel-rol');
    if (!select) return;
    var caja = $('#usuarios-feedback');
    var contexto = usuario;
    var rolAnterior = select.dataset.rolActual;
    var usuarioId = select.dataset.usuarioId;
    if (!contexto || !usuarioId) return;
    select.disabled = true;
    feedback(caja, 'Actualizando el rol…', true);

    conSesion(function (sesion) {
      return obtenerCsrfGraphQL(sesion).then(function (csrf) {
        if (!csrf.ok || usuario !== sesion) return csrf;
        return consultarGraphQL(OPERACION_CAMBIAR_ROL, {
          usuarioId: usuarioId,
          rol: select.value.toUpperCase(),
        }, { csrfToken: csrf.data.token });
      });
    }, function (resp) {
      select.disabled = false;
      if (!resp.ok) {
        select.value = rolAnterior;
        feedback(caja, 'No se pudo actualizar el rol: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      var actualizado = resp.data.cambiarRol;
      var rol = String(actualizado.rol || '').toLowerCase();
      var celdaRol = select.closest('tr').cells[3];
      celdaRol.replaceChildren(nodoTexto('span', rol, rol === 'admin' ? 'badge badge-admin' : 'badge'));
      select.value = rol;
      select.dataset.rolActual = rol;
      feedback(caja, 'Rol actualizado. La cuenta afectada debe iniciar sesión nuevamente.', true);
    });
  }

  function cambiarPassword(evento) {
    evento.preventDefault();
    var caja = $('#password-feedback');
    var campo = $('#nueva-password');
    var nueva = campo.value;
    campo.value = '';
    escribirPanel('POST', '/admin/cambiar-contrasena', { nueva: nueva }, function (resp) {
      if (!resp.ok) {
        feedback(caja, 'No se pudo cambiar: ' + (resp.data.error || 'error desconocido'), false);
        return;
      }
      volverAlLogin('Contraseña actualizada. Volvé a iniciar sesión.', true);
    });
  }

  /* ----------------------------------------------------------- herramientas */
  function probarConexion(evento) {
    evento.preventDefault();
    var salida = $('#salida-conexion');
    var boton = $('#form-conexion button[type="submit"]');
    var contexto = usuario;
    if (!contexto) return;
    boton.disabled = true;
    salida.textContent = 'Comprobando conectividad...';

    obtenerCsrfGraphQL(contexto).then(function (tokenResp) {
      if (!tokenResp.ok || usuario !== contexto) return tokenResp;
      return consultarGraphQL(OPERACION_PROBAR_CONEXION_ADMIN, {
        host: $('#conexion-host').value.trim(),
      }, { csrfToken: tokenResp.data.token });
    }).then(function (resp) {
      if (usuario !== contexto || !resp) return;
      if (!resp.ok) {
        salida.textContent = 'Error: ' + (resp.data.error || 'No se pudo comprobar la conectividad.');
        return;
      }
      salida.textContent = resp.data.probarConexion
        ? 'Conectividad disponible'
        : 'Sin conectividad';
    }).finally(function () {
      boton.disabled = false;
    });
  }

  function verDiagnostico() {
    var salida = $('#salida-diagnostico');
    salida.textContent = 'Cargando…';
    leerPanel('/_diagnostico', function (resp) {
      salida.textContent = JSON.stringify(resp.data, null, 2);
    });
  }

  /* ------------------------------------------------------------------ tabs */
  function seleccionarTab(vista) {
    $$('.tab').forEach(function (t) {
      t.classList.toggle('is-active', t.getAttribute('data-vista') === vista);
    });
    $$('.tab-panel').forEach(function (p) {
      p.classList.toggle('is-active', p.getAttribute('data-panel') === vista);
    });
  }

  function activarTab(evento) {
    var tab = evento.target.closest('.tab');
    if (usuario && tab) seleccionarTab(tab.getAttribute('data-vista'));
  }

  /* ------------------------------------------------------------------ init */
  function init() {
    var params = new URLSearchParams(window.location.search);
    var objetivo = params.get('vista');
    if (objetivo) {
      $('#panel-bienvenida').textContent = 'Panel ' + objetivo;
    }

    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);
    $('#btn-refrescar').addEventListener('click', cargarTodo);
    $('#tabs').addEventListener('click', activarTab);
    $('#tabla-pedidos').addEventListener('click', cambiarEstado);
    $('#tabla-productos').addEventListener('click', borrarProducto);
    $('#form-producto').addEventListener('submit', guardarProducto);
    $('#btn-limpiar-producto').addEventListener('click', limpiarFormularioProducto);
    $('#form-upload').addEventListener('submit', subirArchivo);
    $('#form-password').addEventListener('submit', cambiarPassword);
    $('#btn-reporte-variedad').addEventListener('click', consultarVentas);
    $('#tabla-usuarios').addEventListener('change', cambiarRol);
    $('#form-conexion').addEventListener('submit', probarConexion);
    $('#btn-diagnostico').addEventListener('click', verDiagnostico);

    // ¿Ya hay sesión?
    consultarSesion().then(function (resp) {
      if (resp.ok && !usuario && !$('#form-login button[type="submit"]').disabled) {
        usuario = resp.data.usuario;
        mostrarPanel();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
