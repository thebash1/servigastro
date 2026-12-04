export const TERMS_VERSION = "2026.1";

export const TERMS_REJECTION_MESSAGE =
  "Upps, no puedes registrarte debido a que no quieres aceptar nuestros términos descritos";

export interface TermsSection {
  id: string;
  number: string;
  title: string;
  legalBasis: string;
  summary: string;
  paragraphs: string[];
  bullets?: string[];
}

export const TERMS_METADATA = {
  platformName: "ServiGastro",
  companyName: "JKA Devs S.A.S.",
  city: "Aguachica, Cesar, República de Colombia",
  version: TERMS_VERSION,
  effectiveDate: "1 de enero de 2026",
  contactEmail: "legal@jkadevs.com",
} as const;

export const TERMS_SECTIONS: TermsSection[] = [
  {
    id: "objeto-licencia-saas",
    number: "1",
    title: "Objeto y Licencia Propietaria SaaS",
    legalBasis:
      "Ley 23 de 1982, Decreto 1360 de 1989 y Decisión Andina 351 de 1993",
    summary:
      "Concesión de licencia de uso SaaS no exclusiva e intransferible sobre ServiGastro; prohibición de ingeniería inversa, reventa o sublicenciamiento.",
    paragraphs: [
      "El presente contrato regula el acceso y uso de la plataforma de software como servicio (SaaS) ServiGastro, desarrollada y operada por JKA Devs S.A.S., con domicilio en Aguachica, Cesar, República de Colombia, diseñada para la gestión integral de restaurantes, gastrobares y establecimientos gastronómicos.",
      "De conformidad con la Ley 23 de 1982 sobre Derechos de Autor, el Decreto 1360 de 1989 (inscripción del soporte lógico) y la Decisión Andina 351 de 1993, JKA Devs S.A.S. conserva la titularidad exclusiva e íntegra de los derechos patrimoniales y morales sobre ServiGastro, su arquitectura, interfaces, bases de datos, marcas y documentación.",
      "Mediante la aceptación de estos términos, JKA Devs S.A.S. otorga al usuario o establecimiento suscrito una licencia de uso limitada, no exclusiva, revocable e intransferible para operar la aplicación a través de internet durante la vigencia del plan contratado.",
    ],
    bullets: [
      "La licencia NO incluye entrega, acceso ni cesión de código fuente o código objeto.",
      "Queda estrictamente prohibida la copia, modificación, descompilación, ingeniería inversa, reventa, alquiler, préstamo o sublicenciamiento total o parcial de ServiGastro.",
      "Cualquier uso no autorizado dará lugar a la suspensión inmediata de la cuenta y a las acciones legales civiles y penales aplicables.",
    ],
  },
  {
    id: "proteccion-datos-habeas-data",
    number: "2",
    title: "Tratamiento de Datos Personales y Hábeas Data",
    legalBasis: "Ley Estatutaria 1581 de 2012 y Decreto 1377 de 2013",
    summary:
      "Autorización previa, expresa e informada para el tratamiento de datos personales y garantía plena de los derechos de Hábeas Data.",
    paragraphs: [
      "En cumplimiento de la Ley Estatutaria 1581 de 2012 y el Decreto Reglamentario 1377 de 2013, al registrarse y utilizar ServiGastro el titular otorga autorización previa, expresa e informada a JKA Devs S.A.S. y al establecimiento gastronómico correspondiente para recolectar, almacenar, usar, circular y suprimir sus datos personales (nombre, correo electrónico, teléfono, historial de pedidos y facturas POS).",
      "Los datos serán tratados exclusivamente para finalidades operativas, administrativas, de gestión de pedidos, atención en mesa, expedición y envío de comprobantes de venta POS, soporte técnico, cumplimiento de obligaciones tributarias y mejora continua del servicio.",
      "El titular podrá ejercer en cualquier momento sus derechos constitucionales y legales de Hábeas Data mediante solicitud escrita dirigida a los canales oficiales del establecimiento o a JKA Devs S.A.S.",
    ],
    bullets: [
      "Conocer, actualizar y rectificar sus datos personales frente a los responsables o encargados del tratamiento.",
      "Solicitar prueba de la autorización otorgada y ser informado sobre el uso dado a sus datos.",
      "Revocar la autorización y/o solicitar la supresión de sus datos cuando no exista deber legal o contractual de conservación.",
      "Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) por infracciones al régimen de protección de datos.",
    ],
  },
  {
    id: "mensajes-datos-facturacion-pos",
    number: "3",
    title: "Validez de Mensajes de Datos, Pedidos y Facturación POS",
    legalBasis: "Ley 527 de 1999 y Resolución DIAN 000165 de 2023",
    summary:
      "Reconocimiento jurídico de pedidos digitales, marcas de tiempo y expedición de comprobantes POS con envío automático al correo registrado.",
    paragraphs: [
      "Conforme a la Ley 527 de 1999 sobre comercio electrónico y mensajes de datos, las órdenes enviadas desde la Carta Digital, los cambios de estado en cocina y meseros, los cierres de turno y los registros de aceptación de términos poseen plena validez jurídica y fuerza probatoria como mensajes de datos.",
      "Cada restaurante o bar es el único responsable de configurar y mantener vigente su resolución de facturación, prefijo autorizado, NIT y obligaciones fiscales ante la Dirección de Impuestos y Aduanas Nacionales (DIAN), en armonía con la Resolución DIAN 000165 de 2023 y normas concordantes sobre documento equivalente electrónico POS.",
      "Al concluir el pago en caja, ServiGastro genera la factura o tiquete POS en formato digital (PDF) y remite automáticamente una copia al correo electrónico registrado por el cliente al momento de su inscripción o toma del pedido.",
    ],
    bullets: [
      "El usuario garantiza que el correo electrónico suministrado es válido y le pertenece para la recepción de facturas POS.",
      "Cada pedido recibe un número de turno consecutivo único por ciclo de facturación del establecimiento para trazabilidad operativa.",
    ],
  },
  {
    id: "pagos-exclusivos-dinero-fisico",
    number: "4",
    title: "Política de Pagos Exclusivamente en Dinero Físico (Efectivo)",
    legalBasis: "Condición Operativa Esencial de ServiGastro",
    summary:
      "Todos los cobros a comensales en caja se realizan exclusivamente en efectivo; ServiGastro no intermedia transferencias ni pagos en línea.",
    paragraphs: [
      "ServiGastro opera bajo una política estricta de pagos exclusivamente en dinero físico (efectivo) en Pesos Colombianos (COP) directamente en la caja del establecimiento gastronómico.",
      "La plataforma NO procesa, capta, intermedia ni almacena pagos electrónicos, tarjetas débito o crédito, billeteras digitales ni transferencias bancarias en línea dentro del flujo de pedidos de clientes.",
      "El módulo de Caja POS únicamente registra el monto de efectivo entregado por el comensal, calcula de forma transparente el cambio o vueltas correspondientes y emite la factura POS respectiva.",
    ],
    bullets: [
      "JKA Devs S.A.S. no es una entidad financiera ni una pasarela de pagos.",
      "Cualquier verificación de billetes, entrega de cambio y custodia del dinero físico en caja es responsabilidad exclusiva del establecimiento y su personal de caja.",
    ],
  },
  {
    id: "planes-suscripcion-propiedad-establecimiento",
    number: "5",
    title: "Planes de Suscripción, Límites Mensuales y Propiedad del Establecimiento",
    legalBasis: "Condiciones Comerciales SaaS — JKA Devs S.A.S.",
    summary:
      "Estructura de planes Freemium, Básico, Pro, Premium, programas de Alianzas y protocolo de transferencia de Super Administrador por venta del negocio.",
    paragraphs: [
      "Los establecimientos acceden a ServiGastro bajo uno de los cuatro planes vigentes: Plan Gratis (Freemium: hasta 100 pedidos/mes, 2 usuarios operativos y 1 sucursal), Plan Básico (hasta 1.000 pedidos/mes, 5 usuarios y Caja POS), Plan Pro (hasta 2.500 pedidos/mes, 50 usuarios, inventario automático y reportes) o Plan Premium (pedidos, usuarios y sucursales ilimitados con soporte prioritario).",
      "Los topes mensuales de pedidos se reinician al comienzo de cada ciclo calendario mensual (AAAA-MM). Si un establecimiento alcanza el límite de su plan, podrá actualizar su suscripción en cualquier momento sin pérdida de información histórica.",
      "Adicionalmente, ServiGastro ofrece espacios de Alianzas y Patrocinio comercial para proveedores de insumos, alimentos y bebidas dentro de la carta digital y paneles del establecimiento, según la configuración del plan.",
    ],
    bullets: [
      "Transferencia de Super Administrador: en caso de venta, cesión o cambio de propietario del establecimiento gastronómico, el titular vigente deberá tramitar ante JKA Devs S.A.S. la transferencia formal del rol de Super Administrador aportando documento de compraventa o acta societaria.",
      "Los precios de suscripción y cargos de implementación se expresan en Pesos Colombianos (COP) y podrán actualizarse con preaviso mínimo de treinta (30) días calendario.",
    ],
  },
  {
    id: "proteccion-consumidor-seguridad-informacion",
    number: "6",
    title: "Protección al Consumidor y Seguridad de la Información",
    legalBasis: "Ley 1480 de 2011 (Estatuto del Consumidor) y Ley 1273 de 2009",
    summary:
      "Exhibición clara de precios en COP, calidad del servicio gastronómico y protección penal contra accesos abusivos a sistemas informáticos.",
    paragraphs: [
      "De acuerdo con la Ley 1480 de 2011 (Estatuto del Consumidor), cada establecimiento afiliado es responsable de exhibir de manera clara, veraz y actualizada en su Carta Digital los precios finales en Pesos Colombianos (COP), ingredientes principales, disponibilidad de platos e impuestos aplicables (incluido el Impuesto Nacional al Consumo cuando corresponda), así como la calidad e inocuidad de los alimentos y bebidas entregados.",
      "En aplicación de la Ley 1273 de 2009 sobre delitos informáticos y protección de la información y de los datos, los usuarios se obligan a custodiar confidencialmente sus credenciales de acceso y abstenerse de intentar vulnerar controles de roles, manipular precios, alterar turnos de pedidos o acceder sin autorización a información de otros establecimientos.",
    ],
    bullets: [
      "Las cuentas con roles operativos (Super Admin, Administrador, Caja, Cocinero, Mesero) son personales e intransferibles.",
      "ServiGastro registra trazabilidad y auditoría de acciones críticas para resguardar la integridad contable y operativa de cada restaurante.",
    ],
  },
  {
    id: "aceptacion-obligatoria-jurisdiccion",
    number: "7",
    title: "Aceptación Obligatoria y Jurisdicción",
    legalBasis: "Código de Comercio y Legislación de la República de Colombia",
    summary:
      "Carácter vinculante e indispensable de la aceptación previa al registro y sometimiento a la jurisdicción de Aguachica, Cesar, Colombia.",
    paragraphs: [
      "La lectura y aceptación expresa, íntegra y sin reservas de los presentes Términos y Condiciones constituye requisito obligatorio e indispensable para crear una cuenta y utilizar ServiGastro. Quien no acepte estas disposiciones no podrá completar el registro en la plataforma.",
      "El presente acuerdo se rige íntegramente por las leyes de la República de Colombia. Cualquier controversia derivada de su interpretación, ejecución o terminación se intentará resolver en primera instancia mediante arreglo directo entre las partes en un plazo de quince (15) días hábiles; de no lograrse acuerdo, se someterá a la jurisdicción ordinaria competente de Aguachica, departamento del Cesar, República de Colombia.",
    ],
  },
];
