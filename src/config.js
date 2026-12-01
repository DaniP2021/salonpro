// Configuración de la aplicación.
// Todo se puede sobreescribir por variable de entorno. Nunca se guardan secretos
// en la base: la base guarda el *nombre* de la variable que contiene el token.

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_DATOS = process.env.SALON_DATA_DIR
  ? path.resolve(process.env.SALON_DATA_DIR)
  : path.join(RAIZ, 'data');
export const DIR_PUBLICO = path.join(RAIZ, 'public');

export const PUERTO = Number(process.env.SALON_PORT || 8000);
export const HOST = process.env.SALON_HOST || '127.0.0.1';

/**
 * Dirección que se usa en los enlaces que salen hacia afuera (WhatsApp, email).
 * Si no se define SALON_BASE_URL y la app escucha en toda la red, se toma la IP
 * de Tailscale (100.x, fija) porque una dirección 127.0.0.1 no le sirve a nadie
 * que reciba el link en su celular.
 */
function direccionPublica() {
  if (HOST !== '0.0.0.0' && HOST !== '::') return `http://${HOST}:${PUERTO}`;

  const candidatas = [];
  for (const nombre of Object.keys(os.networkInterfaces())) {
    for (const datos of os.networkInterfaces()[nombre] || []) {
      if (String(datos.family) !== 'IPv4' || datos.internal) continue;
      const ip = String(datos.address);
      if (ip.startsWith('169.254.')) continue;
      candidatas.push(ip);
    }
  }
  const tailscale = candidatas.find((ip) => ip.startsWith('100.'));
  const elegida = tailscale || candidatas[0] || '127.0.0.1';
  return `http://${elegida}:${PUERTO}`;
}

export const URL_BASE = (process.env.SALON_BASE_URL || direccionPublica()).replace(/\/+$/, '');

export const RUTA_DB = process.env.SALON_DB
  ? path.resolve(process.env.SALON_DB)
  : path.join(DIR_DATOS, 'salon.db');

/** Horas de validez de una sesión. */
export const HORAS_SESION = Number(process.env.SALON_SESION_HORAS || 12);
/** Minutos de validez de un enlace de confirmación enviado al cliente. */
export const HORAS_ENLACE_CONFIRMACION = Number(process.env.SALON_ENLACE_HORAS || 72);
/** Cada cuántos segundos el despachador revisa la cola de WhatsApp. */
export const INTERVALO_DESPACHO_MS = Number(process.env.SALON_DESPACHO_MS || 30000);
/** Si es "0", el despachador automático no arranca (útil en pruebas). */
export const DESPACHO_ACTIVO = process.env.SALON_DESPACHO !== '0';

export function asegurarDirectorios() {
  for (const d of [DIR_DATOS]) {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  }
}

/**
 * Secreto para firmar enlaces de confirmación.
 * Se lee de SALON_SECRET; si no existe, se genera una vez en data/secreto.key
 * con permisos restringidos. No se versiona y no se expone por API.
 */
export function secreto() {
  if (process.env.SALON_SECRET) return process.env.SALON_SECRET;
  asegurarDirectorios();
  const archivo = path.join(DIR_DATOS, 'secreto.key');
  if (fs.existsSync(archivo)) {
    const s = fs.readFileSync(archivo, 'utf8').trim();
    if (s.length >= 32) return s;
  }
  const nuevo = crypto.randomBytes(48).toString('base64url');
  fs.writeFileSync(archivo, nuevo, { mode: 0o600 });
  return nuevo;
}

/** Credenciales de WhatsApp: se resuelven por variable de entorno, nunca por base. */
export function tokenWhatsApp(nombreVariable) {
  if (!nombreVariable) return null;
  const valor = process.env[nombreVariable];
  return valor && valor.trim() ? valor.trim() : null;
}

export const CONFIG_POR_DEFECTO = {
  nombre_negocio: 'Salón de Belleza',
  rubro: 'mixto',
  moneda: 'ARS',
  simbolo: '$',
  zona_horaria: 'America/Argentina/Buenos_Aires',
  direccion: '',
  telefono: '',
  instagram: '',
  // Apagada por defecto: la página pública no se expone hasta que el salón
  // la active a propósito desde Ajustes.
  web_publica_activa: '0',
  slot_min: '15',
  recordatorio_24h: '1',
  recordatorio_2h: '1',
  // Ahorro de WhatsApp: el aviso al profesional y la frecuencia de avisos por
  // mensaje nuevo vienen apagados/limitados para no gastar plantillas.
  wa_aviso_profesional: '0',
  wa_aviso_mensaje_horas: '6',
  propina_para_profesional: '1',
  reserva_publica_min_horas: '2',
  reserva_publica_max_dias: '45',
  reserva_requiere_confirmacion: '1',
  mensaje_bienvenida: '',
  // Texto que se envía al cliente cuando sus mensajes habían fallado y el canal
  // vuelve a funcionar. {nombre} y {negocio} se reemplazan solos.
  mensaje_recuperacion:
    'Hola {nombre}! Tuvimos un problema técnico y nuestros mensajes anteriores no te estaban llegando. '
    + 'Ya está solucionado. Perdón por la demora y quedo a tu disposición.',
  recuperacion_activa: '1',
  // Respuesta automática: contesta sola el primer mensaje de un cliente y después
  // espera unas horas antes de volver a hacerlo, para no repetir en cada línea.
  auto_respuesta_activa: '1',
  auto_respuesta_horas: '12',
  auto_respuesta_texto:
    'Hola {nombre}! Gracias por escribir a {negocio}. En breve te respondemos por acá.',
  // Solo contesta fuera del horario de atención si está en '1`.
  auto_respuesta_solo_fuera_horario: '0',
  // Si el cliente no tiene turno, se le ofrece pedirlo en el mismo mensaje.
  auto_respuesta_incluir_turno: '1',
  auto_respuesta_texto_turno: 'Podés pedir tu turno cuando quieras acá: {enlace}',
  // Con un turno pedido pero sin confirmar: se avisa quién lo confirma.
  auto_respuesta_texto_pendiente:
    'Tu turno del {fecha} a las {hora} quedó pendiente de confirmación. '
    + '{profesional} te lo confirma a la brevedad.',
  // Con el turno ya confirmado: se le recuerda cuándo es.
  auto_respuesta_texto_confirmado:
    'Te esperamos el {fecha} a las {hora} con {profesional}. Si necesitás cambiarlo, respondé este mensaje.',
  // Dirección pública para los enlaces que se envían (WhatsApp, email).
  // Vacío = se detecta automáticamente. Para que el cliente pueda tocar el
  // enlace hace falta un dominio con HTTPS.
  url_publica: '',
  // Token que Meta usa para verificar el webhook. Se genera solo la primera vez.
  wa_verify_token: '',
  // Correo
  correo_activo: '0',
  correo_confirmacion_cliente: '1',
  correo_aviso_profesional: '1',
  correo_recordatorio: '1',
};
