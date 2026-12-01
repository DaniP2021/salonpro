// Copia consistente de la base SQLite usando VACUUM INTO.
// Uso: node backup-db.mjs <origen.db> <destino.db>
// Imprime un JSON con el resultado (ok, check, clientes).

import { DatabaseSync } from 'node:sqlite';

const [origen, destino] = process.argv.slice(2);
if (!origen || !destino) {
  console.log(JSON.stringify({ ok: false, error: 'Faltan rutas.' }));
  process.exit(2);
}

const db = new DatabaseSync(origen, { readOnly: true });
db.exec(`VACUUM INTO '${destino.replace(/\\/g, '/').replace(/'/g, "''")}'`);
db.close();

const copia = new DatabaseSync(destino, { readOnly: true });
const check = copia.prepare('PRAGMA quick_check').get();
const clientes = copia.prepare('SELECT COUNT(*) n FROM clientes').get().n;
copia.close();

console.log(JSON.stringify({ ok: check.quick_check === 'ok', check: check.quick_check, clientes }));
