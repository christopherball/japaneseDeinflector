import type { AnalysisEdge, AnalysisNode, LexiconEntry, PosClass } from './types';
import { formatEdgeLabel } from './pathLabels';

export interface NodeTooltip {
  title: string;
  description: string;
}

function tooltip(title: string, description: string): NodeTooltip {
  return { title, description };
}

function displayedLabel(label: string) {
  return formatEdgeLabel(label);
}

function stepTooltip(label: string, description: string): NodeTooltip {
  return tooltip(displayedLabel(label), description);
}

function posClassFor(entry: LexiconEntry | undefined, node: AnalysisNode | undefined): PosClass | undefined {
  return entry?.posClass ?? node?.pos;
}

function baseTooltip(pos: PosClass | undefined) {
  switch (pos) {
    case 'verb':
      return tooltip('Base', "Dictionary form of the verb. This is the form you'd usually look up, and the rest of the chain grows from here.");
    case 'i-adjective':
      return tooltip('Base', 'Plain い-adjective form used as the starting point for this chain.');
    case 'na-adjective':
      return tooltip('Base', 'Plain な-adjective entry before copula pieces or other follow-on grammar attach.');
    case 'copula':
      return tooltip('Base', 'Plain copula starting point before negative, polite, past, or contracted pieces attach.');
    default:
      return tooltip('Base', 'Starting point for this inflection chain.');
  }
}

function negativeTooltip(pos: PosClass | undefined) {
  if (pos === 'verb') {
    return stepTooltip(
      'negative',
      "Adds plain negation: 'not do X.' This negative base often feeds conditionals and obligation patterns."
    );
  }

  if (pos === 'copula') {
    return stepTooltip(
      'negative',
      'Adds copular negation, yielding forms like ではない, じゃない, or ではありません. That negative base can then feed larger patterns.'
    );
  }

  return stepTooltip(
    'negative',
    "Adds plain negation: 'not X' or 'isn't X.' This negative base often feeds conditionals and obligation patterns."
  );
}

function conditionalTooltip() {
  return stepTooltip(
    'negative conditional',
    'Adds a conditional meaning like if or when. When this node follows a negative, the previous node contributes the negation and this step contributes the conditional ending.'
  );
}

function connectiveTooltip() {
  return stepTooltip(
    'adverbial',
    'Turns an い-adjective into its く-form. This lets it connect to following grammar such as ない or なる, and it can also modify a verb adverbially.'
  );
}

function conjunctiveTooltip(label: 'te-form' | 'de-form') {
  if (label === 'de-form') {
    return stepTooltip(
      'de-form',
      'Voiced version of the same linking form. It appears where the conjunctive surfaces as で rather than て, but serves the same clause-linking and auxiliary-linking role.'
    );
  }

  return stepTooltip(
    'te-form',
    'Turns the predicate into its linking form. This is the form used before helpers like いる, おく, しまう, and くる, and it can also chain clauses.'
  );
}

function contractionTooltip(edge: AnalysisEdge) {
  const contraction = edge.label.slice('contraction '.length);

  return stepTooltip(
    edge.label,
    `Short colloquial version of the previous step, such as ${contraction}. The grammar stays the same; only the surface becomes more compact.`
  );
}

function copulaConnectiveTooltip() {
  return stepTooltip(
    'copula connective',
    'Turns the copula into a connective form such as では, letting negatives, contractions, and larger constructions attach after it.'
  );
}

function negativeConnectiveTooltip() {
  return stepTooltip(
    'negative connective',
    'Turns the already-negative form into a conjunctive form such as ないで or じゃなくて. The previous node contributes the negation, and this step adds the linking ending.'
  );
}

function obligationTooltip() {
  return stepTooltip(
    'obligation',
    'Adds meanings like must, have to, or should. Common bases here include ならない, いけない, ダメ, and べき, and later past or polite steps can still attach after this node.'
  );
}

function politeTooltip() {
  return stepTooltip(
    'polite',
    'Adds polite register without changing the core meaning. With the copula, this yields forms like です.'
  );
}

function imperativeTooltip() {
  return stepTooltip('imperative', 'Turns the chain into a command, instruction, or strong urging.');
}

function pastTooltip() {
  return stepTooltip('past', 'Marks the chain as past, completed, or already settled in context.');
}

function potentialTooltip() {
  return stepTooltip('potential', "Adds a 'can do' or 'be able to do' meaning.");
}

function passiveTooltip() {
  return stepTooltip(
    'passive',
    'Adds a passive reading like being acted on or having something done to you. With some verbs, context still matters.'
  );
}

function causativeTooltip() {
  return stepTooltip('causative', "Adds a 'make / let someone do X' meaning.");
}

function desiderativeTooltip() {
  return stepTooltip('desiderative', "Adds a 'want to do X' meaning.");
}

function volitionalTooltip() {
  return stepTooltip('volitional', "Adds intention or proposal, like 'will do' or 'let's do.'");
}

function progressiveTooltip() {
  return stepTooltip(
    'progressive/resultative',
    "Often marks an ongoing action, as in 'be doing.' With some verbs it can also describe a resulting state that now holds."
  );
}

function auxiliaryOkuTooltip() {
  return stepTooltip(
    'auxiliary oku',
    'Adds meanings like doing something in advance, leaving it ready, or leaving it that way. It often contracts to とく or どく.'
  );
}

function auxiliaryShimauTooltip() {
  return stepTooltip(
    'auxiliary shimau',
    'Adds しまう, often giving a sense of finishing completely, doing something regrettably, or ending up that way. It often contracts to ちゃう or じゃう.'
  );
}

function auxiliaryKuruTooltip() {
  return stepTooltip(
    'auxiliary kuru',
    'Adds くる after a conjunctive form. Depending on context, this can mark movement toward the speaker, a change developing up to now, or something beginning to come about.'
  );
}

function auxiliaryNaruTooltip() {
  return stepTooltip(
    'auxiliary naru',
    "Adds なる after the previous form, often meaning 'become' or 'end up' in that state."
  );
}

function requestTooltip() {
  return stepTooltip('request', 'Adds くれ after a conjunctive form to ask someone to do the action.');
}

function aspectKakeruTooltip() {
  return stepTooltip(
    'aspect kakeru',
    'Adds かける, which often means the action has started, is partway underway, or was left half-done.'
  );
}

function leftAsIsTooltip() {
  return stepTooltip(
    'left as-is',
    'Adds っぱなし, often meaning the action leaves something that way or leaves it not properly dealt with. It often carries a negative nuance, such as carelessness, inconvenience, or criticism.'
  );
}

function seemingTooltip() {
  return stepTooltip(
    'appearance/seeming',
    "Adds a 'seems / looks likely to' meaning, as with そう."
  );
}

function classicalNegativeTooltip() {
  return stepTooltip(
    'classical negative',
    'Older negative built with ず. In modern Japanese it mostly survives in set expressions and fixed patterns.'
  );
}

function archaicNegativeTooltip() {
  return stepTooltip(
    'archaic negative',
    'Older negative built with ざる. In modern Japanese it mostly survives in fixed expressions such as ざるを得ない.'
  );
}

function softDoubleNegationTooltip() {
  return stepTooltip(
    'soft double negation',
    "Patterns like なくはない, なくもない, and ないことはない soften a negative. They often mean something like 'not impossible,' 'not out of the question,' or a hesitant yes."
  );
}

function compulsionTooltip() {
  return stepTooltip(
    'internal compulsion',
    "Marks a fixed pattern often translated as 'can't help doing' or 'can't refrain from doing.' It points to an inward compulsion or involuntary response, as in 'I can't help laughing.'"
  );
}

function constraintTooltip() {
  return stepTooltip(
    'external compulsion',
    "Marks a fixed pattern often translated as 'can't very well not...' or 'have little real choice but to...'. It points to situational pressure, duty, or practical reality, as in 'I can't very well not watch it.'"
  );
}

function hearsayTooltip() {
  return stepTooltip('hearsay', "Adds a reported or hearsay meaning, like 'I hear that...' or 'it is said that...'");
}

function adjectiveYoiTooltip() {
  return stepTooltip(
    'adj. よい',
    'Adds the i-adjective よい ("good") after the previous form. Its effect depends on what it attaches to, so the resulting meaning can vary by construction, such as advisability, permission, or lack of necessity. Later nodes may further modify the entire pattern, for example changing 〜ばよい into past 〜ばよかった.'
  );
}

function genericTooltip(label: string) {
  return tooltip(displayedLabel(label), `Used here as the ${displayedLabel(label)} step in this chain.`);
}

export function nodeTooltipForPath(
  entry: LexiconEntry | undefined,
  nodes: AnalysisNode[],
  edges: AnalysisEdge[],
  index: number
) {
  const rootNode = nodes[0];
  const incomingEdge = edges[index - 1];

  if (!incomingEdge) {
    return baseTooltip(posClassFor(entry, rootNode));
  }

  switch (incomingEdge.label) {
    case 'negative':
      return negativeTooltip(posClassFor(entry, rootNode));
    case 'negative conditional':
      return conditionalTooltip();
    case 'conditional':
      return conditionalTooltip();
    case 'obligation':
      return obligationTooltip();
    case 'polite':
      return politeTooltip();
    case 'imperative':
      return imperativeTooltip();
    case 'past':
      return pastTooltip();
    case 'potential':
      return potentialTooltip();
    case 'passive':
      return passiveTooltip();
    case 'causative':
      return causativeTooltip();
    case 'desiderative':
      return desiderativeTooltip();
    case 'volitional':
      return volitionalTooltip();
    case 'te-form':
      return conjunctiveTooltip('te-form');
    case 'de-form':
      return conjunctiveTooltip('de-form');
    case 'auxiliary oku':
      return auxiliaryOkuTooltip();
    case 'auxiliary shimau':
      return auxiliaryShimauTooltip();
    case 'auxiliary kuru':
      return auxiliaryKuruTooltip();
    case 'auxiliary naru':
      return auxiliaryNaruTooltip();
    case 'aspect kakeru':
      return aspectKakeruTooltip();
    case 'left as-is':
      return leftAsIsTooltip();
    case 'appearance/seeming':
      return seemingTooltip();
    case 'progressive/resultative':
      return progressiveTooltip();
    case 'request':
      return requestTooltip();
    case 'adverbial':
      return connectiveTooltip();
    case 'copula connective':
      return copulaConnectiveTooltip();
    case 'negative connective':
      return negativeConnectiveTooltip();
    case 'classical negative':
      return classicalNegativeTooltip();
    case 'archaic negative':
      return archaicNegativeTooltip();
    case 'soft double negation':
      return softDoubleNegationTooltip();
    case 'internal compulsion':
      return compulsionTooltip();
    case 'external compulsion':
      return constraintTooltip();
    case 'hearsay':
      return hearsayTooltip();
    case 'adj. よい':
      return adjectiveYoiTooltip();
    default:
      if (incomingEdge.label.startsWith('contraction ')) {
        return contractionTooltip(incomingEdge);
      }

      return genericTooltip(incomingEdge.label);
  }
}
