// Los logotipos de las marcas que manejamos (src/assets/marcas/{id}.svg o .webp) y el tamaño con que se dibujan. De dónde
// salió cada uno: docs/licencias-de-terceros.md, «Logotipos de las marcas». Solo de compilación (lee imágenes).
import type { ImageMetadata } from 'astro';

const files = import.meta.glob('../assets/marcas/*.{svg,webp}', { eager: true, import: 'default' }) as Record<string, ImageMetadata>;
const logos = new Map(Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), file]));

// Dieciocho logotipos en una retícula se ven parejos cuando ocupan la misma superficie, no el mismo alto: uno alargado va
// más bajo y uno cuadrado más angosto. Los topes evitan que uno muy alargado llegue a los filetes de su celda.
const AREA = 4600;
const MAX_WIDTH = 136;
const MAX_HEIGHT = 58;
/** Corrección a ojo: las placas y las letras macizas pesan más que su superficie; los dibujos con aire, menos. */
const WEIGHT: Readonly<Record<string, number>> = { '3m': 0.84, msa: 0.9, 'mcr-safety': 1.12, 'safe-fit': 1.08, lakeland: 1.04, 'safety-guardian': 1.22 };

export interface BrandLogo { src: string; width: number; height: number }

/** El logotipo de una marca con su tamaño en CSS; `undefined` si no tiene (la celda muestra entonces su nombre). */
export function brandLogo(id: string, scale = 1): BrandLogo | undefined {
  const file = logos.get(id);
  if (!file) return undefined;
  const ratio = file.width / file.height;
  const ideal = Math.sqrt(AREA * ratio) * (WEIGHT[id] ?? 1);
  const width = Math.min(ideal, MAX_WIDTH * (WEIGHT[id] ?? 1), MAX_HEIGHT * ratio) * scale;
  return { src: file.src, width: Math.round(width), height: Math.round(width / ratio) };
}
