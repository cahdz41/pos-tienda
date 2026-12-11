// Textos legales de la tienda (chocholand.cloud): aviso de privacidad, términos y condiciones,
// y política de cambios, devoluciones, cancelaciones y reembolsos.
// Redactados con los datos que dio el dueño (2026-12-06). Si cambian, se cambian aquí.

export const NEGOCIO = {
  nombre: 'Suplementos Deportivos Chocholand',
  corto: 'Chocholand',
  correo: 'chocholandsuples@gmail.com',
  whatsapp: '+52 442 708 6715',
  whatsappLink: 'https://wa.me/524427086715',
  domicilio: '15 de Mayo 5B, Col. Centro, Querétaro, Querétaro, México',
  horario: 'lunes a viernes de 10:00 a 19:00 horas',
  sitio: 'chocholand.cloud',
}

export const ACTUALIZADO = '11 de diciembre de 2026'

export interface Seccion {
  titulo: string
  parrafos?: string[]
  lista?: string[]
  /** Párrafos que van después de la lista. */
  despues?: string[]
}

export interface TextoLegal {
  ruta: string
  titulo: string
  descripcion: string
  intro: string[]
  secciones: Seccion[]
}

const contacto = `escríbenos a ${NEGOCIO.correo} o por WhatsApp al ${NEGOCIO.whatsapp}, de ${NEGOCIO.horario}`

export const DEVOLUCIONES: TextoLegal = {
  ruta: '/tienda/devoluciones',
  titulo: 'Cambios, devoluciones y cancelaciones',
  descripcion: 'Cómo hacer un cambio, una devolución o cancelar tu pedido en Chocholand, y cómo se hacen los reembolsos.',
  intro: [
    `En ${NEGOCIO.nombre} queremos que recibas exactamente lo que pediste. Por tratarse de productos de consumo, tenemos reglas claras para cambios y devoluciones. Léelas antes de comprar.`,
    `Para cualquier cambio, devolución o cancelación ${contacto}. Ten a la mano tu número de pedido (por ejemplo, N-25).`,
  ],
  secciones: [
    {
      titulo: '1. Cambios',
      lista: [
        'Suplementos: una vez recibido el producto no es posible cambiarlo, salvo que hayas recibido un producto que no pediste o que llegue dañado.',
        'Ropa y accesorios: puedes cambiarlos por talla, color, tamaño u otro modelo.',
      ],
      despues: [
        'Para aceptar un cambio, la mercancía debe estar en perfecto estado, completa, sin usar y, si tiene etiqueta, con ella.',
        'Debes avisarnos que quieres un cambio dentro de las 24 horas hábiles siguientes a que recibiste tu pedido. Pasado ese plazo entendemos que estás conforme con tu compra.',
        `Los gastos de envío del cambio corren por cuenta del cliente. Si recibiste un producto que no pediste o llegó dañado, ${NEGOCIO.corto} paga esos gastos.`,
      ],
    },
    {
      titulo: '2. Devoluciones',
      lista: [
        'Suplementos: no aceptamos devoluciones por sabor, color del líquido, consistencia o tamaño de la pastilla o cápsula, ya que son características propias del producto.',
        'Ropa y accesorios: si el motivo es que necesitas otra talla o color, no procede la devolución; hacemos un cambio (consulta la sección de cambios).',
      ],
      despues: [
        'Procede la devolución si recibiste un producto que no pediste, si llegó dañado, abierto o incompleto, o si tiene un defecto de fábrica.',
        'Para hacer válida tu devolución es indispensable que grabes un video claro y sin cortes desde que abres el paquete, donde se vea el estado del producto.',
        'Tienes 24 horas hábiles a partir de que recibiste el producto para avisarnos del problema. Pasado ese plazo entendemos que estás conforme con tu compra.',
        `Los gastos de envío de la devolución corren por cuenta del cliente, salvo que hayas recibido un producto que no pediste o que llegó dañado o con defecto; en esos casos los paga ${NEGOCIO.corto}.`,
      ],
    },
    {
      titulo: '3. Cancelación de pedido',
      parrafos: [
        'Puedes cancelar tu pedido sin costo mientras no haya sido enviado.',
        'Si ya fue enviado, puedes cancelarlo, pero tendrás que cubrir el envío de ida y el regreso a nuestro almacén (si aplica), incluyendo sobrepeso, número de cajas y cargos extra por zonas de difícil acceso (reexpedición). El reembolso se hace cuando el producto llega de vuelta a nuestro almacén en buen estado.',
        `Para cancelar, envía un correo a ${NEGOCIO.correo} con el asunto «Cancelar mi pedido N-___» (escribe tu número de pedido), o escríbenos por WhatsApp al ${NEGOCIO.whatsapp}.`,
      ],
    },
    {
      titulo: '4. Reembolsos y saldo a favor',
      parrafos: [
        'Si procede un reembolso o saldo a favor según estas reglas, te ofrecemos dos opciones:',
      ],
      lista: [
        'Saldo a favor para tu siguiente compra: se autoriza todos los lunes.',
        'Reembolso de tu dinero: se hace los días 1 y 15 de cada mes, por el mismo medio con el que pagaste (si pagaste en línea, la devolución llega a tu tarjeta o cuenta con la que pagaste; los tiempos de acreditación dependen de tu banco).',
      ],
      despues: [
        'El reembolso cubre el precio de los productos. El costo de envío se reembolsa solo cuando el error fue nuestro (producto equivocado, dañado o con defecto).',
      ],
    },
    {
      titulo: '5. Tus derechos como consumidor',
      parrafos: [
        'Estas reglas no limitan los derechos que te da la Ley Federal de Protección al Consumidor. Si tienes una queja que no pudimos resolver, puedes acudir a la Procuraduría Federal del Consumidor (PROFECO).',
      ],
    },
  ],
}

export const TERMINOS: TextoLegal = {
  ruta: '/tienda/terminos',
  titulo: 'Términos y condiciones',
  descripcion: 'Condiciones de compra en la tienda en línea de Chocholand: precios, pagos, envíos, productos y contacto.',
  intro: [
    `Estos términos aplican a las compras que hagas en ${NEGOCIO.sitio} (la «tienda»), operada por ${NEGOCIO.nombre} («${NEGOCIO.corto}»), con domicilio en ${NEGOCIO.domicilio}. Al hacer un pedido aceptas estos términos, nuestro Aviso de privacidad y nuestra política de Cambios, devoluciones y cancelaciones.`,
  ],
  secciones: [
    {
      titulo: '1. Productos',
      lista: [
        'Vendemos productos originales, nuevos y sellados.',
        'Las fotos son ilustrativas: la presentación, la etiqueta o el diseño del empaque pueden cambiar según el lote del fabricante.',
        'La existencia de los productos cambia todos los días. Si después de tu pago un producto se agota, te avisamos para cambiarlo por otro o devolverte su importe completo.',
        'Algunos productos solo pueden venderse a mayores de 18 años. Al comprarlos declaras ser mayor de edad.',
      ],
    },
    {
      titulo: '2. Uso de los suplementos',
      parrafos: [
        'Los suplementos alimenticios no son medicamentos y no sirven para diagnosticar, tratar, curar ni prevenir enfermedades. Sigue las indicaciones de la etiqueta y no excedas la dosis recomendada.',
        'Consulta a tu médico antes de usarlos, sobre todo si estás embarazada o lactando, eres menor de edad, tienes alguna enfermedad o tomas medicamentos. El uso de los productos es responsabilidad de quien los consume.',
      ],
    },
    {
      titulo: '3. Precios',
      parrafos: [
        'Los precios están en pesos mexicanos (MXN) y son el precio total del producto. El costo de envío se muestra por separado antes de que confirmes tu pedido.',
        'Podemos cambiar precios y promociones en cualquier momento, pero el precio que se respeta es el que aparece en tu pedido al momento de hacerlo. Si por un error evidente un producto se publica con un precio incorrecto, te avisaremos antes de enviarlo para que decidas si lo compras al precio correcto o cancelas sin costo.',
      ],
    },
    {
      titulo: '4. Pedidos y pagos',
      lista: [
        'Tu pedido queda confirmado cuando recibimos el pago completo.',
        'Puedes pagar en línea con nuestro procesador de pagos (Stripe o Mercado Pago, con tarjeta, OXXO u otros medios que ofrezca) o por transferencia acordada por WhatsApp. Nosotros nunca vemos ni guardamos los datos de tu tarjeta: los procesa directamente el procesador de pagos.',
        'Los pagos en OXXO o por transferencia pueden tardar en acreditarse; tu pedido se procesa cuando el pago se confirma.',
        'Podemos rechazar o cancelar un pedido si detectamos un posible fraude, un error en el precio o falta de existencia; en ese caso te devolvemos el total que hayas pagado.',
      ],
    },
    {
      titulo: '5. Envíos y entregas',
      parrafos: [
        'Enviamos a todo México por paquetería con número de guía. Los tiempos y condiciones están en nuestra Política de envíos. En Querétaro también puedes recoger en tienda o pedir entrega a domicilio.',
        'Revisa que tu dirección y teléfono sean correctos: si el paquete no se entrega por un dato equivocado, el reenvío corre por tu cuenta.',
        'Al recibir tu paquete revisa que esté en buen estado y graba un video al abrirlo; si algo viene mal, avísanos dentro de las 24 horas hábiles siguientes (consulta la política de Cambios, devoluciones y cancelaciones).',
      ],
    },
    {
      titulo: '6. Cambios, devoluciones y cancelaciones',
      parrafos: [
        'Se rigen por nuestra política de Cambios, devoluciones y cancelaciones, que forma parte de estos términos.',
      ],
    },
    {
      titulo: '7. Cuenta de cliente',
      parrafos: [
        'Si creas una cuenta, eres responsable de cuidar tu contraseña y de lo que se haga con tu cuenta. Avísanos si crees que alguien más la está usando.',
      ],
    },
    {
      titulo: '8. Propiedad intelectual',
      parrafos: [
        'Los textos, diseños y logotipos de la tienda son de Chocholand o se usan con permiso. Las marcas de los productos pertenecen a sus fabricantes. No puedes copiarlos ni usarlos sin autorización.',
      ],
    },
    {
      titulo: '9. Cambios a estos términos',
      parrafos: [
        'Podemos actualizar estos términos. La versión vigente es la publicada en esta página, y aplica a los pedidos hechos a partir de su publicación.',
      ],
    },
    {
      titulo: '10. Quejas y leyes aplicables',
      parrafos: [
        `Si tienes un problema con tu compra, ${contacto}; lo resolvemos contigo. Estos términos se rigen por las leyes de México, incluida la Ley Federal de Protección al Consumidor. Si no quedas conforme, puedes acudir a la PROFECO. Para cualquier controversia, las partes se someten a los tribunales de la ciudad de Querétaro, salvo lo que la ley disponga a tu favor como consumidor.`,
      ],
    },
  ],
}

export const PRIVACIDAD: TextoLegal = {
  ruta: '/tienda/aviso-de-privacidad',
  titulo: 'Aviso de privacidad',
  descripcion: 'Cómo Chocholand usa y protege tus datos personales cuando compras en su tienda en línea.',
  intro: [
    `${NEGOCIO.nombre} («${NEGOCIO.corto}»), con domicilio en ${NEGOCIO.domicilio}, es responsable del uso y protección de tus datos personales, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares. Este aviso explica qué datos usamos, para qué y cómo puedes ejercer tus derechos.`,
  ],
  secciones: [
    {
      titulo: '1. Datos que recabamos',
      parrafos: ['Cuando compras, creas una cuenta o nos escribes, podemos recabar:'],
      lista: [
        'Datos de identificación y contacto: nombre, teléfono y correo electrónico.',
        'Datos de entrega: calle, número, colonia, código postal, ciudad, estado y referencias del domicilio.',
        'Datos de tu pedido: productos, montos, forma de pago elegida y estado del pago. No recabamos ni guardamos los datos de tu tarjeta: los procesa directamente nuestro procesador de pagos (Stripe o Mercado Pago).',
        'Datos de navegación: páginas visitadas, dispositivo y navegador, mediante cookies y tecnologías similares (ver sección 6).',
      ],
      despues: ['No recabamos datos personales sensibles.'],
    },
    {
      titulo: '2. Para qué usamos tus datos',
      parrafos: ['Finalidades necesarias para atender tu compra:'],
      lista: [
        'Registrar, cobrar, preparar y entregar tu pedido.',
        'Darte el número de guía y avisarte cómo va tu pedido (por WhatsApp, correo o teléfono).',
        'Atender dudas, cambios, devoluciones, cancelaciones, reembolsos y aclaraciones.',
        'Administrar tu cuenta de cliente, si la creas.',
        'Cumplir obligaciones legales y fiscales.',
      ],
      despues: [
        'Finalidades adicionales (no son necesarias para tu compra): enviarte promociones y novedades, y hacer estadísticas para mejorar la tienda y nuestra publicidad.',
        `Si no quieres que usemos tus datos para estas finalidades adicionales, escríbenos a ${NEGOCIO.correo} con el asunto «No quiero promociones». Tu negativa no afecta tus compras.`,
      ],
    },
    {
      titulo: '3. Con quién compartimos tus datos',
      parrafos: ['Solo compartimos los datos necesarios para cumplir tu pedido, con:'],
      lista: [
        'Nuestro proveedor y distribuidor, que prepara y envía los pedidos con envío nacional (recibe tu nombre, teléfono y domicilio de entrega).',
        'Empresas de paquetería, para entregar tu paquete.',
        'Nuestro procesador de pagos (Stripe o Mercado Pago), para procesar tu pago.',
        'Proveedores de tecnología que alojan la tienda y su base de datos, y nos ayudan a enviar avisos, quienes solo los usan para darnos ese servicio.',
        'Autoridades, cuando una ley o una orden de autoridad lo exija.',
      ],
      despues: [
        'Estas transferencias son necesarias para cumplir la compra que nos pides, por lo que la ley no exige tu consentimiento para hacerlas. No vendemos tus datos personales.',
      ],
    },
    {
      titulo: '4. Tus derechos (ARCO) y cómo revocar tu consentimiento',
      parrafos: [
        'Tienes derecho a Acceder a tus datos, Rectificarlos si están mal, Cancelarlos cuando ya no sean necesarios y Oponerte a su uso para ciertas finalidades (derechos ARCO). También puedes revocar el consentimiento que nos diste o pedir que limitemos su uso.',
        `Para hacerlo, envía un correo a ${NEGOCIO.correo} con: tu nombre, un medio para responderte, una copia de tu identificación (o la de tu representante y el documento que lo acredite), qué derecho quieres ejercer y sobre qué datos, y cualquier documento que ayude a localizarlos (por ejemplo, tu número de pedido).`,
        'Te responderemos en un máximo de 20 días hábiles y, si procede, haremos efectiva tu solicitud dentro de los 15 días hábiles siguientes. Si no estás conforme con nuestra respuesta, puedes acudir a la autoridad competente en materia de protección de datos personales.',
      ],
    },
    {
      titulo: '5. Cuánto tiempo guardamos tus datos',
      parrafos: [
        'Conservamos tus datos mientras tengas una cuenta o mientras sean necesarios para atender tu pedido, garantías, devoluciones y obligaciones legales y fiscales. Después los eliminamos o los anonimizamos.',
      ],
    },
    {
      titulo: '6. Cookies y medición',
      parrafos: [
        'La tienda usa cookies y tecnologías similares para que funcionen el carrito y tu sesión, y para medir visitas y ventas con Google Analytics y el píxel de Meta (Facebook e Instagram). Con ellas se obtienen datos como páginas visitadas, productos vistos, compras realizadas, tipo de dispositivo y navegador. No les enviamos tu nombre, teléfono, correo ni domicilio.',
        'Puedes borrar o bloquear las cookies desde la configuración de tu navegador; si lo haces, es posible que el carrito o tu sesión no funcionen bien. También puedes administrar los anuncios que ves en la configuración de tu cuenta de Google o de Meta.',
      ],
    },
    {
      titulo: '7. Cambios a este aviso',
      parrafos: [
        'Si cambiamos este aviso de privacidad, publicaremos la versión nueva en esta misma página, con su fecha de actualización.',
      ],
    },
  ],
}

export const TEXTOS_LEGALES = [PRIVACIDAD, TERMINOS, DEVOLUCIONES]
