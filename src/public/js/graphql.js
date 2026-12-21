/* =============================================================================
   Cafetería Origen — cliente GraphQL compartido
   ============================================================================= */
(function () {
  'use strict';

  var GRAPHQL_URL = '/graphql';

  function consultar(operacion, variables, opciones) {
    var csrfToken = opciones && opciones.csrfToken;
    var cabeceras = { 'Content-Type': 'application/json' };
    if (csrfToken) cabeceras['X-CSRF-Token'] = csrfToken;

    return fetch(GRAPHQL_URL, {
      method: 'POST',
      credentials: 'same-origin',
      cache: opciones && opciones.cache,
      headers: cabeceras,
      body: JSON.stringify({ query: operacion.query, operationName: operacion.operationName, variables: variables }),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        var errores = data && Array.isArray(data.errors) ? data.errors : [];
        if (errores.length) {
          return {
            ok: false,
            status: res.status,
            body: data,
            error: {
              tipo: 'graphql',
              code: errores[0].extensions ? errores[0].extensions.code : null,
              message: errores[0].message || 'No se pudo completar la operación.',
            },
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            body: data,
            error: { tipo: 'http', code: null, message: 'No se pudo completar la operación.' },
          };
        }
        return { ok: true, status: res.status, body: data, error: null };
      });
    }).catch(function () {
      return {
        ok: false,
        status: 0,
        body: {},
        error: { tipo: 'red', code: null, message: 'No se pudo conectar con el servidor.' },
      };
    });
  }

  window.GraphQLClient = { consultar: consultar };
})();
