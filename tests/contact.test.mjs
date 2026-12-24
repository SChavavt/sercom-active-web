import test from 'node:test';
import assert from 'node:assert/strict';
import { absoluteUrl, contactDetails, contactLinks, mailtoUrl, messages, subjects, whatsappUrl } from '../src/lib/contact.mjs';
import { buildMailtoUrl, buildWhatsappUrl, createContact, requestDescription, withPageLink, withRequestDescription } from '../src/lib/contact-core.mjs';
import { loadProjectData } from './helpers.mjs';

const { business, catalog } = await loadProjectData();

// Datos de contacto confirmados. Si el negocio los cambia en business.json, se actualizan aquí a propósito.
const DIGITS = '5212214002219';
const EMAIL = 'ventas.puebla@sercomactive.com';

const product = { brandName: 'Marca de ejemplo', code: 'EJ-1001', name: 'Guante de ejemplo recubierto' };
const pageUrl = 'https://sitio.example/productos/ejemplo-guante-recubierto/';
const text = (...lines) => lines.join('\n');
const whatsappText = url => decodeURIComponent(url.slice(`https://wa.me/${DIGITS}?text=`.length));
const mailtoParts = url => {
  const query = url.slice(url.indexOf('?') + 1);
  return Object.fromEntries(query.split('&').map(param => [param.slice(0, param.indexOf('=')), decodeURIComponent(param.slice(param.indexOf('=') + 1))]));
};

test('los datos de contacto salen de business.json y el número se conserva tal como se aportó', () => {
  assert.equal(business.whatsappDigits, DIGITS);
  assert.equal(business.email, EMAIL);
  assert.equal(business.contactFirstName, 'Yosmara');
  assert.equal(business.name, 'Sercom Active');
  assert.equal(whatsappUrl(), `https://wa.me/${DIGITS}`);
  assert.equal(mailtoUrl(), `mailto:${EMAIL}`);
  // Sin «normalizar»: el 1 después del 52 se conserva.
  assert.ok(!whatsappUrl('Hola').includes('522214002219'));
});

test('contactDetails muestra los datos de contacto de business.json y nunca la dirección', () => {
  assert.equal(contactDetails.email, EMAIL);
  assert.equal(contactDetails.whatsappDisplay, '+52 1 221 400 2219');
  assert.equal(contactDetails.contactName, business.contactName);
  assert.equal(contactDetails.locationLabel, 'Atención comercial en Puebla');
  // Solo para el título de la portada (R-COPY-15): «Sercom Active · Equipo de protección personal en Puebla». La etiqueta de arriba sigue en todo lo demás.
  assert.equal(contactDetails.titleLabel, 'Equipo de protección personal en Puebla');
  assert.equal(contactDetails.titleLabel, business.titleLabel);
  assert.equal(contactDetails.hoursText, 'Lunes a viernes de 9:00 a 18:00. Sábado y domingo cerrado.');
  assert.ok(contactDetails.hoursText.startsWith(contactDetails.hoursShortText));
  assert.ok(Object.isFrozen(contactDetails));
  const shown = JSON.stringify(contactDetails);
  assert.ok(!shown.includes(business.address) && !/address|inPerson|whatsappTested|timezone/.test(Object.keys(contactDetails).join(' ')));
});

test('whatsappUrl codifica el texto completo y se puede leer de vuelta', () => {
  const message = 'Hola, Yosmara. ¿Tienen señalización & conos #71? 100% de la lista + guantes\nCantidad y unidad: 10 pares';
  const url = whatsappUrl(message);
  assert.equal(url, `https://wa.me/${DIGITS}?text=${encodeURIComponent(message)}`);
  assert.equal(whatsappText(url), message);
  assert.match(url, /^https:\/\/wa\.me\/5212214002219\?text=[A-Za-z0-9%._~!*'()-]+$/);
  assert.ok(url.includes('%0A') && url.includes('%C3%B1') && url.includes('%26') && url.includes('%23') && url.includes('%2B') && url.includes('%25'));
  assert.equal(whatsappUrl(''), `https://wa.me/${DIGITS}`);
  assert.equal(whatsappUrl(null), `https://wa.me/${DIGITS}`);
});

test('mailtoUrl codifica asunto y cuerpo; los saltos de línea viajan como %0D%0A', () => {
  const url = mailtoUrl({ subject: 'Solicitud de cotización: Marca & Cía 37-175', body: 'Línea 1\nLínea 2\r\nLínea 3\rLínea 4' });
  assert.equal(url, `mailto:${EMAIL}?subject=Solicitud%20de%20cotizaci%C3%B3n%3A%20Marca%20%26%20C%C3%ADa%2037-175&body=L%C3%ADnea%201%0D%0AL%C3%ADnea%202%0D%0AL%C3%ADnea%203%0D%0AL%C3%ADnea%204`);
  assert.deepEqual(mailtoParts(url), { subject: 'Solicitud de cotización: Marca & Cía 37-175', body: 'Línea 1\r\nLínea 2\r\nLínea 3\r\nLínea 4' });
  // Ningún salto de línea suelto.
  assert.doesNotMatch(url.replaceAll('%0D%0A', ''), /%0A|%0D|\s/);
  assert.equal(mailtoUrl({ subject: 'Solicitud especial' }), `mailto:${EMAIL}?subject=Solicitud%20especial`);
  assert.equal(mailtoUrl({ body: 'Hola' }), `mailto:${EMAIL}?body=Hola`);
  assert.equal(mailtoUrl({}), `mailto:${EMAIL}`);
  assert.equal(mailtoUrl({ subject: null, body: undefined }), `mailto:${EMAIL}`);
});

test('mensaje general: la línea de apertura del plan (R-QUOTE-05)', () => {
  assert.equal(messages.general(), 'Hola, Yosmara. Quiero solicitar una cotización con Sercom Active.');
});

test('el mensaje general y el de producto abren con la misma línea', () => {
  // Se escribe una sola vez: si cambia, cambia en los dos borradores.
  const opening = messages.general();
  assert.equal(messages.product(product).split('\n')[0], opening);
  assert.equal(messages.product({}).split('\n')[0], opening);
  const other = createContact({ name: 'Negocio de prueba', contactFirstName: 'Persona', email: 'prueba@example.invalid', whatsappDigits: '5215500000000', whatsappDisplay: '+52 1 55 0000 0000' });
  assert.equal(other.messages.product(product).split('\n')[0], other.messages.general());
  // El asunto del correo general no cambia.
  assert.equal(subjects.general(), 'Solicitud de cotización');
});

test('mensaje de producto, con y sin enlace a la página', () => {
  assert.equal(messages.product(product), text(
    'Hola, Yosmara. Quiero solicitar una cotización con Sercom Active.',
    'Producto: Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)',
    'Variante (talla o color): ',
    'Cantidad y unidad: ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
  assert.equal(messages.product({ ...product, url: pageUrl }), text(
    'Hola, Yosmara. Quiero solicitar una cotización con Sercom Active.',
    'Producto: Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)',
    'Variante (talla o color): ',
    'Cantidad y unidad: ',
    `Enlace: ${pageUrl}`,
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
});

test('mensaje de producto con la variante ya escrita (un producto con una sola variante): la línea «Variante» la lleva', () => {
  assert.equal(messages.product({ ...product, variant: 'Talla mediana (EJ-1001-M)' }), text(
    'Hola, Yosmara. Quiero solicitar una cotización con Sercom Active.',
    'Producto: Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)',
    'Variante (talla o color): Talla mediana (EJ-1001-M)',
    'Cantidad y unidad: ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
  assert.equal(messages.product({ ...product, url: pageUrl, variant: 'Única' }), text(
    'Hola, Yosmara. Quiero solicitar una cotización con Sercom Active.',
    'Producto: Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)',
    'Variante (talla o color): Única',
    'Cantidad y unidad: ',
    `Enlace: ${pageUrl}`,
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
  // En una sola línea y sin espacios de más; vacía, ausente o nula, la línea queda vacía.
  assert.ok(messages.product({ ...product, variant: '  Talla\nmediana ' }).includes('\nVariante (talla o color): Talla mediana\n'));
  for (const variant of ['', '   ', undefined, null]) assert.equal(messages.product({ ...product, variant }), messages.product(product), String(variant));
  // Los dos canales llevan el mismo mensaje, y el asunto no cambia.
  const links = contactLinks.product({ ...product, variant: 'Única' });
  assert.equal(whatsappText(links.whatsapp), links.text);
  assert.equal(mailtoParts(links.mailto).body.replace(/\r\n/g, '\n'), links.text);
  assert.equal(links.subject, 'Solicitud de cotización: Marca de ejemplo EJ-1001');
});

test('mensaje para cotizar una lista', () => {
  assert.equal(messages.list(), text(
    'Hola, Yosmara. Quiero cotizar esta lista con Sercom Active:',
    '1. (marca y código o descripción), (cantidad y unidad), (talla o color)',
    '2. ',
    '3. ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
  ));
});

test('mensaje de solicitud especial, con y sin lo que el cliente buscó', () => {
  const expected = description => text(
    'Hola, Yosmara. Busco un producto que no encuentro en el catálogo de Sercom Active.',
    `Descripción o uso: ${description}`,
    'Marca o modelo (si lo tengo): ',
    'Cantidad y unidad: ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'Puedo enviar una foto o archivo en esta conversación.',
  );
  assert.equal(messages.specialRequest(), expected(''));
  assert.equal(messages.specialRequest({}), expected(''));
  assert.equal(messages.specialRequest({ query: null }), expected(''));
  assert.equal(messages.specialRequest({ query: 'guante para ácido' }), expected('guante para ácido'));
  // La búsqueda se escribe en una sola línea y se recorta.
  assert.equal(messages.specialRequest({ query: '  guante\n para   ácido ' }), expected('guante para ácido'));
  assert.equal(messages.specialRequest({ query: 'x'.repeat(500) }), expected('x'.repeat(200)));
});

test('mensaje de marca', () => {
  assert.equal(messages.brand('MCR Safety'), text(
    'Hola, Yosmara. Busco un producto de la marca MCR Safety.',
    'Modelo o descripción: ',
    'Cantidad y unidad: ',
  ));
});

test('mensaje de categoría: el nombre se escribe en minúsculas cuando así se lee natural', () => {
  assert.equal(messages.category('Protección de manos'), text(
    'Hola, Yosmara. Busco productos de protección de manos.',
    'Qué necesito: ',
    'Cantidad y unidad: ',
  ));
  const sentence = name => messages.category(name).split('\n')[0];
  const expected = {
    'Protección de manos': 'protección de manos',
    'Protección de ojos y cara': 'protección de ojos y cara',
    'Protección de cabeza': 'protección de cabeza',
    'Protección respiratoria': 'protección respiratoria',
    'Protección auditiva': 'protección auditiva',
    'Trabajo en alturas': 'trabajo en alturas',
    'Ropa y protección corporal': 'ropa y protección corporal',
    'Calzado industrial': 'calzado industrial',
    'Vial y señalización': 'vial y señalización',
    'Soldadura': 'soldadura',
  };
  // Las diez categorías reales.
  assert.deepEqual(catalog.categories.map(category => category.name), Object.keys(expected));
  for (const [name, inline] of Object.entries(expected)) assert.equal(sentence(name), `Hola, Yosmara. Busco productos de ${inline}.`);
  // Un nombre que empieza con otra palabra no cambia, y las siglas se conservan.
  assert.equal(sentence('Señalización'), 'Hola, Yosmara. Busco productos de Señalización.');
  assert.equal(sentence('Ropa FR y EPP'), 'Hola, Yosmara. Busco productos de ropa FR y EPP.');
});

test('mensaje para pedir una ficha técnica, con y sin enlace', () => {
  assert.equal(messages.datasheet(product), 'Hola, Yosmara. ¿Me puedes compartir la ficha técnica de Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)?');
  assert.equal(messages.datasheet({ ...product, url: pageUrl }), text(
    'Hola, Yosmara. ¿Me puedes compartir la ficha técnica de Marca de ejemplo EJ-1001 (Guante de ejemplo recubierto)?',
    `Enlace: ${pageUrl}`,
  ));
});

test('mensaje para consultar alternativas a un producto retirado, con y sin enlace', () => {
  const retired = { brandName: 'Marca de ejemplo', code: 'EJ-1002', name: 'Producto de ejemplo retirado' };
  const retiredUrl = 'https://sitio.example/productos/ejemplo-producto-retirado/';
  assert.equal(messages.retired(retired), text(
    'Hola, Yosmara. Busco una alternativa a un producto que ya no está en el catálogo de Sercom Active.',
    'Producto: Marca de ejemplo EJ-1002 (Producto de ejemplo retirado)',
    'Para qué lo uso: ',
    'Cantidad y unidad: ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
  ));
  assert.equal(messages.retired({ ...retired, url: retiredUrl }), text(
    'Hola, Yosmara. Busco una alternativa a un producto que ya no está en el catálogo de Sercom Active.',
    'Producto: Marca de ejemplo EJ-1002 (Producto de ejemplo retirado)',
    'Para qué lo uso: ',
    'Cantidad y unidad: ',
    `Enlace: ${retiredUrl}`,
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
  ));
  assert.equal(subjects.retired(retired), 'Consulta de alternativas: Marca de ejemplo EJ-1002');
  assert.equal(subjects.retired({ code: 'M-1' }), 'Consulta de alternativas: M-1');
  assert.equal(subjects.retired({ brandName: 'Marca' }), 'Consulta de alternativas: Marca');
  assert.equal(subjects.retired({ name: 'Guante' }), 'Consulta de alternativas');
  assert.equal(subjects.retired({}), 'Consulta de alternativas');
  // Sin dirección del sitio, la página la agrega al cargar con withPageLink: el resultado es el mismo mensaje.
  const built = contactLinks.retired(retired);
  const complete = contactLinks.retired({ ...retired, url: retiredUrl });
  assert.equal(withPageLink(built.whatsapp, retiredUrl), complete.whatsapp);
  assert.equal(withPageLink(built.mailto, retiredUrl), complete.mailto);
  // El saludo, el negocio, el número y el correo salen de los datos que recibe createContact.
  const other = createContact({ name: 'Negocio de prueba', contactFirstName: 'Persona', email: 'prueba@example.invalid', whatsappDigits: '5215500000000', whatsappDisplay: '+52 1 55 0000 0000' });
  assert.equal(other.messages.retired(retired).split('\n')[0], 'Hola, Persona. Busco una alternativa a un producto que ya no está en el catálogo de Negocio de prueba.');
  assert.match(other.contactLinks.retired(retired).whatsapp, /^https:\/\/wa\.me\/5215500000000\?text=/);
  assert.match(other.contactLinks.retired(retired).mailto, /^mailto:prueba@example\.invalid\?subject=Consulta%20de%20alternativas%3A%20/);
});

test('asuntos de correo', () => {
  assert.equal(subjects.general(), 'Solicitud de cotización');
  assert.equal(subjects.product(product), 'Solicitud de cotización: Marca de ejemplo EJ-1001');
  assert.equal(subjects.list(), 'Lista para cotizar');
  assert.equal(subjects.specialRequest(), 'Solicitud especial');
  assert.equal(subjects.brand('MCR Safety'), 'Consulta sobre la marca MCR Safety');
  assert.equal(subjects.category('Protección de manos'), 'Consulta sobre Protección de manos');
  assert.equal(subjects.datasheet(product), 'Ficha técnica: Marca de ejemplo EJ-1001');
  assert.equal(subjects.retired(product), 'Consulta de alternativas: Marca de ejemplo EJ-1001');
});

test('las partes que faltan se omiten con limpieza: nunca «undefined», «null» ni paréntesis vacíos', () => {
  const firstLine = value => value.split('\n')[1];
  assert.equal(firstLine(messages.product({ brandName: 'Marca', code: 'M-1' })), 'Producto: Marca M-1');
  assert.equal(firstLine(messages.product({ brandName: 'Marca', name: 'Guante' })), 'Producto: Marca (Guante)');
  assert.equal(firstLine(messages.product({ code: 'M-1', name: 'Guante' })), 'Producto: M-1 (Guante)');
  assert.equal(firstLine(messages.product({ name: 'Guante' })), 'Producto: Guante');
  assert.equal(firstLine(messages.product({})), 'Producto: ');
  assert.equal(firstLine(messages.product({ brandName: null, code: undefined, name: '  ', url: '' })), 'Producto: ');
  assert.equal(messages.datasheet({ code: 'M-1' }), 'Hola, Yosmara. ¿Me puedes compartir la ficha técnica de M-1?');
  assert.equal(messages.datasheet({}), 'Hola, Yosmara. ¿Me puedes compartir una ficha técnica?');
  assert.equal(messages.brand('').split('\n')[0], 'Hola, Yosmara. Busco un producto.');
  assert.equal(messages.category(undefined).split('\n')[0], 'Hola, Yosmara. Busco productos.');
  assert.equal(subjects.product({}), 'Solicitud de cotización');
  assert.equal(subjects.product({ code: 'M-1' }), 'Solicitud de cotización: M-1');
  assert.equal(subjects.datasheet({}), 'Ficha técnica');
  assert.equal(subjects.brand(null), 'Consulta sobre una marca');
  assert.equal(subjects.category(''), 'Consulta sobre una categoría');

  const incomplete = [undefined, null, {}, { brandName: undefined, code: null, name: undefined, url: null }, { name: 'Guante', url: undefined }];
  const outputs = [
    messages.general(), messages.list(), messages.specialRequest(), messages.specialRequest({ query: undefined }),
    messages.brand(undefined), messages.brand(null), messages.category(undefined), messages.category(null),
    subjects.brand(undefined), subjects.category(null),
    ...incomplete.flatMap(value => [messages.product(value), messages.datasheet(value), subjects.product(value), subjects.datasheet(value)]),
    ...incomplete.flatMap(value => [messages.retired(value), subjects.retired(value), ...Object.values(contactLinks.retired(value))]),
    ...incomplete.flatMap(value => Object.values(contactLinks.product(value))),
    ...incomplete.flatMap(value => Object.values(contactLinks.datasheet(value))),
    ...Object.values(contactLinks.brand(undefined)), ...Object.values(contactLinks.category(null)), ...Object.values(contactLinks.specialRequest()),
    whatsappUrl(undefined), mailtoUrl(undefined), mailtoUrl({ subject: undefined, body: null }),
  ];
  for (const output of outputs) {
    const readable = decodeURIComponent(output);
    assert.doesNotMatch(readable, /undefined|null|NaN|\[object|\(\s*\)|\[\s*\]|\{\s*\}/, readable);
    assert.doesNotMatch(readable, / {2,}| \./, readable);
  }
});

test('contactLinks entrega el mismo mensaje por WhatsApp y por correo', () => {
  const pairs = {
    general: [contactLinks.general(), subjects.general(), messages.general()],
    product: [contactLinks.product({ ...product, url: pageUrl }), subjects.product(product), messages.product({ ...product, url: pageUrl })],
    list: [contactLinks.list(), subjects.list(), messages.list()],
    specialRequest: [contactLinks.specialRequest({ query: 'cono de 71 cm' }), subjects.specialRequest(), messages.specialRequest({ query: 'cono de 71 cm' })],
    brand: [contactLinks.brand('3M'), subjects.brand('3M'), messages.brand('3M')],
    category: [contactLinks.category('Calzado industrial'), subjects.category('Calzado industrial'), messages.category('Calzado industrial')],
    datasheet: [contactLinks.datasheet(product), subjects.datasheet(product), messages.datasheet(product)],
    retired: [contactLinks.retired({ ...product, url: pageUrl }), subjects.retired(product), messages.retired({ ...product, url: pageUrl })],
  };
  assert.deepEqual(Object.keys(contactLinks).sort(), Object.keys(pairs).sort());
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(pairs).sort());
  assert.deepEqual(Object.keys(subjects).sort(), Object.keys(pairs).sort());
  for (const [name, [pair, subject, message]] of Object.entries(pairs)) {
    assert.deepEqual(Object.keys(pair), ['whatsapp', 'mailto', 'subject', 'text'], name);
    assert.equal(pair.subject, subject, name);
    assert.equal(pair.text, message, name);
    assert.equal(pair.whatsapp, whatsappUrl(message), name);
    assert.equal(whatsappText(pair.whatsapp), message, name);
    assert.equal(pair.mailto, mailtoUrl({ subject, body: message }), name);
    assert.deepEqual(mailtoParts(pair.mailto), { subject, body: message.replaceAll('\n', '\r\n') }, name);
  }
});

test('absoluteUrl devuelve la dirección completa solo cuando se conoce la dirección del sitio', () => {
  assert.equal(absoluteUrl('/productos/ejemplo-orejera/', 'https://catalogo.example'), 'https://catalogo.example/productos/ejemplo-orejera/');
  assert.equal(absoluteUrl('/productos/ejemplo-orejera/', new URL('https://catalogo.example/')), 'https://catalogo.example/productos/ejemplo-orejera/');
  assert.equal(absoluteUrl('/', 'https://catalogo.example'), 'https://catalogo.example/');
  for (const unknown of [undefined, null, '', 'sin-protocolo', 'file:///tmp/sitio', 'javascript:alert(1)']) {
    assert.equal(absoluteUrl('/productos/ejemplo-orejera/', unknown), undefined, String(unknown));
  }
  // Sin dirección del sitio, el mensaje simplemente no lleva la línea «Enlace».
  const message = messages.product({ ...product, url: absoluteUrl('/productos/ejemplo-guante-recubierto/', undefined) });
  assert.equal(message, messages.product(product));
  assert.doesNotMatch(message, /Enlace/);
});

test('withPageLink agrega en el navegador el enlace que no se conocía al compilar', () => {
  const built = contactLinks.product(product);
  const complete = contactLinks.product({ ...product, url: pageUrl });
  assert.equal(withPageLink(built.whatsapp, pageUrl), complete.whatsapp);
  assert.equal(withPageLink(built.mailto, pageUrl), complete.mailto);
  const sheet = contactLinks.datasheet(product);
  const completeSheet = contactLinks.datasheet({ ...product, url: pageUrl });
  assert.equal(withPageLink(sheet.whatsapp, pageUrl), completeSheet.whatsapp);
  assert.equal(withPageLink(sheet.mailto, pageUrl), completeSheet.mailto);
  // Si el mensaje ya trae su enlace, no se duplica ni se cambia.
  assert.equal(withPageLink(complete.whatsapp, 'https://otro.example/'), complete.whatsapp);
  assert.equal(withPageLink(withPageLink(built.mailto, pageUrl), pageUrl), complete.mailto);
  // Sin dirección, o en un enlace que no es de cotización, no cambia nada.
  assert.equal(withPageLink(built.whatsapp, ''), built.whatsapp);
  assert.equal(withPageLink(built.whatsapp, undefined), built.whatsapp);
  assert.equal(withPageLink(`https://wa.me/${DIGITS}`, pageUrl), `https://wa.me/${DIGITS}`);
  assert.equal(withPageLink(`mailto:${EMAIL}`, pageUrl), `mailto:${EMAIL}`);
  assert.equal(withPageLink('https://www.ansell.com/mx/es/industrial?text=hola', pageUrl), 'https://www.ansell.com/mx/es/industrial?text=hola');
  assert.equal(withPageLink(`https://wa.me/${DIGITS}?text=%E0%A4%A`, pageUrl), `https://wa.me/${DIGITS}?text=%E0%A4%A`);
  assert.equal(withPageLink(undefined, pageUrl), '');
  assert.equal(withPageLink(null, pageUrl), '');
});

test('withRequestDescription escribe en el navegador lo que el cliente buscó', () => {
  const empty = contactLinks.specialRequest();
  const filled = contactLinks.specialRequest({ query: 'guante para ácido' });
  assert.equal(withRequestDescription(empty.whatsapp, 'guante para ácido'), filled.whatsapp);
  assert.equal(withRequestDescription(empty.mailto, 'guante para ácido'), filled.mailto);
  assert.equal(withRequestDescription(empty.whatsapp, '  guante\npara   ácido '), filled.whatsapp);
  assert.equal(withRequestDescription(filled.whatsapp, ''), empty.whatsapp);
  assert.equal(whatsappText(withRequestDescription(empty.whatsapp, 'y'.repeat(900))).split('\n')[1], `Descripción o uso: ${'y'.repeat(200)}`);
  // En un mensaje sin esa línea no cambia nada.
  const general = contactLinks.general();
  assert.equal(withRequestDescription(general.whatsapp, 'guante'), general.whatsapp);
  assert.equal(withRequestDescription(general.mailto, 'guante'), general.mailto);
});

test('el recorte a 200 caracteres no parte un emoji ni deja caracteres sueltos que rompan el enlace', () => {
  const descriptionOf = url => whatsappText(url).split('\n')[1];
  const empty = contactLinks.specialRequest();
  // 🧤 ocupa dos unidades de UTF-16: con 199 letras delante, cortar por unidades lo partía por la mitad.
  for (const before of [198, 199, 200]) {
    const query = `${'a'.repeat(before)}🧤 resto`;
    const expected = [...`${'a'.repeat(before)}🧤 resto`].slice(0, 200).join('').trim();
    assert.equal(requestDescription(query), expected, String(before));
    assert.ok(requestDescription(query).isWellFormed(), String(before));
    // En la compilación ya no lanza URIError, y en el navegador el borrador sí recibe la búsqueda.
    const pair = contactLinks.specialRequest({ query });
    assert.equal(descriptionOf(pair.whatsapp), `Descripción o uso: ${expected}`, String(before));
    assert.ok(messages.specialRequest({ query }).isWellFormed());
    assert.equal(descriptionOf(withRequestDescription(empty.whatsapp, query)), `Descripción o uso: ${expected}`, String(before));
    assert.equal(mailtoParts(withRequestDescription(empty.mailto, query)).body.split('\r\n')[1], `Descripción o uso: ${expected}`, String(before));
  }
  // Un carácter suelto (mitad de un par sustituto) se descarta en lugar de romper el enlace.
  const lone = 'Guante \uD83E recubierto';
  assert.equal(requestDescription(lone), 'Guante recubierto');
  assert.equal(descriptionOf(withRequestDescription(empty.whatsapp, lone)), 'Descripción o uso: Guante recubierto');
  const broken = { brandName: 'Marca \uDC00', code: 'X-1', name: 'Guante \uD800' };
  assert.doesNotThrow(() => contactLinks.product(broken));
  assert.equal(messages.product(broken).split('\n')[1], 'Producto: Marca X-1 (Guante)');
  assert.doesNotThrow(() => whatsappUrl('Hola \uD800'));
  assert.doesNotThrow(() => mailtoUrl({ subject: 'Hola \uD800', body: 'Texto \uDFFF' }));
  assert.equal(whatsappText(whatsappUrl('Hola \uD800 y 🧤')), 'Hola  y 🧤');
  // El límite para texto sin emojis no cambia.
  assert.equal(requestDescription('ñ'.repeat(300)), 'ñ'.repeat(200));
});

test('createContact usa los datos que recibe y rechaza datos de contacto mal formados', () => {
  const other = createContact({ name: 'Negocio de prueba', contactFirstName: 'Persona', email: 'prueba@example.invalid', whatsappDigits: '5215500000000', whatsappDisplay: '+52 1 55 0000 0000' });
  assert.equal(other.messages.general(), 'Hola, Persona. Quiero solicitar una cotización con Negocio de prueba.');
  assert.equal(other.whatsappUrl('Hola'), 'https://wa.me/5215500000000?text=Hola');
  assert.equal(other.mailtoUrl({ subject: 'Hola' }), 'mailto:prueba@example.invalid?subject=Hola');
  assert.equal(buildWhatsappUrl('5215500000000', 'Hola'), 'https://wa.me/5215500000000?text=Hola');
  assert.equal(buildMailtoUrl('prueba@example.invalid', { body: 'a\nb' }), 'mailto:prueba@example.invalid?body=a%0D%0Ab');
  const valid = { name: 'Negocio de prueba', contactFirstName: 'Persona', email: 'prueba@example.invalid', whatsappDigits: '5215500000000', whatsappDisplay: '+52 1 55 0000 0000' };
  for (const whatsappDigits of ['+52 1 55 0000 0000', '52-1-55', '', undefined, '123']) {
    assert.throws(() => createContact({ ...valid, whatsappDigits }), /whatsappDigits debe contener solo dígitos/, String(whatsappDigits));
  }
  for (const email of ['', 'sin-arroba', 'a@b', 'a b@example.invalid', 'a@example.invalid?subject=x', undefined]) {
    assert.throws(() => createContact({ ...valid, email }), /email no tiene forma de dirección de correo/, String(email));
  }
  assert.throws(() => createContact({ ...valid, contactFirstName: ' ' }), /faltan contactFirstName o name/);
  assert.throws(() => createContact({ ...valid, name: undefined }), /faltan contactFirstName o name/);
  assert.throws(() => createContact(undefined), /whatsappDigits/);
});

test('contact.mjs no se puede cargar en un navegador', async () => {
  globalThis.document = {};
  try {
    await assert.rejects(import('../src/lib/contact.mjs?navegador'), /solo para compilación/);
  } finally {
    delete globalThis.document;
  }
});

test('requestDescription: una búsqueda que no muestra nada (U+200D, U+00AD, U+FE0F…) no entra en el borrador', () => {
  for (const query of ['\u200D', '\u200C\u200D', '\u00AD', '\u2064', '\uFE0F', '\u{E0041}', '\u180E', '\u034F', '\u206A', '\u200D \u200D\u0000\u202E']) {
    assert.equal(requestDescription(query), '', JSON.stringify(query));
    const links = contactLinks.specialRequest();
    assert.equal(withRequestDescription(links.whatsapp, query), withRequestDescription(links.whatsapp, ''), JSON.stringify(query));
  }
  assert.equal(requestDescription('casco\u200D'), 'casco\u200D');
});

test('el número que muestran las páginas y el que abren los enlaces son las mismas cifras (whatsappDisplay y whatsappDigits)', () => {
  // Los datos de hoy pasan: «+52 1 221 400 2219» son las cifras de 5212214002219.
  assert.equal(business.whatsappDisplay.replace(/\D/g, ''), business.whatsappDigits);
  assert.doesNotThrow(() => createContact(business));
  const valid = { name: 'Negocio de prueba', contactFirstName: 'Persona', email: 'prueba@example.invalid', whatsappDigits: '5215500000000', whatsappDisplay: '+52 1 55 0000 0000' };
  assert.doesNotThrow(() => createContact(valid));
  // Otros espacios u otra puntuación con las mismas cifras pasan.
  for (const whatsappDisplay of ['5215500000000', '+52 (1) 55-0000-0000', '+52 1 55 0000 0000', ' +52 1 55 0000 0000 ', '+52.1.55.0000.0000']) {
    assert.doesNotThrow(() => createContact({ ...valid, whatsappDisplay }), whatsappDisplay);
  }
  // Una cifra cambiada, una de más o de menos, o el número «normalizado» sin el 1, fallan con los dos campos nombrados.
  for (const whatsappDisplay of ['+52 1 55 0000 0001', '+52 1 55 0000 00000', '+52 1 55 0000 000', '+52 55 0000 0000', '+52 1 221 400 2219']) {
    assert.throws(() => createContact({ ...valid, whatsappDisplay }), /whatsappDisplay.*whatsappDigits.*no son el mismo número/, whatsappDisplay);
  }
  // El de los datos del sitio, con una cifra cambiada, también.
  assert.throws(() => createContact({ ...business, whatsappDisplay: '+52 1 221 400 2218' }), /«\+52 1 221 400 2218».*«5212214002219»/);
  // Sin el número que se muestra (falta, vacío o sin cifras) no hay con qué comparar: falla.
  for (const whatsappDisplay of [undefined, null, '', '   ', 'WhatsApp']) {
    assert.throws(() => createContact({ ...valid, whatsappDisplay }), /whatsappDisplay/, String(whatsappDisplay));
  }
  const withoutDisplay = Object.fromEntries(Object.entries(valid).filter(([key]) => key !== 'whatsappDisplay'));
  assert.throws(() => createContact(/** @type {any} */ (withoutDisplay)), /falta whatsappDisplay/);
});

test('al compilar, un error de los datos de contacto dice en qué archivo se corrigen', async () => {
  // contact-core.mjs también llega al navegador y no nombra archivos; contact.mjs, que lee business.json, sí.
  const { contactFromBusiness } = await import('../src/lib/contact.mjs');
  assert.equal(contactFromBusiness(business).whatsappUrl('Hola'), whatsappUrl('Hola'));
  for (const [changes, reason] of [
    [{ whatsappDisplay: '+52 1 221 400 2218' }, /whatsappDisplay \(«\+52 1 221 400 2218»\) y whatsappDigits \(«5212214002219»\) no son el mismo número/],
    [{ whatsappDisplay: undefined }, /falta whatsappDisplay/],
    [{ email: 'sin-arroba' }, /email no tiene forma/],
  ]) {
    assert.throws(() => contactFromBusiness({ ...business, ...changes }), error => reason.test(error.message) && /src\/data\/business\.json/.test(error.message) && error.cause instanceof Error, JSON.stringify(changes));
  }
});

test('un producto sin código propio se nombra «Marca (Nombre)» en el mensaje y por su marca en el asunto, sin huecos', () => {
  const family = { brandName: 'Marca de ejemplo', code: '', name: 'Respirador de ejemplo' };
  const message = messages.product({ ...family, url: pageUrl });
  assert.equal(message.split('\n')[1], 'Producto: Marca de ejemplo (Respirador de ejemplo)');
  assert.doesNotMatch(message, / {2}|\( |\(\)| \)/);
  assert.equal(subjects.product(family), 'Solicitud de cotización: Marca de ejemplo');
  assert.equal(messages.datasheet(family), `Hola, ${business.contactFirstName}. ¿Me puedes compartir la ficha técnica de Marca de ejemplo (Respirador de ejemplo)?`);
  assert.equal(messages.retired(family).split('\n')[1], 'Producto: Marca de ejemplo (Respirador de ejemplo)');
});
