import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { builtInExamples } from '../morphology/examples';
import { resetLexiconIndexCache } from '../morphology/lexicon';
import { testLexiconBundle } from '../test/testLexiconBundle';

beforeEach(() => {
  resetLexiconIndexCache();
  window.localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(JSON.stringify(testLexiconBundle), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App smoke tests', () => {
  it('renders compact analyses without a duplicated selected-path summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = await screen.findByRole('region', { name: 'Analysis results' });
    await user.type(input, 'やめとけ');

    expect(input).toHaveValue('やめとけ');
    expect((await screen.findAllByText('やめる')).length).toBeGreaterThan(0);
    const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
      (element) => element.textContent ?? ''
    );
    expect(headwords[0]).toBe('やめる');
    expect(headwords[1]?.startsWith('辞')).toBe(true);
    expect(headwords[2]).toBe('やめておく');
    expect(headwords[3]?.startsWith('止')).toBe(true);
    expect(headwords[4]?.startsWith('病')).toBe(true);
    expect(headwords).toContain('やめる');
    expect(headwords.some((text) => text.startsWith('辞') && text.includes('やめる'))).toBe(true);
    expect(headwords.some((text) => text.startsWith('止') && text.includes('やむ'))).toBe(true);
    expect(headwords.some((text) => text.startsWith('病') && text.includes('やむ'))).toBe(true);
    expect(screen.getAllByText('Conjunctive').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Aux. おく').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Contraction').length).toBeGreaterThan(0);
    expect(screen.queryByText('auxiliary oku')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Selection summary' })).not.toBeInTheDocument();

    const cards = Array.from(results.querySelectorAll('.entry-card'));
    const resignCard = cards.find((card) => {
      const headword = card.querySelector('.entry-headword')?.textContent ?? '';
      return headword.startsWith('辞') && headword.includes('やめる');
    });
    expect(resignCard).toBeTruthy();

    const resignRows = Array.from(resignCard?.querySelectorAll('.path-row') ?? []).map((row) => ({
      chips: Array.from(row.querySelectorAll('.node-chip')).map((element) => element.textContent ?? ''),
      labels: Array.from(row.querySelectorAll('.edge-label')).map((element) => element.textContent ?? '')
    }));

    expect(
      resignRows.some(
        (row) =>
          JSON.stringify(row.chips) === JSON.stringify(['辞める', '辞めて', '辞めておく', '辞めとく', '辞めとけ']) &&
          JSON.stringify(row.labels) === JSON.stringify(['Base', 'Conjunctive', 'Aux. おく', 'Contraction', 'Imperative'])
      )
    ).toBe(true);
    expect(
      resignRows.some(
        (row) =>
          JSON.stringify(row.chips) === JSON.stringify(['辞める', '辞めて', '辞めておく', '辞めておけ', '辞めとけ']) &&
          JSON.stringify(row.labels) === JSON.stringify(['Base', 'Conjunctive', 'Aux. おく', 'Imperative', 'Contraction'])
      )
    ).toBe(true);
    expect(screen.queryByText(/Example Interpretation:/)).not.toBeInTheDocument();
  });

  it('surfaces ambiguity as multiple compact paths without interactive node controls', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, '食べられる');

    await waitFor(() => {
      const results = screen.getByRole('region', { name: 'Analysis results' });
      expect(screen.getAllByText('Passive').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Potential').length).toBeGreaterThan(0);
      expect(results.querySelectorAll('.path-row')).toHaveLength(2);
      expect(screen.getAllByRole('img', { name: 'Common parse' })).toHaveLength(1);
      expect(screen.getByText('Common parse')).toBeInTheDocument();
      expect(
        screen.getByText('Higher-confidence path. This is one of the more standard or likely parses for the input.')
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '食べられる' })).not.toBeInTheDocument();
    });

    const commonParseBadge = screen.getByRole('img', { name: 'Common parse' });
    expect(commonParseBadge).toHaveAttribute('tabindex', '0');
    expect(commonParseBadge).toHaveAttribute('aria-describedby');
  });

  it('shows a no-path message instead of collapsing a plain query to a suffix match', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, '何か');

    await waitFor(() => {
      expect(screen.getByText('No deinflection path found.')).toBeInTheDocument();
      expect(screen.queryByText(/Nothing analyzable matched “何か”/)).not.toBeInTheDocument();
      expect(
        screen.queryByText('No supported deinflection path found for the selected input chunk.')
      ).not.toBeInTheDocument();
    });
  });

  it('shows the updated blank-search guidance when nothing is typed', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.queryByText('No deinflection path found.')).not.toBeInTheDocument();
      expect(screen.getByText('Please type an inflected form or try out an example above.')).toBeInTheDocument();
      expect(screen.queryByText(/Nothing analyzable matched/)).not.toBeInTheDocument();
    });
  });

  it('shows です and でした as copula inflection chains rooted in だ', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });

    await user.clear(input);
    await user.type(input, 'です');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toContain('だ');
      expect(headwords).not.toContain('です');
      expect(screen.getAllByText('Polite').length).toBeGreaterThan(0);
    });

    await user.clear(input);
    await user.type(input, 'でした');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toContain('だ');
      expect(headwords).not.toContain('でした');
      expect(screen.getAllByText('Past').length).toBeGreaterThan(0);
    });
  });

  it('analyzes full obligation phrases instead of falling back to a right-anchored chunk', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, 'いかなければならない');

    await waitFor(() => {
      const results = screen.getByRole('region', { name: 'Analysis results' });
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords.some((text) => text.startsWith('行') && text.includes('いく'))).toBe(true);
      expect(screen.getAllByText('Conditional').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Obligation').length).toBeGreaterThan(0);
      expect(screen.queryByText('negative conditional')).not.toBeInTheDocument();
      expect(screen.queryByText(/Focused analysis on the right-anchored chunk/i)).not.toBeInTheDocument();
    });
  });

  it('shows verb valency in the grammar line', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = await screen.findByRole('region', { name: 'Analysis results' });
    await user.type(input, 'やめとけ');

    await waitFor(() => {
      expect(screen.getByText('他動一')).toBeInTheDocument();
      expect(screen.getByText('自動一')).toBeInTheDocument();
    });

    const resignCard = Array.from(results.querySelectorAll('.entry-card')).find((card) => {
      const headword = card.querySelector('.entry-headword')?.textContent ?? '';
      return headword.startsWith('辞') && headword.includes('やめる');
    });

    expect(resignCard?.querySelector('.entry-grammar')).toHaveTextContent('自動一');
  });

  it('uses simplified godan grammar labels without the romanized ending', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });

    await user.clear(input);
    await user.type(input, '読んでおいた');

    await waitFor(() => {
      const readingCard = Array.from(results.querySelectorAll('.entry-card')).find((card) => {
        const headword = card.querySelector('.entry-headword')?.textContent ?? '';
        return headword.startsWith('読') && headword.includes('よむ');
      });

      expect(readingCard?.querySelector('.entry-grammar')).toHaveTextContent('他動五');
      expect(readingCard?.querySelector('.entry-grammar')).not.toHaveTextContent('godan mu verb');
    });

    await user.clear(input);
    await user.type(input, '行かなければならない');

    await waitFor(() => {
      const goingCard = Array.from(results.querySelectorAll('.entry-card')).find((card) => {
        const headword = card.querySelector('.entry-headword')?.textContent ?? '';
        return headword.startsWith('行') && headword.includes('いく');
      });

      expect(goingCard?.querySelector('.entry-grammar')).toHaveTextContent('自動五');
      expect(goingCard?.querySelector('.entry-grammar')).not.toHaveTextContent('godan iku verb');
    });
  });

  it('highlights inflection changes from the first changed character through the end of the node', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });
    await user.clear(input);
    await user.type(input, '食べさせられた');

    await waitFor(() => {
      const card = Array.from(results.querySelectorAll('.entry-card')).find((candidate) =>
        (candidate.querySelector('.entry-headword')?.textContent ?? '').startsWith('食')
      );

      expect(card).toBeTruthy();
      const changedSpans = Array.from(card?.querySelectorAll('.surface-change') ?? []).map(
        (element) => element.textContent ?? ''
      );

      expect(changedSpans).toContain('させる');
      expect(changedSpans).toContain('られる');
      expect(changedSpans).toContain('た');
    });
  });

  it('analyzes ではありませんでした as a full copula chain', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });
    await user.clear(input);
    await user.type(input, 'ではありませんでした');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );
      const edgeLabels = Array.from(results.querySelectorAll('.edge-label')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toContain('だ');
      expect(headwords).not.toContain('では');
      expect(screen.queryByText(/Focused analysis on the right-anchored chunk/i)).not.toBeInTheDocument();
      expect(edgeLabels).toContain('Connective');
      expect(edgeLabels).toContain('Negative');
      expect(edgeLabels).toContain('Past');
    });
  });

  it('labels negative linking steps as conjunctive rather than repeating the prior negative node', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });
    await user.clear(input);
    await user.type(input, '食べないではいられない');

    await waitFor(() => {
      const edgeLabels = Array.from(results.querySelectorAll('.edge-label')).map(
        (element) => element.textContent ?? ''
      );

      expect(edgeLabels).toContain('Negative');
      expect(edgeLabels).toContain('Conjunctive');
      expect(edgeLabels).toContain('Internal compulsion');
      expect(screen.queryByText('Negative connective')).not.toBeInTheDocument();
      expect(
        screen.getByText(
          'Turns the already-negative form into a conjunctive form such as ないで or じゃなくて. The previous node contributes the negation, and this step adds the linking ending.'
        )
      ).toBeInTheDocument();
    });
  });

  it('does not render example interpretation copy for supported common parses', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);

    await user.clear(input);
    await user.type(input, 'いかなければならない');

    await waitFor(() => {
      expect(screen.queryByText(/Example Interpretation:/)).not.toBeInTheDocument();
    });

    await user.clear(input);
    await user.type(input, '高くなきゃいけない');

    await waitFor(() => {
      expect(screen.queryByText(/Example Interpretation:/)).not.toBeInTheDocument();
    });

    await user.clear(input);
    await user.type(input, '食べさせられた');

    await waitFor(() => {
      expect(screen.queryByText(/Example Interpretation:/)).not.toBeInTheDocument();
    });
  });

  it('renders node-level grammar tooltips without turning nodes into buttons', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, '高くなきゃいけない');

    await waitFor(() => {
      expect(screen.getAllByText('Connective').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Connective').length).toBeGreaterThan(1);
      expect(
        screen.getByText(
          'Turns an い-adjective into its く-form. This lets it connect to following grammar such as ない or なる, and it can also modify a verb adverbially.'
        )
      ).toBeInTheDocument();
      expect(screen.getAllByText('Conditional').length).toBeGreaterThan(1);
      expect(
        screen.getByText(
          'Adds a conditional meaning like if or when. When this node follows a negative, the previous node contributes the negation and this step contributes the conditional ending.'
        )
      ).toBeInTheDocument();
      expect(screen.getAllByText('Obligation').length).toBeGreaterThan(1);
      expect(
        screen.getByText(
          'Adds meanings like must, have to, or should. Common bases here include ならない, いけない, ダメ, and べき, and later past or polite steps can still attach after this node.'
        )
      ).toBeInTheDocument();
    });

    const connectiveNode = screen.getByText(
      (_, element) => Boolean(element?.classList.contains('node-chip') && element.textContent === '高く')
    );
    expect(connectiveNode).toHaveAttribute('tabindex', '0');
    expect(connectiveNode).not.toHaveAttribute('role', 'button');
  });

  it('describes conditional よい as an adjective step before past', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, '行っとけばよかった');

    await waitFor(() => {
      expect(screen.getAllByText('Adj. よい').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Past').length).toBeGreaterThan(0);
      expect(
        screen.getByText(
          'Adds the i-adjective よい ("good") after the previous form. Its effect depends on what it attaches to, so the resulting meaning can vary by construction, such as advisability, permission, or lack of necessity. Later nodes may further modify the entire pattern, for example changing 〜ばよい into past 〜ばよかった.'
        )
      ).toBeInTheDocument();
    });
  });

  it('describes っぱなし as left as-is with its common negative nuance', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, 'させられっぱなし');

    await waitFor(() => {
      expect(screen.getAllByText('Left as-is').length).toBeGreaterThan(0);
      expect(
        screen.getAllByText(
          'Adds っぱなし, often meaning the action leaves something that way or leaves it not properly dealt with. It often carries a negative nuance, such as carelessness, inconvenience, or criticism.'
        ).length
      ).toBeGreaterThan(0);
    });
  });

  it('uses kanji headwords for lone common-verb results while keeping kana for ambiguous usually-kana entries', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });

    await user.type(input, 'やめとけ');

    await waitFor(() => {
      const initialHeadwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(initialHeadwords[0]).toBe('やめる');
    });

    await user.clear(input);
    await user.type(input, '行かなければならない');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toHaveLength(1);
      expect(headwords[0]?.startsWith('行')).toBe(true);
    });

    await user.clear(input);
    await user.type(input, '読んでおいた');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toHaveLength(1);
      expect(headwords[0]?.startsWith('読')).toBe(true);
    });
  });

  it('keeps する in kana for suru-based chains so the path stays visually consistent', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const results = screen.getByRole('region', { name: 'Analysis results' });

    await user.clear(input);
    await user.type(input, 'しなければならなかった');

    await waitFor(() => {
      const headwords = Array.from(results.querySelectorAll('.entry-headword')).map(
        (element) => element.textContent ?? ''
      );

      expect(headwords).toContain('する');
      expect(headwords).not.toContain('為る');
    });
  });

  it('collapses duplicate visible chains within a card', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, 'じゃなかった');

    await waitFor(() => {
      const results = screen.getByRole('region', { name: 'Analysis results' });
      const cards = Array.from(results.querySelectorAll('.entry-card'));
      const daCard = cards.find((card) => card.querySelector('.entry-headword')?.textContent === 'だ');

      expect(daCard).toBeTruthy();
      expect(daCard?.querySelectorAll('.path-row')).toHaveLength(1);

      const pathSteps = Array.from(daCard?.querySelectorAll('.path-step') ?? []);
      expect(pathSteps[0]?.children[1]).toHaveTextContent('Base');
      expect(pathSteps[1]?.children[1]).toHaveTextContent('Connective');
      expect(daCard?.querySelector('.edge-arrow')).toBeTruthy();
    });
  });

  it('renders the examples dropdown and populates the query on selection', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    const exampleTrigger = screen.getByRole('button', { name: 'Examples' });
    expect(document.querySelector('.hero-meta')).toBeNull();
    expect(exampleTrigger).toHaveTextContent('Examples');
    expect(screen.queryByRole('listbox', { name: 'Examples' })).not.toBeInTheDocument();

    await user.click(exampleTrigger);

    const examplesMenu = screen.getByRole('listbox', { name: 'Examples' });
    expect(within(examplesMenu).getAllByRole('option')).toHaveLength(builtInExamples.length);

    await user.click(within(examplesMenu).getByRole('option', { name: '高くなきゃいけない' }));

    await waitFor(() => {
      expect(input).toHaveValue('高くなきゃいけない');
      expect(screen.queryByRole('listbox', { name: 'Examples' })).not.toBeInTheDocument();
      expect(input).toHaveFocus();
    });

    const clearButton = screen.getByRole('button', { name: 'Clear search' });
    expect(clearButton).toBeEnabled();

    await user.click(clearButton);

    expect(input).toHaveValue('');
    expect(clearButton).toBeDisabled();
    expect(input).toHaveFocus();
  });

  it('lets a second tap on a node close an already-open tooltip', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = await screen.findByLabelText(/Type inflected form here/i);
    await user.clear(input);
    await user.type(input, '食べられなくもない');

    const [finalNode] = await screen.findAllByText(
      (_, element) => Boolean(element?.classList.contains('node-chip') && element.textContent === '食べられなくもない')
    );
    const tooltipAnchor = finalNode.closest('.tooltip-anchor');

    expect(tooltipAnchor).toBeTruthy();
    expect(tooltipAnchor).not.toHaveAttribute('data-open', 'true');

    fireEvent.pointerUp(finalNode, { pointerType: 'touch' });
    await waitFor(() => {
      expect(tooltipAnchor).toHaveAttribute('data-open', 'true');
    });

    fireEvent.pointerUp(finalNode, { pointerType: 'touch' });

    await waitFor(() => {
      expect(tooltipAnchor).not.toHaveAttribute('data-open', 'true');
    });
  });
});
