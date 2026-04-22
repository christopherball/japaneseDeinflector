import type { LexiconBundle, LexiconEntry } from './types';

export interface LexiconIndex {
  bundle: LexiconBundle;
  bySurface: Map<string, LexiconEntry[]>;
  byId: Map<string, LexiconEntry>;
}

function compareLexiconEntries(left: LexiconEntry, right: LexiconEntry) {
  if (right.priority !== left.priority) {
    return right.priority - left.priority;
  }

  const leftReading = left.reading ?? left.lemma;
  const rightReading = right.reading ?? right.lemma;
  const readingDiff = leftReading.localeCompare(rightReading, 'ja');
  if (readingDiff !== 0) {
    return readingDiff;
  }

  const lemmaDiff = left.lemma.localeCompare(right.lemma, 'ja');
  if (lemmaDiff !== 0) {
    return lemmaDiff;
  }

  return left.id.localeCompare(right.id, 'ja');
}

export function createLexiconIndex(bundle: LexiconBundle): LexiconIndex {
  const bySurface = new Map<string, LexiconEntry[]>();
  const byId = new Map<string, LexiconEntry>();

  for (const entry of bundle.entries) {
    byId.set(entry.id, entry);
    for (const surface of entry.surfaces) {
      const existing = bySurface.get(surface) ?? [];
      existing.push(entry);
      existing.sort(compareLexiconEntries);
      bySurface.set(surface, existing);
    }
  }

  return { bundle, bySurface, byId };
}

let cachedIndexPromise: Promise<LexiconIndex> | undefined;

export async function loadLexiconIndex(): Promise<LexiconIndex> {
  cachedIndexPromise ??= fetch(`${import.meta.env.BASE_URL}data/lexicon.generated.json`)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Unable to load lexicon: ${response.status}`);
      }

      const bundle = (await response.json()) as LexiconBundle;
      return createLexiconIndex(bundle);
    });

  return cachedIndexPromise;
}

export function resetLexiconIndexCache() {
  cachedIndexPromise = undefined;
}
