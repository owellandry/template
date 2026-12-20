import type { Brand } from "@/domain/shared/brand";

/**
 * Plantillas de textos legales para una tienda en España (LSSI-CE, RGPD/LOPDGDD,
 * derecho de desistimiento de 14 días). Son un punto de partida: tienen que
 * revisarlas un profesional antes de publicar la tienda.
 */
export const LEGAL_SLUGS = ["terminos", "privacidad", "cookies", "aviso-legal", "devoluciones"] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDocument = {
  slug: LegalSlug;
  title: string;
  summary: string;
  sections: LegalSection[];
};

export function isLegalSlug(value: string | undefined): value is LegalSlug {
  return !!value && (LEGAL_SLUGS as readonly string[]).includes(value);
}

export const legalLinks: ReadonlyArray<{ slug: LegalSlug; label: string }> = [
  { slug: "terminos", label: "Términos y condiciones" },
  { slug: "privacidad", label: "Privacidad" },
  { slug: "cookies", label: "Cookies" },
  { slug: "aviso-legal", label: "Aviso legal" },
  { slug: "devoluciones", label: "Devoluciones" },
];

export function legalPath(slug: LegalSlug): string {
  return `/legal/${slug}`;
}

const PLACEHOLDER = "[completa este dato en Ajustes]";

/** Datos del titular, con un marcador visible si falta alguno. */
export function holder(brand: Brand) {
  return {
    name: brand.legalName.trim() || brand.name.trim() || PLACEHOLDER,
    taxId: brand.taxId.trim() || PLACEHOLDER,
    address: brand.address.trim() || PLACEHOLDER,
    email: brand.supportEmail.trim() || PLACEHOLDER,
    shop: brand.name.trim() || PLACEHOLDER,
  };
}

/** Datos fiscales que faltan, para avisar al administrador. */
export function missingLegalData(brand: Brand): string[] {
  const missing: string[] = [];
  if (!brand.legalName.trim()) missing.push("razón social");
  if (!brand.taxId.trim()) missing.push("NIF/CIF");
  if (!brand.address.trim()) missing.push("dirección");
  return missing;
}

export function legalDocument(slug: LegalSlug, brand: Brand): LegalDocument {
  const h = holder(brand);
  switch (slug) {
    case "aviso-legal":
      return {
        slug,
        title: "Aviso legal",
        summary: "Quién es el titular de esta tienda y bajo qué condiciones se usa el sitio.",
        sections: [
          {
            heading: "Datos del titular",
            paragraphs: [
              "En cumplimiento de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE), se informa de los datos del titular del sitio:",
              `Titular: ${h.name}. NIF/CIF: ${h.taxId}. Domicilio: ${h.address}. Correo de contacto: ${h.email}.`,
            ],
          },
          {
            heading: "Objeto",
            paragraphs: [
              `${h.shop} es una tienda en línea que ofrece piezas elaboradas por talleres proveedores. El acceso y uso del sitio implica aceptar este aviso legal.`,
            ],
          },
          {
            heading: "Propiedad intelectual",
            paragraphs: [
              "Los textos, imágenes, marcas y diseño del sitio pertenecen al titular o a sus licenciantes. No se permite su reproducción o distribución sin autorización expresa.",
            ],
          },
          {
            heading: "Responsabilidad",
            paragraphs: [
              "El titular procura que la información sea exacta y esté actualizada, pero no garantiza la ausencia de errores ni la disponibilidad continua del servicio.",
            ],
          },
          {
            heading: "Legislación y jurisdicción",
            paragraphs: [
              "Este sitio se rige por la legislación española. Si eres consumidor, podrás acudir a los tribunales de tu domicilio. También puedes usar la plataforma europea de resolución de litigios en línea: https://ec.europa.eu/consumers/odr.",
            ],
          },
        ],
      };
    case "privacidad":
      return {
        slug,
        title: "Política de privacidad",
        summary: "Qué datos personales tratamos, para qué y qué derechos tienes.",
        sections: [
          {
            heading: "Responsable del tratamiento",
            paragraphs: [
              `${h.name}, NIF/CIF ${h.taxId}, con domicilio en ${h.address}. Contacto: ${h.email}.`,
            ],
          },
          {
            heading: "Datos que tratamos y finalidad",
            paragraphs: [
              "Gestión de pedidos: nombre, correo, teléfono y dirección de entrega, para cobrar el pedido, enviarlo y atender incidencias. Base jurídica: ejecución del contrato (art. 6.1.b RGPD).",
              "Seguimiento de pedidos y atención al cliente: correo y número de pedido. Base jurídica: ejecución del contrato e interés legítimo.",
              "Newsletter: tu correo, solo si marcas la casilla de consentimiento. Base jurídica: consentimiento (art. 6.1.a RGPD). Puedes retirarlo en cualquier momento.",
              "Obligaciones legales: conservamos los datos de facturación el tiempo que exige la normativa fiscal y mercantil.",
            ],
          },
          {
            heading: "Destinatarios",
            paragraphs: [
              "Para enviarte el pedido, compartimos tu nombre, dirección y teléfono con el taller proveedor y con el transportista. Usamos proveedores de alojamiento y base de datos (Cloudflare, Supabase) que actúan como encargados del tratamiento. No vendemos tus datos.",
            ],
          },
          {
            heading: "Conservación",
            paragraphs: [
              "Conservamos los datos mientras dure la relación comercial y, después, durante los plazos de prescripción legal. Los datos de la newsletter, hasta que te des de baja.",
            ],
          },
          {
            heading: "Tus derechos",
            paragraphs: [
              `Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a ${h.email}. Si consideras que no tratamos tus datos correctamente, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).`,
            ],
          },
        ],
      };
    case "cookies":
      return {
        slug,
        title: "Política de cookies",
        summary: "Qué almacenamos en tu navegador y cómo puedes cambiarlo.",
        sections: [
          {
            heading: "Qué usamos",
            paragraphs: [
              "Almacenamiento técnico (necesario): guarda tu cesta, tu último pedido y tu elección sobre cookies. No requiere consentimiento porque es imprescindible para prestar el servicio que pides.",
              "Analítica (opcional): solo si la tienda tiene una herramienta de analítica activada y tú la aceptas. Hasta entonces no se carga ni se guarda nada.",
            ],
          },
          {
            heading: "Cómo cambiar tu elección",
            paragraphs: [
              "Puedes aceptar, rechazar o configurar las cookies opcionales desde el aviso que aparece al entrar. Para volver a cambiarlo, usa el enlace «Configurar cookies» del pie de página. También puedes borrar los datos del sitio desde los ajustes de tu navegador.",
            ],
          },
          {
            heading: "Responsable",
            paragraphs: [`${h.name}, ${h.address}. Contacto: ${h.email}.`],
          },
        ],
      };
    case "devoluciones":
      return {
        slug,
        title: "Política de devoluciones y desistimiento",
        summary: "Tienes 14 días para devolver tu pedido sin dar explicaciones.",
        sections: [
          {
            heading: "Derecho de desistimiento",
            paragraphs: [
              "Como consumidor, tienes derecho a desistir de la compra en un plazo de 14 días naturales desde que recibes el pedido, sin necesidad de justificación (Real Decreto Legislativo 1/2007, Ley General para la Defensa de los Consumidores y Usuarios).",
              `Para ejercerlo, comunícalo de forma inequívoca a ${h.email} indicando tu número de pedido. Puedes usar cualquier medio por escrito; no hace falta un formulario concreto.`,
            ],
          },
          {
            heading: "Cómo devolver el producto",
            paragraphs: [
              "Te indicaremos la dirección de devolución. Debes enviar el producto en un máximo de 14 días desde que nos comunicas el desistimiento. Los gastos directos de devolución corren por tu cuenta, salvo que el producto llegue defectuoso o sea distinto del pedido.",
              "El producto debe devolverse en buen estado y con su embalaje. Respondes de la disminución de valor causada por un uso distinto al necesario para comprobarlo.",
            ],
          },
          {
            heading: "Reembolso",
            paragraphs: [
              "Te devolveremos el importe del pedido, incluidos los gastos de envío estándar, en un máximo de 14 días desde que recibamos tu comunicación, por el mismo medio de pago que usaste. Podemos esperar a recibir el producto o a que acredites su envío.",
            ],
          },
          {
            heading: "Excepciones",
            paragraphs: [
              "No se aplica el desistimiento a productos confeccionados conforme a tus especificaciones o claramente personalizados, ni a productos precintados que no sean aptos para su devolución por razones de higiene una vez abiertos.",
            ],
          },
          {
            heading: "Producto defectuoso",
            paragraphs: [
              "Si el producto no es conforme, tienes derecho a su reparación, sustitución, rebaja del precio o resolución del contrato, según la ley, durante el plazo de garantía legal de 3 años.",
            ],
          },
        ],
      };
    case "terminos":
      return {
        slug,
        title: "Términos y condiciones de compra",
        summary: "Las reglas de las compras hechas en esta tienda.",
        sections: [
          {
            heading: "Vendedor",
            paragraphs: [
              `${h.name}, NIF/CIF ${h.taxId}, domicilio ${h.address}, correo ${h.email}. Tienda: ${h.shop}.`,
            ],
          },
          {
            heading: "Proceso de compra",
            paragraphs: [
              "Añade las piezas a la cesta, introduce tus datos de entrega y elige el método de pago. El contrato se perfecciona cuando recibes la confirmación del pedido. Puedes comprar como invitado, sin crear cuenta.",
            ],
          },
          {
            heading: "Precios y pago",
            paragraphs: [
              "Los precios incluyen los impuestos aplicables salvo que se indique lo contrario. Los gastos de envío se muestran antes de confirmar el pedido. Los métodos de pago disponibles se muestran en el pago.",
            ],
          },
          {
            heading: "Envío y entrega",
            paragraphs: [
              "Los pedidos los prepara y envía el taller proveedor directamente a la dirección que indicas. El plazo estimado figura en cada pieza y es orientativo. Si no hay stock, te lo comunicaremos y podrás cancelar con reembolso.",
            ],
          },
          {
            heading: "Desistimiento y garantía",
            paragraphs: [
              "Tienes 14 días para desistir de la compra y la garantía legal de conformidad de 3 años. Consulta la política de devoluciones para más detalle.",
            ],
          },
          {
            heading: "Legislación",
            paragraphs: [
              "Estos términos se rigen por la legislación española. Para reclamaciones puedes escribirnos o acudir a la plataforma europea de resolución de litigios: https://ec.europa.eu/consumers/odr.",
            ],
          },
        ],
      };
  }
}
