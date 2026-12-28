export interface MatchCandidate {
  id: string;
  title: string;
  to: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Case-insensitive prefix/substring match of a bad route id against a module's catalog.
 * Whole-query prefix and substring hits rank above single-word hits; ties keep catalog order.
 */
export function closeMatches(query: string, candidates: readonly MatchCandidate[], max = 5): MatchCandidate[] {
  const q = norm(safeDecode(query));
  if (!q) return [];
  const words = q.split(' ').filter((w) => w.length >= 2);
  const seen = new Set<string>();
  return candidates
    .map((c, i) => {
      const id = norm(c.id);
      const title = norm(c.title);
      let score = 0;
      if (id.startsWith(q) || title.startsWith(q)) score += 4;
      else if (id.includes(q) || title.includes(q)) score += 3;
      else if (id && q.includes(id)) score += 2;
      for (const w of words) {
        const hay = `${id} ${title}`.split(' ');
        if (hay.some((h) => h.startsWith(w))) score += 1;
        else if (w.length >= 4 && (id.includes(w) || title.includes(w))) score += 0.5;
      }
      return { c, i, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((m) => m.c)
    .filter((c) => (seen.has(c.to) ? false : (seen.add(c.to), true)))
    .slice(0, max);
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
