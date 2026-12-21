import qrcode from "qrcode-generator";

/** Matriz de módulos de un QR (true = módulo oscuro), con corrección de errores M. */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
}

const QUIET = 4;

/** Trazado SVG del QR (módulos oscuros como rectángulos) y tamaño del lienzo con zona de silencio. */
export function qrPath(text: string): { size: number; d: string } {
  const modules = qrModules(text);
  let d = "";
  modules.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      let end = x;
      while (end < row.length && row[end]) end += 1;
      d += `M${x + QUIET} ${y + QUIET}h${end - x}v1h${x - end}z`;
      x = end;
    }
  });
  return { size: modules.length + QUIET * 2, d };
}

/** SVG del QR como texto (para exportar o probar). */
export function qrSvg(text: string, pixels = 140): string {
  const { size, d } = qrPath(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${pixels}" height="${pixels}" shape-rendering="crispEdges" role="img" aria-label="Código QR de cotejo de la factura"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
