// Real word-level accuracy scoring for speech practice.
//
// The previous implementation counted whether each reference word appeared
// anywhere in the hypothesis (bag-of-words recall). That over-rewards word
// reordering and duplicate words, and it labelled the result "WER". This module
// uses the standard Levenshtein alignment over word tokens, so substitutions,
// deletions and insertions are all counted.

export interface WerEdit {
  type: 'match' | 'substitute' | 'delete' | 'insert';
  reference?: string;
  hypothesis?: string;
}

export interface WerCounts {
  substitutions: number;
  deletions: number;
  insertions: number;
  referenceWords: number;
  matchedWords: number;
}

export interface WerResult {
  /** Word error rate as a percentage (0-100+, one decimal place). */
  wer: number;
  /** 1 - WER, clamped to 0-100 and rounded. */
  accuracy: number;
  counts: WerCounts;
  edits: WerEdit[];
  /** Reference words split into simple vowel groups for pronunciation display. */
  breakdown: string[];
}

function normalizeTokens(text: string): string[] {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    // Keep letters (including ñ/á), digits and apostrophes. Hyphens are word
    // separators in speech transcripts, so treat them as whitespace.
    .replace(/[^\p{L}\p{N}'\s]+/gu, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

function syllableHint(word: string): string {
  return word.replace(/([aeiouáéíóúàèìòùâêîôûäëïöü])/gi, '$1-').replace(/-$/, '');
}

/**
 * Levenshtein alignment with a deterministic backtrace.
 *
 * Ties prefer a match/substitution over an insertion/deletion so the alignment
 * stays readable in feedback.
 */
export function calculateWordErrorRate(hypothesis: string, reference: string): WerResult {
  const refWords = normalizeTokens(reference);
  const hypWords = normalizeTokens(hypothesis);
  const breakdown = refWords.map(syllableHint);

  if (refWords.length === 0) {
    return {
      wer: 0,
      accuracy: hypWords.length === 0 ? 100 : 0,
      counts: {
        substitutions: 0,
        deletions: 0,
        insertions: hypWords.length,
        referenceWords: 0,
        matchedWords: 0,
      },
      edits: hypWords.map((word) => ({ type: 'insert', hypothesis: word })),
      breakdown,
    };
  }

  const rows = refWords.length + 1;
  const cols = hypWords.length + 1;
  const distance: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let i = 1; i < rows; i += 1) distance[i][0] = i;
  for (let j = 1; j < cols; j += 1) distance[0][j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = refWords[i - 1] === hypWords[j - 1] ? 0 : 1;
      distance[i][j] = Math.min(
        distance[i - 1][j] + 1, // deletion
        distance[i][j - 1] + 1, // insertion
        distance[i - 1][j - 1] + cost // match/substitution
      );
    }
  }

  const edits: WerEdit[] = [];
  let i = refWords.length;
  let j = hypWords.length;
  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;
  let matchedWords = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && refWords[i - 1] === hypWords[j - 1]) {
      edits.push({ type: 'match', reference: refWords[i - 1], hypothesis: hypWords[j - 1] });
      matchedWords += 1;
      i -= 1;
      j -= 1;
      continue;
    }
    if (i > 0 && j > 0 && distance[i][j] === distance[i - 1][j - 1] + 1) {
      edits.push({ type: 'substitute', reference: refWords[i - 1], hypothesis: hypWords[j - 1] });
      substitutions += 1;
      i -= 1;
      j -= 1;
      continue;
    }
    if (i > 0 && distance[i][j] === distance[i - 1][j] + 1) {
      edits.push({ type: 'delete', reference: refWords[i - 1] });
      deletions += 1;
      i -= 1;
      continue;
    }
    edits.push({ type: 'insert', hypothesis: hypWords[j - 1] });
    insertions += 1;
    j -= 1;
  }

  edits.reverse();

  const errors = substitutions + deletions + insertions;
  const rawWer = errors / refWords.length;
  const wer = Math.round(rawWer * 1000) / 10;
  const accuracy = Math.max(0, Math.min(100, Math.round((1 - rawWer) * 100)));

  return {
    wer,
    accuracy,
    counts: {
      substitutions,
      deletions,
      insertions,
      referenceWords: refWords.length,
      matchedWords,
    },
    edits,
    breakdown,
  };
}

/**
 * Observable feedback derived from the alignment. It deliberately avoids
 * claiming acoustic measurements the recognizer did not produce.
 */
export function pronunciationFeedback(result: WerResult): string {
  if (result.counts.referenceWords === 0) {
    return 'No reference phrase was supplied, so no accuracy score was computed.';
  }
  if (result.accuracy >= 90) {
    return 'Very clear: the recognizer matched almost every word in the target phrase.';
  }
  if (result.accuracy >= 75) {
    return 'Clear overall. Recheck the marked words and say each syllable a little more slowly.';
  }
  if (result.accuracy >= 50) {
    return 'The recognizer caught part of the phrase. Practise the missing words, then try again.';
  }
  return 'The recognizer missed most of the phrase. Move closer to the microphone and say each word clearly.';
}

/** Compact list of the first few mismatches, used in feedback UI. */
export function highlightMismatches(result: WerResult, limit = 4): string[] {
  return result.edits
    .filter((edit) => edit.type !== 'match')
    .slice(0, limit)
    .map((edit) => {
      if (edit.type === 'substitute') return `${edit.reference} -> heard "${edit.hypothesis}"`;
      if (edit.type === 'delete') return `missing "${edit.reference}"`;
      return `extra "${edit.hypothesis}"`;
    });
}
