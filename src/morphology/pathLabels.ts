function capitalizeLabel(label: string) {
  return label ? `${label[0].toUpperCase()}${label.slice(1)}` : label;
}

export function formatEdgeLabel(label: string) {
  let formatted: string;

  if (label === 'adverbial') {
    formatted = 'connective';
  } else if (label === 'copula connective') {
    formatted = 'connective';
  } else if (label === 'negative connective') {
    formatted = 'conjunctive';
  } else if (label === 'te-form' || label === 'de-form') {
    formatted = 'conjunctive';
  } else if (label === 'auxiliary oku') {
    formatted = 'aux. おく';
  } else if (label === 'auxiliary shimau') {
    formatted = 'aux. しまう';
  } else if (label === 'auxiliary kuru') {
    formatted = 'aux. くる';
  } else if (label === 'auxiliary naru') {
    formatted = 'aux. なる';
  } else if (label === 'aspect kakeru') {
    formatted = 'aspect かける';
  } else if (label === 'negative conditional') {
    formatted = 'conditional';
  } else if (label === 'progressive/resultative') {
    formatted = 'progressive';
  } else if (label === 'appearance/seeming') {
    formatted = 'seeming';
  } else if (label.startsWith('contraction ')) {
    formatted = 'contraction';
  } else {
    formatted = label.replaceAll('/', ' / ');
  }

  return capitalizeLabel(formatted);
}
