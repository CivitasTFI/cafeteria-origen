import { crc32, deflateSync } from 'node:zlib';

function bloquePng(tipo: string, contenido: Buffer): Buffer {
  const bloque = Buffer.alloc(contenido.length + 12);
  bloque.writeUInt32BE(contenido.length, 0);
  bloque.write(tipo, 4, 'ascii');
  contenido.copy(bloque, 8);
  bloque.writeUInt32BE(crc32(bloque.subarray(4, -4)), bloque.length - 4);
  return bloque;
}

export function pngDePrueba(tamano?: number): Buffer {
  const firma = Buffer.from('89504e470d0a1a0a', 'hex');
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(1, 0);
  cabecera.writeUInt32BE(1, 4);
  cabecera[8] = 8;
  cabecera[9] = 2;
  const inicio = Buffer.concat([firma, bloquePng('IHDR', cabecera)]);
  const pixeles = bloquePng('IDAT', deflateSync(Buffer.from([0, 135, 86, 56])));
  const fin = bloquePng('IEND', Buffer.alloc(0));
  if (tamano === undefined) return Buffer.concat([inicio, pixeles, fin]);

  const texto = Buffer.alloc(tamano - inicio.length - pixeles.length - fin.length - 12, 'a');
  texto.write('Comentario\0', 0, 'ascii');
  return Buffer.concat([inicio, bloquePng('tEXt', texto), pixeles, fin]);
}

export function cuerpoDeImagen(imagen = pngDePrueba(), nombre = 'cafe.png') {
  return { nombre, contenidoBase64: imagen.toString('base64') };
}
