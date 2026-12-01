// Mensajería interna: un hilo por cliente.
//
// La regla del negocio es que el cliente es de la empresa, no del profesional.
// Por eso el hilo es del cliente: administración lo ve entero, y el profesional
// solo entra a los hilos de clientes que atiende. Todo mensaje queda con autor.
//
// Las notas internas (interno = 1) no llegan nunca al cliente: las ve
// administración y el profesional que las escribió.

import * as db from '../db.js';
import {
  DIAS, ErrorApp, MESES, ahoraTexto, normalizarTelefono, parseFecha, texto, textoObligatorio, validar,
} from '../util.js';
import * as whatsapp from './whatsapp.js';
import * as correo from './correo.js';
import { basePublica, enlacePortal } from './token-portal.js';

const MAX_CUERPO = 4000;

// ------------------------------------------------------------------ alcance

export function esAdministracion(usuario) {
  return usuario && (usuario.rol === 'admin' || usuario.rol === 'recepcion');
}

/** El profesional solo accede a clientes con los que tiene o tuvo turnos. */
export function profesionalAtiende(profesionalId, clienteId) {
  if (!profesionalId || !clienteId) return false;
  return !!db.uno(
    'SELECT 1 AS si FROM turnos WHERE cliente_id = ? AND profesional_id = ? LIMIT 1',
    [clienteId, profesionalId],
  );
}

/** Lector actual: la bandeja de administración es compartida entre sus usuarios. */
function lector(usuario) {
  if (esAdministracion(usuario)) return { tipo: 'admin', id: 0 };
  return { tipo: 'profesional', id: Number(usuario.profesional_id) || 0 };
}

function exigirAcceso(conversacion, usuario) {
  if (esAdministracion(usuario)) return;
  if (usuario.rol !== 'profesional') {
    throw new ErrorApp('Tu rol no tiene acceso a la mensajería.', 403);
  }
  if (!profesionalAtiende(usuario.profesional_id, conversacion.cliente_id)) {
    throw new ErrorApp('Solo podés acceder a conversaciones de tus clientes.', 403);
  }
}

// ------------------------------------------------------------ conversaciones

export function conversacionDeCliente(clienteId, { crear = true } = {}) {
  const existente = db.uno('SELECT * FROM conversaciones WHERE cliente_id = ?', [clienteId]);
  if (existente) return existente;
  if (!crear) return null;

  const cliente = db.uno('SELECT id, nombre FROM clientes WHERE id = ?', [clienteId]);
  if (!cliente) throw new ErrorApp('El cliente no existe.', 404);

  const id = db.insertar('conversaciones', {
    cliente_id: clienteId,
    asunto: '',
    estado: 'abierta',
    ultimo_mensaje_en: '',
    ultimo_mensaje: '',
    total_mensajes: 0,
    creado_en: ahoraTexto(),
  });
  return db.uno('SELECT * FROM conversaciones WHERE id = ?', [id]);
}

/**
 * Agrega una nota al hilo sin pasar por un usuario: reservas online, avisos
 * del sistema y copia de lo que se envía por WhatsApp. Así Mensajes y Turnos
 * comparten el mismo hilo y el "1" del cliente tiene contexto.
 */
export function anotarEnHilo(clienteId, cuerpoCrudo, opciones = {}) {
  const cuerpo = texto(String(cuerpoCrudo || ''), 2000);
  if (!cuerpo) return null;

  const conversacion = conversacionDeCliente(clienteId);
  const id = db.insertar('mensajes', {
    conversacion_id: conversacion.id,
    autor_tipo: opciones.autorTipo === 'admin' ? 'admin' : 'sistema',
    autor_id: null,
    autor_nombre: texto(opciones.autorNombre || 'SalonPro', 80),
    cuerpo,
    canal: opciones.canal === 'whatsapp' || opciones.canal === 'email' ? opciones.canal : 'app',
    interno: 0,
    creado_en: ahoraTexto(),
    wa_mensaje_id: opciones.waMensajeId || null,
  });

  db.actualizar('conversaciones', conversacion.id, {
    ultimo_mensaje_en: ahoraTexto(),
    ultimo_mensaje: cuerpo.slice(0, 200),
    total_mensajes: Number(conversacion.total_mensajes || 0) + 1,
    estado: 'abierta',
  });

  return id;
}

export function listarConversaciones(usuario, filtros = {}) {
  const marca = lector(usuario);
  const donde = [];
  const params = [];

  if (!esAdministracion(usuario)) {
    donde.push('EXISTS (SELECT 1 FROM turnos t WHERE t.cliente_id = c.cliente_id AND t.profesional_id = ?)');
    params.push(Number(usuario.profesional_id) || 0);
  }
  if (filtros.estado === 'abierta' || filtros.estado === 'archivada') {
    donde.push('c.estado = ?');
    params.push(filtros.estado);
  }
  if (filtros.q) {
    donde.push('(LOWER(cl.nombre) LIKE ? OR LOWER(c.ultimo_mensaje) LIKE ?)');
    const patron = `%${String(filtros.q).toLowerCase()}%`;
    params.push(patron, patron);
  }

  const sql = `
    SELECT c.*, cl.nombre AS cliente_nombre, cl.telefono, cl.email,
           (SELECT COUNT(*) FROM mensajes m
             WHERE m.conversacion_id = c.id
               AND m.id > COALESCE(l.ultimo_leido_id, 0)
               AND NOT (m.autor_tipo = ? AND m.autor_id = ?)
               AND (m.interno = 0 OR ? = 'admin'
                    OR (m.autor_tipo = 'profesional' AND m.autor_id = ?))
           ) AS no_leidos,
           (SELECT p.nombre FROM turnos t
              JOIN profesionales p ON p.id = t.profesional_id
             WHERE t.cliente_id = c.cliente_id AND t.inicio >= ?
             ORDER BY t.inicio LIMIT 1) AS proximo_con
    FROM conversaciones c
    JOIN clientes cl ON cl.id = c.cliente_id
    LEFT JOIN conversacion_lecturas l
      ON l.conversacion_id = c.id AND l.lector_tipo = ? AND l.lector_id = ?
    ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''}
    ORDER BY (c.ultimo_mensaje_en = '') ASC, c.ultimo_mensaje_en DESC, c.id DESC
    LIMIT ?`;

  return db.consultar(sql, [
    marca.tipo, marca.id, marca.tipo, marca.id,
    ahoraTexto(),
    marca.tipo, marca.id,
    ...params,
    Math.min(Number(filtros.limite || 200), 500),
  ]).map((f) => ({ ...f, es_administracion: esAdministracion(usuario) }));
}

export function obtenerConversacion(id, usuario) {
  const fila = db.uno(
    `SELECT c.*, cl.nombre AS cliente_nombre, cl.telefono, cl.email, cl.notas AS cliente_notas
     FROM conversaciones c JOIN clientes cl ON cl.id = c.cliente_id
     WHERE c.id = ?`,
    [id],
  );
  if (!fila) throw new ErrorApp('La conversación no existe.', 404);
  exigirAcceso(fila, usuario);
  return fila;
}

export function archivar(id, usuario, valor = true) {
  obtenerConversacion(id, usuario);
  db.actualizar('conversaciones', id, { estado: valor ? 'archivada' : 'abierta' });
  return obtenerConversacion(id, usuario);
}

// ------------------------------------------------------------------ mensajes

export function listarMensajes(conversacionId, usuario, { desde = 0 } = {}) {
  obtenerConversacion(conversacionId, usuario);

  const verInternos = esAdministracion(usuario);
  const donde = ['m.conversacion_id = ?'];
  const params = [conversacionId];

  if (!verInternos) {
    donde.push("(m.interno = 0 OR (m.autor_tipo = 'profesional' AND m.autor_id = ?))");
    params.push(Number(usuario.profesional_id) || 0);
  }
  if (desde) { donde.push('m.id > ?'); params.push(Number(desde)); }

  return db.consultar(
    // Se trae el estado del envío de WhatsApp para poder mostrar si el mensaje
    // salió, se entregó, se leyó o falló.
    `SELECT m.*, w.estado AS wa_estado, w.ultimo_error AS wa_error
     FROM mensajes m
     LEFT JOIN wa_mensajes w ON w.id = m.wa_mensaje_id
     WHERE ${donde.join(' AND ')} ORDER BY m.id LIMIT 500`,
    params,
  ).map((m) => ({ ...m, interno: !!m.interno }));
}

/**
 * Envía un mensaje al hilo.
 * Devuelve { mensaje, aviso } donde aviso cuenta por qué canal se notificó.
 */
export function enviar(conversacionId, usuario, datos) {
  const conversacion = obtenerConversacion(conversacionId, usuario);
  const cuerpo = textoObligatorio(datos.cuerpo, 'mensaje', MAX_CUERPO);
  const interno = !!datos.interno;

  if (interno && !esAdministracion(usuario) && usuario.rol !== 'profesional') {
    throw new ErrorApp('No podés dejar notas internas.', 403);
  }

  const autor = esAdministracion(usuario)
    ? { tipo: 'admin', id: usuario.id, nombre: usuario.nombre || 'Administración' }
    : { tipo: 'profesional', id: Number(usuario.profesional_id), nombre: usuario.nombre || 'Profesional' };

  const id = db.insertar('mensajes', {
    conversacion_id: conversacionId,
    autor_tipo: autor.tipo,
    autor_id: autor.id,
    autor_nombre: autor.nombre,
    cuerpo,
    canal: 'app',
    interno: interno ? 1 : 0,
    creado_en: ahoraTexto(),
  });

  db.actualizar('conversaciones', conversacionId, {
    ultimo_mensaje_en: ahoraTexto(),
    ultimo_mensaje: interno ? `(nota interna) ${cuerpo.slice(0, 120)}` : cuerpo.slice(0, 200),
    total_mensajes: Number(conversacion.total_mensajes || 0) + 1,
    estado: 'abierta',
  });

  // Quien escribe ya leyó todo hasta acá.
  marcarLeida(conversacionId, usuario);

  const creado = db.uno('SELECT * FROM mensajes WHERE id = ?', [id]);
  let aviso = null;
  if (!interno && datos.avisar !== false) {
    aviso = avisarAlCliente(conversacion.cliente_id, cuerpo, autor.nombre);
    // Se guarda el envío de WhatsApp asociado para poder mostrar si el mensaje
    // se entregó y si el cliente lo leyó.
    if (aviso?.canal === 'whatsapp' && aviso.id) {
      db.actualizar('mensajes', id, { wa_mensaje_id: aviso.id });
    }
  }

  const actualizado = db.uno('SELECT * FROM mensajes WHERE id = ?', [id]);
  return { mensaje: { ...actualizado, interno: !!actualizado.interno }, aviso };
}

export function marcarLeida(conversacionId, usuario) {  const marca = lector(usuario);
  const maximo = db.numero(
    'SELECT COALESCE(MAX(id), 0) FROM mensajes WHERE conversacion_id = ?', [conversacionId],
  );
  const existente = db.uno(
    'SELECT ultimo_leido_id FROM conversacion_lecturas WHERE conversacion_id = ? AND lector_tipo = ? AND lector_id = ?',
    [conversacionId, marca.tipo, marca.id],
  );

  if (existente) {
    if (maximo > Number(existente.ultimo_leido_id)) {
      db.ejecutar(
        `UPDATE conversacion_lecturas SET ultimo_leido_id = ?, actualizado_en = ?
         WHERE conversacion_id = ? AND lector_tipo = ? AND lector_id = ?`,
        [maximo, ahoraTexto(), conversacionId, marca.tipo, marca.id],
      );
    }
  } else {
    db.insertar('conversacion_lecturas', {
      conversacion_id: conversacionId,
      lector_tipo: marca.tipo,
      lector_id: marca.id,
      ultimo_leido_id: maximo,
      actualizado_en: ahoraTexto(),
    });
  }
  return { ok: true, ultimo_leido_id: maximo };
}

/**
 * Mensaje escrito por el cliente desde su portal.
 * No hay sesión: la identidad ya la resolvió el token del portal.
 */
export function enviarDelCliente(conversacionId, cliente, cuerpoCrudo, opciones = {}) {
  const conversacion = db.uno('SELECT * FROM conversaciones WHERE id = ?', [conversacionId]);
  if (!conversacion) throw new ErrorApp('La conversación no existe.', 404);
  if (Number(conversacion.cliente_id) !== Number(cliente.id)) {
    throw new ErrorApp('Esa conversación no es tuya.', 403);
  }

  const cuerpo = textoObligatorio(cuerpoCrudo, 'mensaje', MAX_CUERPO);

  const id = db.insertar('mensajes', {
    conversacion_id: conversacionId,
    autor_tipo: 'cliente',
    autor_id: cliente.id,
    autor_nombre: cliente.nombre || 'Cliente',
    cuerpo,
    canal: opciones.canal === 'whatsapp' ? 'whatsapp' : 'app',
    interno: 0,
    creado_en: ahoraTexto(),
  });

  db.actualizar('conversaciones', conversacionId, {
    ultimo_mensaje_en: ahoraTexto(),
    ultimo_mensaje: cuerpo.slice(0, 200),
    total_mensajes: Number(conversacion.total_mensajes || 0) + 1,
    estado: 'abierta',
  });

  // El cliente leyó todo hasta acá, incluido lo suyo.
  const maximo = db.numero('SELECT COALESCE(MAX(id), 0) FROM mensajes WHERE conversacion_id = ?', [conversacionId]);
  const existente = db.uno(
    'SELECT ultimo_leido_id FROM conversacion_lecturas WHERE conversacion_id = ? AND lector_tipo = ? AND lector_id = ?',
    [conversacionId, 'cliente', cliente.id],
  );
  if (existente) {
    db.ejecutar(
      `UPDATE conversacion_lecturas SET ultimo_leido_id = ?, actualizado_en = ?
       WHERE conversacion_id = ? AND lector_tipo = ? AND lector_id = ?`,
      [maximo, ahoraTexto(), conversacionId, 'cliente', cliente.id],
    );
  } else {
    db.insertar('conversacion_lecturas', {
      conversacion_id: conversacionId,
      lector_tipo: 'cliente',
      lector_id: cliente.id,
      ultimo_leido_id: maximo,
      actualizado_en: ahoraTexto(),
    });
  }

  const creado = db.uno('SELECT * FROM mensajes WHERE id = ?', [id]);
  return { ...creado, interno: false };
}

/** Mensajes que puede ver el cliente: solo los no internos. */
export function mensajesParaCliente(conversacionId) {
  return db.consultar(
    `SELECT id, autor_tipo, autor_nombre, cuerpo, canal, creado_en
     FROM mensajes WHERE conversacion_id = ? AND interno = 0 ORDER BY id LIMIT 500`,
    [conversacionId],
  );
}

/**
 * Mensaje que llega por el webhook de WhatsApp: se busca la ficha del cliente
 * por el teléfono y se agrega al mismo hilo que ve administración.
 *
 * Si el número no tiene ficha, se crea una: es un cliente nuevo que escribió
 * por primera vez. Se guarda con el nombre del perfil de WhatsApp, o con el
 * teléfono si no lo expone.
 */
export function registrarEntranteWhatsapp({ telefono, cuerpo, nombre = '', crearSiFalta = true }) {
  const limpio = String(telefono || '').replace(/\D/g, '');
  const textoMensaje = texto(cuerpo, 4000);
  if (!limpio || !textoMensaje) return { omitido: 'mensaje vacío o sin remitente' };

  // Puede haber más de una ficha con el mismo número (una vieja de prueba y
  // una real, por ejemplo). Primero se busca coincidencia exacta del número
  // normalizado; si hay varias, gana la ficha más nueva.
  const clientes = db.consultar("SELECT * FROM clientes WHERE telefono <> '' ORDER BY id DESC");
  const normalizado = (valor) => normalizarTelefono(valor) || String(valor || '').replace(/\D/g, '');

  let cliente = clientes.find((c) => normalizado(c.telefono) === normalizado(limpio));
  let recienCreado = false;

  if (!cliente) {
    cliente = clientes.find((c) => {
      const t = String(c.telefono).replace(/\D/g, '');
      if (!t) return false;
      return t.endsWith(limpio.slice(-8)) || limpio.endsWith(t.slice(-8));
    });
  }

  if (!cliente) {
    if (!crearSiFalta) return { omitido: `no hay ficha con el teléfono ${limpio}` };
    const nombreFicha = texto(nombre, 120) || `Cliente ${limpio.slice(-4)}`;
    const nuevoId = db.insertar('clientes', {
      nombre: nombreFicha,
      telefono: limpio,
      acepta_whatsapp: 1,
      notas: 'Alta automática: escribió por WhatsApp sin ficha previa.',
      creado_en: ahoraTexto(),
    });
    cliente = db.uno('SELECT * FROM clientes WHERE id = ?', [nuevoId]);
    recienCreado = true;
  }

  const conversacion = conversacionDeCliente(cliente.id, { crear: true });
  const mensaje = enviarDelCliente(conversacion.id, cliente, textoMensaje, { canal: 'whatsapp' });

  // Contestar solo, para que el cliente no quede esperando. Nunca corta el
  // registro del mensaje: si falla, el mensaje entrante ya está guardado.
  let automatica = null;
  try {
    automatica = responderAutomatico(cliente);
  } catch (error) {
    automatica = { omitido: error.message };
  }

  return {
    cliente_id: cliente.id,
    cliente: cliente.nombre,
    conversacion_id: conversacion.id,
    mensaje_id: mensaje.id,
    nombre_whatsapp: nombre || '',
    recien_creado: recienCreado,
    auto_respuesta: automatica,
  };
}

/** ¿Estamos dentro del horario de atención del salón? */
function dentroDelHorario() {
  const ahora = new Date();
  const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  const fila = db.uno('SELECT abre, cierra, cerrado FROM horarios_negocio WHERE dia_semana = ?', [ahora.getDay()]);
  if (!fila || fila.cerrado) return false;
  return hora >= fila.abre && hora <= fila.cierra;
}

/**
 * Respuesta automática: contesta el primer mensaje de un cliente y después
 * espera `auto_respuesta_horas` antes de volver a hacerlo, para no repetir la
 * misma frase en cada línea que escribe.
 *
 * Es un mensaje de servicio (el cliente acaba de escribir), así que no necesita
 * plantilla y entra en la franja gratuita de Meta.
 */
export function responderAutomatico(cliente) {
  if (db.leerAjuste('auto_respuesta_activa', '1') !== '1') return { omitido: 'respuesta automática desactivada' };

  const plantilla = db.leerAjuste('auto_respuesta_texto', '');
  if (!plantilla.trim()) return { omitido: 'sin texto configurado' };

  if (db.leerAjuste('auto_respuesta_solo_fuera_horario', '0') === '1' && dentroDelHorario()) {
    return { omitido: 'estamos en horario de atención' };
  }

  const horas = Math.max(1, Number(db.leerAjuste('auto_respuesta_horas', '12')) || 12);
  const desde = new Date(Date.now() - horas * 60 * 60 * 1000);
  const desdeTexto = `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, '0')}-${String(desde.getDate()).padStart(2, '0')} `
    + `${String(desde.getHours()).padStart(2, '0')}:${String(desde.getMinutes()).padStart(2, '0')}`;

  const previa = db.uno(
    `SELECT id FROM wa_mensajes
     WHERE cliente_id = ? AND plantilla = 'auto_respuesta' AND creado_en >= ?
     ORDER BY id DESC LIMIT 1`,
    [cliente.id, desdeTexto],
  );
  if (previa) return { omitido: `ya se le contestó en las últimas ${horas} h` };
  if (!cliente.telefono || !cliente.acepta_whatsapp) return { omitido: 'el cliente no acepta WhatsApp' };

  const negocio = db.leerAjuste('nombre_negocio', 'el salón');
  const primerNombre = String(cliente.nombre || '').trim().split(/\s+/)[0] || '';
  let cuerpo = plantilla
    .replaceAll('{nombre}', primerNombre)
    .replaceAll('{negocio}', negocio)
    .replace(/\s+!/g, '!')
    .trim();

  // Si todavía no tiene turno, se le ofrece pedirlo en el mismo mensaje.
  // Si ya tiene uno, no se lo invita a reservar de nuevo.
  // El mensaje se adapta al turno del cliente: si no tiene, se lo invita a
  // pedirlo; si lo tiene pendiente, se le avisa quién lo confirma; si ya está
  // confirmado, se le recuerda cuándo es.
  if (db.leerAjuste('auto_respuesta_incluir_turno', '1') === '1') {
    const turno = db.uno(
      `SELECT t.inicio, t.estado, p.nombre AS profesional
       FROM turnos t LEFT JOIN profesionales p ON p.id = t.profesional_id
       WHERE t.cliente_id = ? AND t.inicio >= ? AND t.estado IN ('pendiente', 'confirmado')
       ORDER BY t.inicio LIMIT 1`,
      [cliente.id, ahoraTexto()],
    );

    const rellenar = (textoBase, extra = {}) => String(textoBase || '')
      .replaceAll('{nombre}', primerNombre)
      .replaceAll('{negocio}', negocio)
      .replaceAll('{enlace}', `${basePublica()}/reservar`)
      .replaceAll('{profesional}', extra.profesional || 'el profesional')
      .replaceAll('{fecha}', extra.fecha || '')
      .replaceAll('{hora}', extra.hora || '')
      .trim();

    let agregado = '';
    if (!turno) {
      agregado = rellenar(db.leerAjuste('auto_respuesta_texto_turno', ''));
    } else {
      const cuando = parseFecha(turno.inicio);
      const datos = {
        profesional: turno.profesional || 'el profesional',
        fecha: cuando ? `${DIAS[cuando.getDay()]} ${cuando.getDate()} de ${MESES[cuando.getMonth()]}` : '',
        hora: turno.inicio.slice(11, 16),
      };
      const clave = turno.estado === 'pendiente' ? 'auto_respuesta_texto_pendiente' : 'auto_respuesta_texto_confirmado';
      agregado = rellenar(db.leerAjuste(clave, ''), datos);
    }

    if (agregado) cuerpo += `\n\n${agregado}`;
  }

  const mensaje = whatsapp.encolar({
    clienteId: cliente.id,
    para: cliente.telefono,
    plantilla: 'auto_respuesta',
    cuerpo,
  });

  // También queda en el hilo, para que administración vea qué se contestó.
  const conversacion = conversacionDeCliente(cliente.id, { crear: true });
  db.insertar('mensajes', {
    conversacion_id: conversacion.id,
    autor_tipo: 'sistema',
    autor_id: null,
    autor_nombre: 'Respuesta automática',
    cuerpo,
    canal: 'whatsapp',
    interno: 0,
    creado_en: ahoraTexto(),
    wa_mensaje_id: mensaje.id,
  });
  actualizarResumenDe(conversacion.id, cuerpo);

  return { canal: 'whatsapp', id: mensaje.id };
}

/** Deja el resumen del hilo en sintonía después de insertar un mensaje. */
function actualizarResumenDe(conversacionId, cuerpo) {
  const total = db.numero('SELECT COUNT(*) FROM mensajes WHERE conversacion_id = ?', [conversacionId]);
  db.actualizar('conversaciones', conversacionId, {
    ultimo_mensaje_en: ahoraTexto(),
    ultimo_mensaje: String(cuerpo || '').slice(0, 200),
    total_mensajes: total,
  });
}

// ------------------------------------------------------------------- avisos

/**
 * Avisa al cliente de que tiene un mensaje: WhatsApp si hay teléfono, email como
 * respaldo. Es solo el aviso; el mensaje vive en la app.
 */
function avisarAlCliente(clienteId, cuerpo, autorNombre) {
  const cliente = db.uno('SELECT * FROM clientes WHERE id = ?', [clienteId]);
  if (!cliente) return { omitido: 'El cliente no existe.' };

  // Ahorro: el límite de avisos por WhatsApp se aplica solo cuando el cliente
  // está FUERA de la ventana de 24 h (ahí el mensaje cuesta plantilla). Dentro
  // de la ventana el texto es gratis, así que se avisa siempre.
  const ventana = whatsapp.ventanaAbierta(cliente.id);
  const horasAviso = Number(db.leerAjuste('wa_aviso_mensaje_horas', '6'));
  if (!ventana && horasAviso > 0) {
    const desde = new Date(Date.now() - horasAviso * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    const limite = `${desde.getFullYear()}-${p(desde.getMonth() + 1)}-${p(desde.getDate())} ${p(desde.getHours())}:${p(desde.getMinutes())}`;
    const reciente = db.uno(
      "SELECT id FROM wa_mensajes WHERE cliente_id = ? AND plantilla = 'mensaje_nuevo' AND creado_en >= ? ORDER BY id DESC LIMIT 1",
      [cliente.id, limite],
    );
    if (reciente) return { omitido: 'Ya se avisó por WhatsApp hace menos de ' + horasAviso + ' h.' };
  }

  const resumen = cuerpo.length > 120 ? `${cuerpo.slice(0, 117)}…` : cuerpo;

  // El link del portal es la llave del cliente: entra sin contraseña y responde
  // ahí. Si no se pudo generar, el aviso igual sale, sin enlace.
  let enlace = '';
  try { enlace = enlacePortal(cliente.id); } catch { enlace = ''; }

  const negocio = db.leerAjuste('nombre_negocio', 'el salón');
  const textoAviso = [
    `${autorNombre} te escribió desde ${negocio}:`,
    '',
    `"${resumen}"`,
    '',
    enlace
      ? `Respondé desde tu cuenta (un toque, sin contraseña):\n${enlace}`
      : 'Respondé este mensaje y te contestamos.',
  ].join('\n');

  if (cliente.telefono && cliente.acepta_whatsapp) {
    try {
      const mensaje = whatsapp.encolar({
        clienteId: cliente.id,
        para: cliente.telefono,
        plantilla: 'mensaje_nuevo',
        cuerpo: textoAviso,
        // Variables para la plantilla de Meta, en el orden que ella espera.
        datos: { negocio, autor: autorNombre, resumen, enlace },
      });
      return { canal: 'whatsapp', id: mensaje.id };
    } catch (error) {
      // Si WhatsApp falla se intenta el correo, no se corta el envío.
      const motivoWhatsApp = error.message;
      const porCorreo = intentarCorreo(cliente, textoAviso);
      return porCorreo || { omitido: motivoWhatsApp };
    }
  }

  const porCorreo = intentarCorreo(cliente, textoAviso);
  if (porCorreo) return porCorreo;

  return { omitido: 'El cliente no tiene teléfono ni correo cargado.' };
}

function intentarCorreo(cliente, cuerpo) {
  if (!cliente.email || !cliente.email.includes('@')) return null;
  try {
    const mensaje = correo.encolar({
      clienteId: cliente.id,
      para: cliente.email,
      asunto: 'Tenés un mensaje nuevo',
      cuerpo,
      plantilla: 'mensaje_nuevo',
    });
    return { canal: 'email', id: mensaje.id };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ resumen

export function resumen(usuario) {
  const conversaciones = listarConversaciones(usuario, { limite: 500 });
  const abiertas = conversaciones.filter((c) => c.estado === 'abierta');
  return {
    total: conversaciones.length,
    abiertas: abiertas.length,
    archivadas: conversaciones.length - abiertas.length,
    sin_leer: conversaciones.reduce((suma, c) => suma + Number(c.no_leidos || 0), 0),
    con_mensajes: conversaciones.filter((c) => Number(c.total_mensajes) > 0).length,
  };
}
