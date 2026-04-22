import { lexiconSupplement } from '../data/lexiconSupplement';
import type { LexiconBundle } from '../morphology/types';

export const testLexiconBundle: LexiconBundle = {
  metadata: {
    generatedAt: '2026-04-19T00:00:00.000Z',
    sourceName: 'Test morphology lexicon',
    sourceUrl: 'https://example.invalid/jmdict-test',
    licenseUrl: 'https://example.invalid/licence',
    entryCount: 0
  },
  entries: [
    {
      id: 'test:yameru',
      lemma: '止める',
      surfaces: ['止める', '已める', '廃める', 'やめる'],
      reading: 'やめる',
      posClass: 'verb',
      subtype: 'ichidan',
      verbValency: 'transitive',
      senses: [
        ['to stop (an activity)', 'to cease', 'to discontinue', 'to end'],
        ['to cancel', 'to abandon', 'to give up', 'to abolish']
      ],
      glosses: ['to stop (an activity)', 'to cease', 'to discontinue', 'to end', 'to cancel', 'to abandon', 'to give up', 'to abolish'],
      priority: 20,
      flags: ['usually-kana'],
      source: 'jmdict'
    },
    {
      id: 'test:yameru-resign',
      lemma: '辞める',
      surfaces: ['辞める', '罷める', '退める', 'やめる'],
      reading: 'やめる',
      posClass: 'verb',
      subtype: 'ichidan',
      verbValency: 'intransitive',
      senses: [['to resign', 'to retire', 'to quit', "to leave (one's job, etc.)"]],
      glosses: ['to resign', 'to retire', 'to quit', "to leave (one's job, etc.)"],
      priority: 18,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:yameteoku',
      lemma: 'やめておく',
      surfaces: ['やめておく'],
      reading: 'やめておく',
      posClass: 'verb',
      subtype: 'godan-ku',
      verbValency: 'transitive',
      senses: [['to stop in advance']],
      glosses: ['to stop in advance'],
      priority: 18,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:yamu-stop',
      lemma: '止む',
      surfaces: ['止む', 'やむ'],
      reading: 'やむ',
      posClass: 'verb',
      subtype: 'godan-mu',
      verbValency: 'intransitive',
      senses: [['to stop', 'to cease']],
      glosses: ['to stop', 'to cease'],
      priority: 18,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:yamu-sick',
      lemma: '病む',
      surfaces: ['病む', 'やむ'],
      reading: 'やむ',
      posClass: 'verb',
      subtype: 'godan-mu',
      verbValency: 'intransitive',
      senses: [['to fall ill', 'to suffer from illness']],
      glosses: ['to fall ill', 'to suffer from illness'],
      priority: 17,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:taberu',
      lemma: '食べる',
      surfaces: ['食べる', 'たべる'],
      reading: 'たべる',
      posClass: 'verb',
      subtype: 'ichidan',
      verbValency: 'transitive',
      senses: [['to eat']],
      glosses: ['to eat'],
      priority: 20,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:yomu',
      lemma: '読む',
      surfaces: ['読む', 'よむ'],
      reading: 'よむ',
      posClass: 'verb',
      subtype: 'godan-mu',
      verbValency: 'transitive',
      senses: [['to read']],
      glosses: ['to read'],
      priority: 20,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:takai',
      lemma: '高い',
      surfaces: ['高い', 'たかい'],
      reading: 'たかい',
      posClass: 'i-adjective',
      subtype: 'i-adjective',
      senses: [
        ['high', 'tall'],
        ['expensive', 'high-priced'],
        ['high (level)', 'above average (in degree, quality, etc.)'],
        ['loud']
      ],
      glosses: ['high', 'tall', 'expensive', 'high-priced', 'high (level)', 'above average (in degree, quality, etc.)', 'loud'],
      priority: 20,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:miru',
      lemma: '見る',
      surfaces: ['見る', 'みる'],
      reading: 'みる',
      posClass: 'verb',
      subtype: 'ichidan',
      verbValency: 'transitive',
      senses: [['to see']],
      glosses: ['to see'],
      priority: 20,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:iku',
      lemma: '行く',
      surfaces: ['行く', 'いく'],
      reading: 'いく',
      posClass: 'verb',
      subtype: 'godan-iku',
      verbValency: 'intransitive',
      senses: [['to go']],
      glosses: ['to go'],
      priority: 20,
      flags: [],
      source: 'jmdict'
    },
    {
      id: 'test:suru',
      lemma: '為る',
      surfaces: ['為る', 'する'],
      reading: 'する',
      posClass: 'verb',
      subtype: 'suru',
      verbValency: 'ambitransitive',
      senses: [['to do', 'to carry out', 'to perform']],
      glosses: ['to do', 'to carry out', 'to perform'],
      priority: 20,
      flags: ['usually-kana'],
      source: 'jmdict'
    },
    ...lexiconSupplement
  ]
};

testLexiconBundle.metadata.entryCount = testLexiconBundle.entries.length;
