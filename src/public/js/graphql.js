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
        return { ok: res.ok, status: res.status, body: data };
      });
    });
  }

  window.GraphQLClient = { consultar: consultar };
})();
