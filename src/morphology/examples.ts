import type { ExampleCase } from './types';

export const builtInExamples: ExampleCase[] = [
  {
    label: 'やめとけ',
    input: 'やめとけ',
    description: 'Imperative plus auxiliary oku contraction chain.',
    expectedPath: ['やめる', 'やめて', 'やめておく', 'やめとく', 'やめとけ'],
    expectedLabels: ['te-form', 'auxiliary oku', 'contraction ておく → とく', 'imperative']
  },
  {
    label: '食べさせられなかった',
    input: '食べさせられなかった',
    description: 'Ichidan causative-passive stack carried through negative past.',
    expectedPath: ['食べる', '食べさせる', '食べさせられる', '食べさせられない', '食べさせられなかった']
  },
  {
    label: '行かされていた',
    input: '行かされていた',
    description: 'Godan causative passive flowing into the progressive past.',
    expectedPath: ['行く', '行かせる', '行かされる', '行かされて', '行かされている', '行かされていた']
  },
  {
    label: 'やめさせられちゃった',
    input: 'やめさせられちゃった',
    description: 'Causative passive followed by auxiliary しまう, contraction, and past.',
    expectedPath: ['やめる', 'やめさせる', 'やめさせられる', 'やめさせられて', 'やめさせられてしまう', 'やめさせられちゃう', 'やめさせられちゃった']
  },
  {
    label: '見られなくなってきた',
    input: '見られなくなってきた',
    description: 'Potential or passive base feeding a negative becoming chain and auxiliary くる.',
    expectedPath: ['見る', '見られる', '見られない', '見られなくなる', '見られなくなって', '見られなくなってくる', '見られなくなってきた']
  },
  {
    label: '行っておかなきゃ',
    input: '行っておかなきゃ',
    description: 'Conjunctive plus auxiliary おく with negative and contracted conditional.',
    expectedPath: ['行く', '行って', '行っておく', '行っておかない', '行っておかなければ', '行っておかなきゃ']
  },
  {
    label: '読んどいてくれ',
    input: '読んどいてくれ',
    description: 'Conjunctive plus auxiliary おく, contraction, and request.',
    expectedPath: ['読む', '読んで', '読んでおく', '読んどく', '読んどいて', '読んどいてくれ']
  },
  {
    label: '行けなくはない',
    input: '行けなくはない',
    description: 'Potential form with a soft double-negation hedge.',
    expectedPath: ['行く', '行ける', '行けない', '行けなくはない']
  },
  {
    label: '食べないではいられない',
    input: '食べないではいられない',
    description: 'Negative connective feeding the can’t-help-doing-it pattern.',
    expectedPath: ['食べる', '食べない', '食べないで', '食べないではいられない']
  },
  {
    label: '行かざるを得ない',
    input: '行かざるを得ない',
    description: 'Archaic negative ending inside the fixed have-no-choice pattern.',
    expectedPath: ['行く', '行かざる', '行かざるを得ない']
  },
  {
    label: '見ないわけにはいかない',
    input: '見ないわけにはいかない',
    description: 'Constraint pattern built from the plain negative.',
    expectedPath: ['見る', '見ない', '見ないわけにはいかない']
  },
  {
    label: '食べられなくもない',
    input: '食べられなくもない',
    description: 'Potential or passive chain softened by double negation.',
    expectedPath: ['食べる', '食べられる', '食べられない', '食べられなくもない']
  },
  {
    label: 'しなければならなかった',
    input: 'しなければならなかった',
    description: 'Suru obligation carried into the past.',
    expectedPath: ['する', 'しない', 'しなければ', 'しなければならない', 'しなければならなかった']
  },
  {
    label: 'させられっぱなし',
    input: 'させられっぱなし',
    description: 'Causative passive marked with っぱなし, leaving the state as-is.',
    expectedPath: ['する', 'させる', 'させられる', 'させられっぱなし']
  },
  {
    label: '行っとけばよかった',
    input: '行っとけばよかった',
    description: 'Auxiliary おく contraction feeding an added よい adjective that then takes past for hindsight.',
    expectedPath: ['行く', '行って', '行っておく', '行っとく', '行っとけば', '行っとけばよい', '行っとけばよかった']
  },
  {
    label: 'ではありませんでした',
    input: 'ではありませんでした',
    description: 'Full polite negative copula chain through the past.',
    expectedPath: ['だ', 'では', 'ではありません', 'ではありませんでした']
  },
  {
    label: 'じゃなくて',
    input: 'じゃなくて',
    description: 'Contracted negative copula feeding a connective continuation.',
    expectedPath: ['だ', 'では', 'ではない', 'じゃない', 'じゃなくて']
  },
  {
    label: '高くなきゃいけない',
    input: '高くなきゃいけない',
    description: 'I-adjective obligation with a contracted conditional.',
    expectedPath: ['高い', '高く', '高くない', '高くなければ', '高くなきゃ', '高くなきゃいけない']
  },
  {
    label: '食べさせといて',
    input: '食べさせといて',
    description: 'Causative plus auxiliary おく, then contracted back into a conjunctive follow-on.',
    expectedPath: ['食べる', '食べさせる', '食べさせて', '食べさせておく', '食べさせとく', '食べさせといて']
  },
  {
    label: '見ていられない',
    input: '見ていられない',
    description: 'Conjunctive plus いる feeding an unable-to-keep-doing reading.',
    expectedPath: ['見る', '見て', '見ている', '見ていられる', '見ていられない']
  }
];
