// Unifica fichas de cliente que son la misma persona con el teléfono escrito de
// distintas formas (con 0, sin 9, con espacios). Deja una sola ficha y le pasa
// todo el historial: turnos, ventas, correos y el hilo de mensajes.
//
// Uso:
//   node scripts/unificar-clientes.mjs --simular
//   node scripts/unificar-clientes.mjs

import { inicializar, consultar, ejecutar, insertar, transaccion } from '../src/db.js';
import { normalizarTelefono, ahoraTexto } from '../src/util.js';

const simular = process.argv.includes('--simular');

inicializar();

const TABLAS_CON_CLIENTE = ['turnos', 'ventas', 'wa_mensajes', 'correos'];

const clave = (c) => normalizarTelefono(c.telefono) || String(c.telefono || '').replace(/\D/g, '');

/** Puntaje para decidir cuál ficha sobrevive: la que tenga más historia. */
function puntaje(c) {
  const turnos = consultar('SELECT COUNT(*) AS n FROM turnos WHERE cliente_id = ?', [c.id])[0].n;
  const hilos = consultar('SELECT COUNT(*) AS n FROM conversaciones WHERE cliente_id = ?', [c.id])[0].n;
  const mensajes = consultar(
    'SELECT COUNT(*) AS n FROM mensajes m JOIN conversaciones cv ON cv.id = m.conversacion_id WHERE cv.cliente_id = ?',
    [c.id],
  )[0].n;
  return turnos * 100 + hilos * 10 + mensajes;
}

// ------------------------------------------------------------- agrupación
const clientes = consultar("SELECT * FROM clientes WHERE telefono <> '' ORDER BY id");
const grupos = new Map();
for (const c of clientes) {
  const k = clave(c);
  if (!k) continue;
  if (!grupos.has(k)) grupos.set(k, []);
  grupos.get(k).push(c);
}

const duplicados = [...grupos.entries()].filter(([, lista]) => lista.length > 1);

console.log(`  grupos con más de una ficha: ${duplicados.length}`);
console.log(`  modo: ${simular ? 'SIMULACIÓN (no escribe)' : 'APLICANDO'}\n`);

if (!duplicados.length) {
  console.log('  No hay duplicados por número. Nada que hacer.');
  process.exit(0);
}

let fusionadas = 0;

for (const [k, lista] of duplicados) {
  const ordenadas = [...lista].sort((a, b) => puntaje(b) - puntaje(a) || a.id - b.id);
  const buena = ordenadas[0];
  const sobrantes = ordenadas.slice(1);

  console.log(`  teléfono ${k}`);
  console.log(`    queda:    #${buena.id} ${buena.nombre} (${buena.telefono}) puntaje ${puntaje(buena)}`);
  for (const s of sobrantes) console.log(`    se une:   #${s.id} ${s.nombre} (${s.telefono}) puntaje ${puntaje(s)}`);

  if (simular) continue;

  transaccion(() => {
    for (const s of sobrantes) {
      // Historial que apunta al cliente.
      for (const tabla of TABLAS_CON_CLIENTE) {
        ejecutar(`UPDATE ${tabla} SET cliente_id = ? WHERE cliente_id = ?`, [buena.id, s.id]);
      }
      ejecutar('UPDATE mensajes SET autor_id = ? WHERE autor_id = ?', [buena.id, s.id]);

      // Hilos: los mensajes del hilo sobrante pasan al hilo que queda.
      const hiloBueno = consultar('SELECT id FROM conversaciones WHERE cliente_id = ? ORDER BY id LIMIT 1', [buena.id])[0];
      const hilosSobrantes = consultar('SELECT id FROM conversaciones WHERE cliente_id = ?', [s.id]);

      for (const hilo of hilosSobrantes) {
        if (hiloBueno) {
          ejecutar('UPDATE mensajes SET conversacion_id = ? WHERE conversacion_id = ?', [hiloBueno.id, hilo.id]);
          ejecutar('DELETE FROM conversacion_lecturas WHERE conversacion_id = ?', [hilo.id]);
          ejecutar('DELETE FROM conversaciones WHERE id = ?', [hilo.id]);
        } else {
          ejecutar('UPDATE conversaciones SET cliente_id = ? WHERE id = ?', [buena.id, hilo.id]);
        }
      }

      ejecutar('DELETE FROM clientes WHERE id = ?', [s.id]);
      fusionadas += 1;
    }

    // Datos que conviene conservar de la ficha que se va.
    const campos = ['email', 'cumple_mes', 'cumple_dia', 'token_acceso', 'registrado_en'];
    for (const campo of campos) {
      if (buena[campo]) continue;
      for (const s of sobrantes) {
        if (s[campo]) { ejecutar(`UPDATE clientes SET ${campo} = ? WHERE id = ?`, [s[campo], buena.id]); break; }
      }
    }
  });

  // Recalcular el hilo resultante.
  const hilo = consultar('SELECT id FROM conversaciones WHERE cliente_id = ? ORDER BY id LIMIT 1', [buena.id])[0];
  if (hilo) {
    const total = consultar('SELECT COUNT(*) AS n FROM mensajes WHERE conversacion_id = ?', [hilo.id])[0].n;
    const ultimo = consultar(
      'SELECT cuerpo, creado_en FROM mensajes WHERE conversacion_id = ? ORDER BY creado_en DESC, id DESC LIMIT 1',
      [hilo.id],
    )[0];
    ejecutar('UPDATE conversaciones SET total_mensajes = ?, ultimo_mensaje_en = ?, ultimo_mensaje = ? WHERE id = ?', [
      total, ultimo?.creado_en || '', (ultimo?.cuerpo || '').slice(0, 200), hilo.id,
    ]);
  }

  console.log('');
}

if (simular) {
  console.log(`  Se fusionarían ${duplicados.reduce((n, [, l]) => n + l.length - 1, 0)} fichas. Corré sin --simular para aplicar.`);
} else {
  console.log(`  fichas fusionadas: ${fusionadas}`);
  console.log(`  clientes ahora: ${consultar('SELECT COUNT(*) AS n FROM clientes')[0].n}`);
}

console.log('\n=== fichas resultantes ===');
for (const c of consultar('SELECT id, nombre, telefono FROM clientes ORDER BY id')) {
  const t = consultar('SELECT COUNT(*) AS n FROM turnos WHERE cliente_id = ?', [c.id])[0].n;
  const h = consultar('SELECT total_mensajes FROM conversaciones WHERE cliente_id = ? ORDER BY id LIMIT 1', [c.id])[0];
  console.log(`  #${c.id} ${String(c.nombre).padEnd(24)} ${String(c.telefono).padEnd(15)} turnos=${t} hilo=${h?.total_mensajes ?? 0}`);
}
