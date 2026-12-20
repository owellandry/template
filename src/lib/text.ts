export function euros(cents: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function eurosToCents(value: string): number {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Escribe el importe en euros, por ejemplo 18,50.");
  }
  return Math.round(Number(normalized) * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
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

export function safeImage(url: string): string | null {
  if (!url.trim()) return null;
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
