// Respuesta automática: cuando un cliente escribe, la app contesta sola una vez
// y espera antes de volver a hacerlo.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'salon-auto-'));
process.env.SALON_DB = path.join(carpeta, 'prueba.db');
process.env.SALON_DESPACHO = '0';

const db = await import('../src/db.js');
const mensajeria = await import('../src/dominio/mensajeria.js');
const { ahoraTexto } = await import('../src/util.js');

db.inicializar();
db.guardarAjustes({ nombre_negocio: 'Estudio Lumen' });

let contador = 0;
function clienteNuevo(nombre = 'Ana Morena') {
  contador += 1;
  const telefono = `54911000000${String(contador).padStart(2, '0')}`;
  const id = db.insertar('clientes', {
    nombre, telefono, acepta_whatsapp: 1, creado_en: ahoraTexto(),
  });
  return db.uno('SELECT * FROM clientes WHERE id = ?', [id]);
}

test('contesta sola al primer mensaje del cliente', () => {
  const cliente = clienteNuevo();
  const r = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola!' });

  assert.ok(r.auto_respuesta?.id, 'tendría que generar el envío automático');
  const envio = db.uno('SELECT * FROM wa_mensajes WHERE id = ?', [r.auto_respuesta.id]);
  assert.equal(envio.plantilla, 'auto_respuesta');
  assert.equal(envio.estado, 'en_cola');
  assert.match(envio.cuerpo, /Estudio Lumen/, 'usa el nombre del salón');
  assert.ok(!envio.cuerpo.includes('{nombre}'), 'las variables se reemplazan');

  // Y queda registrada en el hilo como mensaje del sistema.
  const enHilo = db.consultar(
    "SELECT * FROM mensajes WHERE conversacion_id = ? AND autor_tipo = 'sistema'", [r.conversacion_id],
  );
  assert.equal(enHilo.length, 1);
  assert.equal(enHilo[0].autor_nombre, 'Respuesta automática');
});

test('no repite la respuesta en el mismo rato', () => {
  const cliente = clienteNuevo('Beto Prueba');
  const primero = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola' });
  assert.ok(primero.auto_respuesta?.id);

  const segundo = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola?' });
  assert.match(segundo.auto_respuesta?.omitido || '', /últimas 12 h/);
});

test('vuelve a contestar cuando pasó el tiempo de espera', () => {
  const cliente = clienteNuevo('Caro Prueba');
  const primero = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola' });

  // Se envejece el envío anterior más allá de la espera configurada.
  db.ejecutar('UPDATE wa_mensajes SET creado_en = ? WHERE id = ?', ['2020-01-01 10:00', primero.auto_respuesta.id]);

  const segundo = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Sigo esperando' });
  assert.ok(segundo.auto_respuesta?.id, 'pasadas las horas, contesta de nuevo');
});

test('se puede desactivar', () => {
  db.guardarAjustes({ auto_respuesta_activa: '0' });
  const cliente = clienteNuevo('Dani Prueba');
  const r = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola' });
  assert.match(r.auto_respuesta?.omitido || '', /desactivada/);
  db.guardarAjustes({ auto_respuesta_activa: '1' });
});

test('no contesta si el cliente no acepta WhatsApp', () => {
  contador += 1;
  const telefono = `54911000000${String(contador).padStart(2, '0')}`;
  const id = db.insertar('clientes', {
    nombre: 'Euge Prueba', telefono, acepta_whatsapp: 0, creado_en: ahoraTexto(),
  });
  const cliente = db.uno('SELECT * FROM clientes WHERE id = ?', [id]);

  const r = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola' });
  assert.match(r.auto_respuesta?.omitido || '', /no acepta WhatsApp/);
});

test('el texto se puede personalizar', () => {
  db.guardarAjustes({ auto_respuesta_texto: '¡Hola {nombre}! Escribinos y te ayudamos. — {negocio}' });
  const cliente = clienteNuevo('Fabi Prueba');
  const r = mensajeria.registrarEntranteWhatsapp({ telefono: cliente.telefono, cuerpo: 'Hola' });

  const envio = db.uno('SELECT cuerpo FROM wa_mensajes WHERE id = ?', [r.auto_respuesta.id]);
  assert.match(envio.cuerpo, /^¡Hola Fabi!/, 'usa solo el primer nombre');
  assert.match(envio.cuerpo, /Estudio Lumen/);
  db.guardarAjustes({ auto_respuesta_texto: 'Hola {nombre}! Gracias por escribir a {negocio}. En breve te respondemos por acá.' });
});

test.after(() => {
  try { fs.rmSync(carpeta, { recursive: true, force: true }); } catch { /* nada */ }
});
