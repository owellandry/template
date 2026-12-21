import { foldText } from "@/domain/shipping/shipping";

/** Distancia de edición de Damerau-Levenshtein (con transposiciones), cortada en `max + 1`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  const first = rows[0];
  if (!first) return max + 1;
  for (let j = 0; j <= b.length; j += 1) first[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = rows[i] as number[];
      const up = rows[i - 1] as number[];
      let best = Math.min((up[j] as number) + 1, (row[j - 1] as number) + 1, (up[j - 1] as number) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, ((rows[i - 2] as number[])[j - 2] as number) + 1);
      }
      row[j] = best;
    }
  }
  return Math.min((rows[a.length] as number[])[b.length] as number, max + 1);
}

/** Trigramas de una palabra con relleno (`  ca`, ` cas`, `asa`, `sa `). */
export function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i += 1) out.add(padded.slice(i, i + 3));
  return out;
}

/** Similitud de Dice entre los trigramas de dos palabras (0 a 1). */
export function trigramSimilarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  let shared = 0;
  for (const gram of ta) if (tb.has(gram)) shared += 1;
  return (2 * shared) / (ta.size + tb.size);
}

function words(text: string): string[] {
  return foldText(text)
    .split(/[^a-z0-9ñ]+/)
    .filter((word) => word.length > 0);
}

/** Cuánto se parece un término de búsqueda a una palabra del catálogo (0 = nada). */
export function termSimilarity(term: string, word: string): number {
  if (word === term) return 1;
  if (term.length >= 3 && word.startsWith(term)) return 0.95;
  if (term.length < 3) return 0;
  // Faltas de una letra en palabras cortas, hasta dos en las largas.
  const allowed = term.length <= 3 ? 0 : term.length <= 6 ? 1 : 2;
  if (allowed > 0) {
    const distance = Math.min(editDistance(term, word, allowed), editDistance(term, word.slice(0, term.length + 1), allowed));
    if (distance <= allowed) return 0.9 - distance * 0.15;
  }
  const dice = trigramSimilarity(term, word);
  return dice >= 0.55 ? dice * 0.8 : 0;
}

/**
 * Puntuación de un texto frente a la búsqueda: la media de lo bien que casa cada término con la mejor
 * palabra del texto. Si algún término no casa con nada, es 0 (todas las palabras tienen que aparecer).
 */
export function fuzzyScore(text: string, query: string): number {
  const terms = words(query);
  if (terms.length === 0) return 0;
  const pool = words(text);
  let total = 0;
  for (const term of terms) {
    let best = 0;
    for (const word of pool) {
      best = Math.max(best, termSimilarity(term, word));
      if (best === 1) break;
    }
    if (best === 0) return 0;
    total += best;
  }
  return total / terms.length;
}
