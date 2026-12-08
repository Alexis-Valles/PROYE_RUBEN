# Backend

API REST en Node.js + `pg` sobre Supabase (PostgreSQL 17). Instrucciones completas en el [README principal](../README.md) y rutas en [ENDPOINTS.md](../ENDPOINTS.md).

```powershell
copy .env.example .env   # y llena SUPABASE_HOST, SUPABASE_TENANT y SUPABASE_ADMIN_URL
npm install
npm run bd:instalar      # esquema, datos, SQL procedural, roles y cuentas bison_* (genera sus contraseñas)
npm run bd:probar        # pruebas del SQL procedural y de privilegios (terminan en ROLLBACK)
npm run verificar        # revisa la sintaxis de los .js
npm start
npm run prueba           # con el servidor corriendo
```
