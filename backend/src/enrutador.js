/**
 * Enrutador mínimo: asocia método + patrón ('/api/pedidos/:id') a un manejador
 * y declara qué roles de la aplicación pueden usarlo.
 */
export class Enrutador {
  constructor() {
    this.rutas = [];
  }

  /**
   * opciones.roles: undefined = ruta pública; [] = cualquier sesión; ['admin'] = solo esos roles.
   */
  agregar(metodo, patron, opciones, manejador) {
    const claves = [];
    const expresion = new RegExp(`^${patron.replace(/:(\w+)/g, (_, clave) => {
      claves.push(clave);
      return '([^/]+)';
    })}/?$`);
    this.rutas.push({ metodo, patron, expresion, claves, roles: opciones.roles, manejador });
  }

  get(patron, opciones, manejador) { this.agregar('GET', patron, opciones, manejador); }
  post(patron, opciones, manejador) { this.agregar('POST', patron, opciones, manejador); }
  put(patron, opciones, manejador) { this.agregar('PUT', patron, opciones, manejador); }
  patch(patron, opciones, manejador) { this.agregar('PATCH', patron, opciones, manejador); }
  delete(patron, opciones, manejador) { this.agregar('DELETE', patron, opciones, manejador); }

  /** Devuelve { ruta, parametros } o, si la ruta existe con otro método, { metodoNoPermitido: true }. */
  buscar(metodo, rutaUrl) {
    let existeConOtroMetodo = false;
    for (const ruta of this.rutas) {
      const coincidencia = ruta.expresion.exec(rutaUrl);
      if (!coincidencia) continue;
      if (ruta.metodo !== metodo) { existeConOtroMetodo = true; continue; }
      const parametros = {};
      ruta.claves.forEach((clave, indice) => { parametros[clave] = decodeURIComponent(coincidencia[indice + 1]); });
      return { ruta, parametros };
    }
    return existeConOtroMetodo ? { metodoNoPermitido: true } : null;
  }

  /** Lista para documentación (GET /api). */
  listar() {
    return this.rutas.map(ruta => ({
      metodo: ruta.metodo,
      ruta: ruta.patron,
      acceso: ruta.roles === undefined ? 'público' : ruta.roles.length ? ruta.roles.join(', ') : 'cualquier sesión',
    }));
  }
}
