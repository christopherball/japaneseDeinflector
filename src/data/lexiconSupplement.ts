import type { LexiconEntry } from '../morphology/types';

export const lexiconSupplement: LexiconEntry[] = [
  {
    id: 'supp:copula-da',
    lemma: 'だ',
    surfaces: ['だ'],
    reading: 'だ',
    posClass: 'copula',
    subtype: 'plain-copula',
    glosses: ['copula'],
    priority: 100,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:aux-nai',
    lemma: 'ない',
    surfaces: ['ない'],
    reading: 'ない',
    posClass: 'auxiliary',
    subtype: 'negative-auxiliary',
    glosses: ['not', 'nonexistent'],
    priority: 94,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:aux-iru',
    lemma: 'いる',
    surfaces: ['いる'],
    reading: 'いる',
    posClass: 'auxiliary',
    subtype: 'progressive-auxiliary',
    glosses: ['be doing', 'be in a state'],
    priority: 86,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:aux-oku',
    lemma: 'おく',
    surfaces: ['おく'],
    reading: 'おく',
    posClass: 'auxiliary',
    subtype: 'preparatory-auxiliary',
    glosses: ['do in advance', 'leave as is'],
    priority: 86,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:aux-souda',
    lemma: 'そうだ',
    surfaces: ['そうだ'],
    reading: 'そうだ',
    posClass: 'auxiliary',
    subtype: 'hearsay-auxiliary',
    glosses: ['it is said that', 'I hear that'],
    priority: 72,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:aux-sou',
    lemma: 'そう',
    surfaces: ['そう'],
    reading: 'そう',
    posClass: 'auxiliary',
    subtype: 'appearance-auxiliary',
    glosses: ['looks like', 'seems'],
    priority: 70,
    flags: ['morphology-supplement'],
    source: 'supplement'
  },
  {
    id: 'supp:expr-mitaida',
    lemma: 'みたいだ',
    surfaces: ['みたいだ'],
    reading: 'みたいだ',
    posClass: 'copula',
    subtype: 'plain-copula',
    glosses: ['seems like', 'looks like', 'apparently'],
    priority: 68,
    flags: ['morphology-supplement'],
    source: 'supplement'
  }
];
