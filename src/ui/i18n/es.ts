/** Diccionario por defecto. Las claves de los demás idiomas salen de aquí. */
export const es = {
  "seo.defaultDescription":
    "Tienda pequeña de piezas hechas por talleres. Tú cobras aquí y el proveedor envía a casa del cliente.",
  "shell.skip": "Saltar al contenido",
  "shell.announcement": "El taller envía directo a casa · 3 a 7 días · envío gratis desde 50 €",
  "shell.menu": "Menú",
  "shell.nav.main": "Principal",
  "shell.nav.catalog": "Catálogo",
  "shell.nav.track": "Seguimiento",
  "shell.nav.cart": "Cesta",
  "shell.nav.cartCount": "Cesta ({count})",
  "shell.footer.tagline": "No hay almacén. Cobras el pedido y el taller lo manda a casa del cliente.",
  "shell.footer.track": "Seguir un pedido",
  "shell.footer.panel": "Panel",
  "shell.footer.legal": "Información legal",
  "shell.footer.links": "Enlaces",
  "shell.footer.cookies": "Configurar cookies",
  "shell.footer.demo": "Demo: lo que vendas aquí se guarda solo en este navegador.",
  "shell.cartStatus": "{count} artículos en la cesta",
  "shell.loading": "Cargando…",
  "shell.language": "Idioma",

  "newsletter.title": "Novedades por correo",
  "newsletter.intro": "Un correo de vez en cuando con piezas nuevas. Sin spam.",
  "newsletter.email": "Tu correo",
  "newsletter.consent": "Acepto recibir novedades por correo. Puedo darme de baja cuando quiera.",
  "newsletter.privacy": "Más información en la política de privacidad",
  "newsletter.submit": "Apuntarme",
  "newsletter.sending": "Enviando…",
  "newsletter.done": "Listo, te hemos apuntado.",
  "newsletter.pending": "Te hemos enviado un correo: pulsa el enlace para confirmar tu alta.",
  "newsletterResult.confirmado.title": "Alta confirmada",
  "newsletterResult.confirmado.text": "Gracias, ya estás apuntado. Cada correo trae un enlace para darte de baja.",
  "newsletterResult.baja.title": "Baja realizada",
  "newsletterResult.baja.text": "Te hemos dado de baja y no recibirás más correos. Puedes volver a apuntarte cuando quieras.",
  "newsletterResult.error.title": "Enlace no válido",
  "newsletterResult.error.text": "El enlace no es válido o ya se usó. Si quieres apuntarte, hazlo de nuevo desde el pie de la tienda.",
  "newsletterResult.back": "Ir al catálogo",
  "newsletter.error": "No hemos podido apuntarte.",

  "cookies.title": "Cookies y almacenamiento",
  "cookies.text":
    "Usamos almacenamiento técnico imprescindible (cesta y preferencias). Solo activamos la analítica si la aceptas.",
  "cookies.accept": "Aceptar",
  "cookies.reject": "Rechazar",
  "cookies.configure": "Configurar",
  "cookies.save": "Guardar elección",
  "cookies.necessary": "Necesarias",
  "cookies.necessaryText": "Guardan la cesta y esta elección. Siempre activas.",
  "cookies.analytics": "Analítica",
  "cookies.analyticsText": "Estadísticas de uso para mejorar la tienda. Desactivada hasta que la aceptes.",
  "cookies.more": "Política de cookies",

  "legal.draftNotice":
    "Plantilla orientativa. Un profesional debe revisar este texto antes de publicar la tienda.",
  "legal.missing": "Faltan datos del titular ({fields}). Complétalos en la instalación o en Ajustes.",
  "legal.notFound": "Esa página legal no existe.",
  "legal.back": "Volver a la tienda",
  "legal.updated": "Última revisión de la plantilla: {date}",
} as const;

export type MessageKey = keyof typeof es;
export type Dictionary = Record<MessageKey, string>;
