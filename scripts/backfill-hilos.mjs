// Backfill de hilos: lleva los envíos de WhatsApp anteriores a la integración al
// hilo de Mensajes, para que las respuestas del cliente tengan contexto.
//
// Uso:
//   node scripts/backfill-hilos.mjs --simular     (no escribe nada, solo informa)
//   node scripts/backfill-hilos.mjs               (aplica los cambios)
//
// Apunta a la base de SALON_DB si está definida; si no, a la de siempre.
// Es idempotente: se puede correr varias veces sin duplicar.

import { inicializar, consultar, ejecutar, insertar, transaccion } from '../src/db.js';
import { ahoraTexto } from '../src/util.js';

const simular = process.argv.includes('--simular');

inicializar();

/** Deja los contadores del hilo en sintonía con sus mensajes. */
function recalcular(conversacionId) {
  const total = consultar(
    'SELECT COUNT(*) AS n FROM mensajes WHERE conversacion_id = ?', [conversacionId],
  )[0].n;
  const ultimo = consultar(
    'SELECT cuerpo, creado_en FROM mensajes WHERE conversacion_id = ? ORDER BY creado_en DESC, id DESC LIMIT 1',
    [conversacionId],
  )[0];

  ejecutar('UPDATE conversaciones SET total_mensajes = ?, ultimo_mensaje_en = ?, ultimo_mensaje = ? WHERE id = ?', [
    total,
    ultimo?.creado_en || '',
    (ultimo?.cuerpo || '').slice(0, 200),
    conversacionId,
  ]);
}

function conversacionDe(clienteId) {
  const existente = consultar(
    'SELECT * FROM conversaciones WHERE cliente_id = ? ORDER BY id LIMIT 1', [clienteId],
  )[0];
  if (existente) return existente;

  const id = insertar('conversaciones', {
    cliente_id: clienteId,
    asunto: '',
    estado: 'abierta',
    ultimo_mensaje_en: '',
    ultimo_mensaje: '',
    total_mensajes: 0,
    creado_en: ahoraTexto(),
  });
  return consultar('SELECT * FROM conversaciones WHERE id = ?', [id])[0];
}

// Solo los que efectivamente salieron: los fallidos y los que están en cola
// no son parte de la conversación real.
const enviados = consultar(`
  SELECT w.*, c.nombre AS cliente_nombre
  FROM wa_mensajes w
  JOIN clientes c ON c.id = w.cliente_id
  WHERE w.cliente_id IS NOT NULL
    AND w.estado IN ('enviado', 'entregado', 'leido', 'respondido')
    AND NOT EXISTS (SELECT 1 FROM mensajes m WHERE m.wa_mensaje_id = w.id)
  ORDER BY w.creado_en, w.id
`);

const respuestas = consultar(`
  SELECT w.*, c.nombre AS cliente_nombre
  FROM wa_mensajes w
  JOIN clientes c ON c.id = w.cliente_id
  WHERE w.cliente_id IS NOT NULL
    AND w.respuesta <> ''
    AND NOT EXISTS (
      SELECT 1 FROM mensajes m
      WHERE m.conversacion_id IN (SELECT id FROM conversaciones WHERE cliente_id = w.cliente_id)
        AND m.autor_tipo = 'cliente'
        AND m.cuerpo = w.respuesta
    )
  ORDER BY COALESCE(NULLIF(w.respondido_en, ''), w.creado_en), w.id
`);

console.log(`  envíos a volcar      : ${enviados.length}`);
console.log(`  respuestas a volcar  : ${respuestas.length}`);
console.log(`  modo                : ${simular ? 'SIMULACIÓN (no escribe)' : 'APLICANDO'}`);

if (simular) {
  for (const w of enviados.slice(0, 5)) {
    console.log(`    → ${w.cliente_nombre} · ${String(w.enviado_en || w.creado_en)} · ${(w.cuerpo || '').split('\n')[0].slice(0, 50)}`);
  }
  if (enviados.length > 5) console.log(`    … y ${enviados.length - 5} más`);
  process.exit(0);
}

const tocadas = new Set();
let creados = 0;

transaccion(() => {
  for (const w of enviados) {
    const conversacion = conversacionDe(w.cliente_id);
    insertar('mensajes', {
      conversacion_id: conversacion.id,
      autor_tipo: 'admin',
      autor_id: null,
      autor_nombre: 'Administración',
      cuerpo: w.cuerpo || '',
      canal: 'whatsapp',
      interno: 0,
      creado_en: w.enviado_en || w.creado_en || ahoraTexto(),
      wa_mensaje_id: w.id,
    });
    tocadas.add(conversacion.id);
    creados += 1;
  }

  for (const w of respuestas) {
    const conversacion = conversacionDe(w.cliente_id);
    insertar('mensajes', {
      conversacion_id: conversacion.id,
      autor_tipo: 'cliente',
      autor_id: w.cliente_id,
      autor_nombre: w.cliente_nombre || 'Cliente',
      cuerpo: w.respuesta,
      canal: 'whatsapp',
      interno: 0,
      creado_en: w.respondido_en || w.creado_en || ahoraTexto(),
      wa_mensaje_id: null,
    });
    tocadas.add(conversacion.id);
    creados += 1;
  }

  for (const id of tocadas) recalcular(id);
});

console.log(`\n  mensajes creados: ${creados}`);
console.log(`  hilos ajustados : ${tocadas.size}`);

console.log('\n=== hilos resultantes ===');
for (const c of consultar(`
  SELECT cv.id, cl.nombre, cv.total_mensajes, cv.ultimo_mensaje_en
  FROM conversaciones cv JOIN clientes cl ON cl.id = cv.cliente_id
  ORDER BY cv.total_mensajes DESC LIMIT 10
`)) {
  console.log(`  #${c.id} ${String(c.nombre).padEnd(24)} ${String(c.total_mensajes).padStart(3)} mensajes · último ${c.ultimo_mensaje_en || '—'}`);
}
