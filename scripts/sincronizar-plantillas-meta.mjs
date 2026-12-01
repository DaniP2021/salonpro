// Mapea las plantillas aprobadas de Meta a las de la app.
// Uso: node sincronizar-plantillas-meta.mjs <ruta salon.db>
// Requiere TOKEN en el entorno y haberse capturado wa_waba_id.

import { DatabaseSync } from 'node:sqlite';

const rutaDb = process.argv[2];
const token = process.env.TOKEN;
if (!rutaDb || !token) {
  console.log('Falta la ruta de la base o el token.');
  process.exit(2);
}

const db = new DatabaseSync(rutaDb);
const waba = db.prepare("SELECT valor FROM ajustes WHERE clave = 'wa_waba_id'").get()?.valor;
if (!waba) {
  console.log('Falta wa_waba_id: mandá un WhatsApp al salón para que el webhook lo capture.');
  process.exit(3);
}

const mapa = {
  turno_confirmacion: 'cliente,negocio,fecha,hora,profesional',
  mensaje_nuevo: 'negocio,autor,resumen,enlace',
  recordatorio_2h: 'cliente,negocio,hora,profesional',
  recordatorio_24h: 'cliente,negocio,fecha,hora,profesional',
  turno_confirmado: 'cliente,negocio,fecha,hora,profesional',
  turno_cancelado: 'cliente,fecha,hora,negocio',
  turno_reprogramado: 'cliente,negocio,fecha,hora,profesional',
  profesional_nuevo_turno: 'profesional,fecha,hora,cliente_completo,link_app',
  recuperacion: '',
};

const r = await fetch(`https://graph.facebook.com/v21.0/${waba}/message_templates?fields=name,status,language&limit=100`, {
  headers: { Authorization: `Bearer ${token}` },
  signal: AbortSignal.timeout(25000),
});
const datos = await r.json().catch(() => ({}));
if (!r.ok) {
  console.log('Meta respondió', r.status, JSON.stringify(datos).slice(0, 240));
  process.exit(4);
}

const porNombre = new Map((datos.data || []).map((p) => [p.name, p]));
const actualizar = db.prepare('UPDATE wa_plantillas SET meta_nombre = ?, meta_idioma = ?, meta_variables = ? WHERE clave = ?');

let mapeadas = 0;
for (const [clave, variables] of Object.entries(mapa)) {
  const p = porNombre.get(clave);
  if (p && p.status === 'APPROVED') {
    actualizar.run(clave, p.language || 'es_AR', variables, clave);
    console.log('mapeada:', clave, '->', p.language);
    mapeadas++;
  } else {
    console.log('pendiente:', clave, '->', p ? p.status : 'no existe');
  }
}

console.log(`\n${mapeadas} plantillas mapeadas.`);
db.close();
