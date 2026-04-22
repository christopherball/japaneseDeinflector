import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';
import { lexiconSupplement } from '../src/data/lexiconSupplement';
import type { LexiconBundle, LexiconEntry, VerbValency } from '../src/morphology/types';

type JmdictValue = string | number | undefined | null;

interface JmdictEntry {
  ent_seq: JmdictValue;
  k_ele?: Array<{ keb?: JmdictValue; ke_pri?: JmdictValue | JmdictValue[]; ke_inf?: JmdictValue | JmdictValue[] }> | { keb?: JmdictValue; ke_pri?: JmdictValue | JmdictValue[]; ke_inf?: JmdictValue | JmdictValue[] };
  r_ele: Array<{ reb?: JmdictValue; re_pri?: JmdictValue | JmdictValue[]; re_inf?: JmdictValue | JmdictValue[] }> | { reb?: JmdictValue; re_pri?: JmdictValue | JmdictValue[]; re_inf?: JmdictValue | JmdictValue[] };
  sense: Array<{ pos?: JmdictValue | JmdictValue[]; gloss?: JmdictValue | JmdictValue[]; misc?: JmdictValue | JmdictValue[] }> | { pos?: JmdictValue | JmdictValue[]; gloss?: JmdictValue | JmdictValue[]; misc?: JmdictValue | JmdictValue[] };
}

const PRIORITY_FLOOR_BY_ID: Record<string, number> = {
  // A few very common lemmas are under-ranked by raw JMdict priority tag counts alone.
  'jmdict:1578850': 9,
  'jmdict:1519210': 12
};

function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function toStringArray(value: JmdictValue | JmdictValue[]): string[] {
  return toArray(value)
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
}

function loadXmlText(sourcePath: string): Promise<string> {
  return readFile(sourcePath).then((buffer) => {
    const content = sourcePath.endsWith('.gz') ? gunzipSync(buffer).toString('utf8') : buffer.toString('utf8');
    return content;
  });
}

function replaceEntities(xml: string): string {
  const entityMap = new Map<string, string>();
  const entityPattern = /<!ENTITY\s+([^\s]+)\s+"([^"]+)">/g;

  for (const match of xml.matchAll(entityPattern)) {
    entityMap.set(match[1], match[2]);
  }

  let resolved = xml;
  for (const [entity, value] of entityMap.entries()) {
    resolved = resolved.replaceAll(`&${entity};`, value);
  }

  return resolved.replace(/<!DOCTYPE JMdict \[[\s\S]*?\]>/, '');
}

function inferPos(allPos: string[]): Pick<LexiconEntry, 'posClass' | 'subtype'> | null {
  if (allPos.some((pos) => pos.startsWith('Ichidan verb'))) {
    return { posClass: 'verb', subtype: 'ichidan' };
  }

  if (allPos.some((pos) => pos.startsWith("Godan verb - Iku/Yuku"))) {
    return { posClass: 'verb', subtype: 'godan-iku' };
  }

  const godanMatch = allPos.find((pos) => pos.startsWith("Godan verb with '"));
  if (godanMatch) {
    const ending = godanMatch.match(/'(.+)'/)?.[1];
    return ending ? { posClass: 'verb', subtype: `godan-${ending}` } : { posClass: 'verb', subtype: 'godan' };
  }

  if (allPos.some((pos) => pos.startsWith('Kuru verb'))) {
    return { posClass: 'verb', subtype: 'kuru' };
  }

  if (allPos.some((pos) => pos.startsWith('suru verb'))) {
    return { posClass: 'verb', subtype: 'suru' };
  }

  if (allPos.some((pos) => pos.startsWith('adjective (keiyoushi)'))) {
    return { posClass: 'i-adjective', subtype: 'i-adjective' };
  }

  if (allPos.some((pos) => pos.startsWith('adjectival nouns'))) {
    return { posClass: 'na-adjective', subtype: 'na-adjective' };
  }

  if (allPos.some((pos) => pos.startsWith('archaic/formal form of na-adjective'))) {
    return { posClass: 'na-adjective', subtype: 'na-adjective' };
  }

  return null;
}

function deriveFlags(entry: JmdictEntry): string[] {
  const senses = toArray(entry.sense);
  const flags = new Set<string>();

  for (const sense of senses) {
    for (const misc of toStringArray(sense.misc)) {
      if (misc.includes('word usually written using kana alone')) {
        flags.add('usually-kana');
      }
      if (misc.includes('colloquial')) {
        flags.add('colloquial');
      }
      if (misc.includes('archaism')) {
        flags.add('archaic');
      }
    }
  }

  return [...flags];
}

function collectSenses(entry: JmdictEntry): string[][] {
  const senses: string[][] = [];

  for (const sense of toArray(entry.sense)) {
    const glosses = [...new Set(toStringArray(sense.gloss))].slice(0, 4);
    if (glosses.length > 0) {
      senses.push(glosses);
    }

    if (senses.length >= 4) {
      break;
    }
  }

  return senses;
}

function deriveVerbValency(entry: JmdictEntry): VerbValency | undefined {
  const allSensePos = toArray(entry.sense).flatMap((sense) => toStringArray(sense.pos));
  const hasTransitive = allSensePos.some(
    (pos) => pos === 'transitive verb' || pos.startsWith('transitive verb ')
  );
  const hasIntransitive = allSensePos.some(
    (pos) => pos === 'intransitive verb' || pos.startsWith('intransitive verb ')
  );

  if (hasTransitive && hasIntransitive) {
    return 'ambitransitive';
  }

  if (hasTransitive) {
    return 'transitive';
  }

  if (hasIntransitive) {
    return 'intransitive';
  }

  return undefined;
}

function collectSurfaces(entry: JmdictEntry): { surfaces: string[]; reading?: string; priority: number } {
  const surfaces = new Set<string>();
  let priority = 0;

  for (const kanji of toArray(entry.k_ele)) {
    if (kanji?.keb) {
      surfaces.add(String(kanji.keb));
    }
    priority += toStringArray(kanji?.ke_pri).length;
  }

  let reading: string | undefined;
  for (const kana of toArray(entry.r_ele)) {
    if (kana?.reb) {
      const reb = String(kana.reb);
      surfaces.add(reb);
      reading ??= reb;
    }
    priority += toStringArray(kana?.re_pri).length;
  }

  return { surfaces: [...surfaces], reading, priority };
}

function isUsefulSurface(surface: string): boolean {
  if (!surface) {
    return false;
  }

  if (surface.includes(' ')) {
    return false;
  }

  if (surface.length > 20) {
    return false;
  }

  return true;
}

function entryToLexicon(entry: JmdictEntry): LexiconEntry | null {
  const allPos = toArray(entry.sense).flatMap((sense) => toStringArray(sense.pos));
  const posInfo = inferPos(allPos);

  if (!posInfo) {
    return null;
  }

  const { surfaces, reading, priority } = collectSurfaces(entry);
  const usefulSurfaces = surfaces.filter(isUsefulSurface);
  if (usefulSurfaces.length === 0) {
    return null;
  }

  const lemma = usefulSurfaces[0];
  const senses = collectSenses(entry);
  const glosses = senses.flat();
  if (glosses.length === 0) {
    return null;
  }

  const id = `jmdict:${String(entry.ent_seq)}`;
  const adjustedPriority = Math.max(priority, PRIORITY_FLOOR_BY_ID[id] ?? 0);

  return {
    id,
    lemma,
    surfaces: usefulSurfaces,
    reading,
    posClass: posInfo.posClass,
    subtype: posInfo.subtype,
    verbValency: posInfo.posClass === 'verb' ? deriveVerbValency(entry) : undefined,
    senses,
    glosses,
    priority: adjustedPriority,
    flags: deriveFlags(entry),
    source: 'jmdict'
  };
}

async function main() {
  const inputPath = process.argv[2] ? resolve(process.argv[2]) : '/tmp/JMdict_e.gz';
  const outputPath = resolve('public/data/lexicon.generated.json');
  const xml = replaceEntities(await loadXmlText(inputPath));

  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    trimValues: true
  });

  const parsed = parser.parse(xml) as { JMdict: { entry: JmdictEntry[] | JmdictEntry } };
  const rawEntries = toArray(parsed.JMdict.entry);

  const generatedEntries = rawEntries
    .map(entryToLexicon)
    .filter((entry): entry is LexiconEntry => entry !== null);

  const deduped = new Map<string, LexiconEntry>();
  for (const entry of [...generatedEntries, ...lexiconSupplement]) {
    deduped.set(entry.id, {
      ...entry,
      surfaces: [...new Set(entry.surfaces)]
    });
  }

  const bundle: LexiconBundle = {
    metadata: {
      generatedAt: new Date().toISOString(),
      sourceName: 'JMdict/EDRDG trimmed morphology lexicon',
      sourceUrl: 'https://www.edrdg.org/jmdict/j_jmdict.html',
      licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
      entryCount: deduped.size
    },
    entries: [...deduped.values()].sort((left, right) => {
      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }

      return left.lemma.localeCompare(right.lemma, 'ja');
    })
  };

  await mkdir(resolve('public/data'), { recursive: true });
  await writeFile(outputPath, JSON.stringify(bundle, null, 2));
  console.log(`Wrote ${bundle.metadata.entryCount} lexicon entries to ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
