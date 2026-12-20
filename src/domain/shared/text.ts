export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function uniqueSlug(
  requested: string,
  existing: { id: string; slug: string }[],
  currentId?: string,
): string {
  const base = slugify(requested) || "pieza";
  let slug = base;
  let n = 2;
  const taken = (candidate: string) =>
    existing.some((item) => item.slug === candidate && item.id !== currentId);
  while (taken(slug)) {
    slug = `${base}-${n}`.slice(0, 70);
    n += 1;
  }
  return slug;
}

const DATA_IMAGE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/** Acepta URLs http(s) y las imágenes en data URL que genera la subida del modo demo. */
export function safeImage(url: string): string | null {
  if (!url.trim()) return null;
  if (DATA_IMAGE.test(url.trim())) return url.trim();
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export function leadText(days: number): string {
  return days === 1 ? "Llega en 1 día" : `Llega en unos ${days} días`;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}
