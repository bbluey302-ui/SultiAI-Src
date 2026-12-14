// ============================================================================
// Domain adaptation layer — SultiAI hybrid AI architecture (Layer 2)
// ----------------------------------------------------------------------------
// Layer 1: pre-trained base models (Gemini chat/TTS, Whisper STT, BERT intent
//          analysis, elevenlabs speech) provide the general multilingual and
//          speech foundation for every learner interaction.
//
// Layer 2 (this module): system-level domain adaptation for Philippine-local
//          usage — Davao Bisaya / Filipino / Cebuano dialect handling,
//          intent classification tuned to local scenarios (jeepney fares,
//          market bargaining, BPO interviews), community-validated phrase
//          pairs, and the continuous user-interaction -> dataset ->
//          fine-tuning/evaluation workflow implemented in chatTraining.ts.
//
// The 70/30 split described in the docs is an architectural framing, not a
// hardcoded metric: base models carry the general capability while this
// layer steadily grows the local corpus that adapts them.
// ============================================================================

import { getTrainingCorpusStats } from './chatTraining';

/** Corpus sources that feed the domain-adaptation dataset builder. */
export const DOMAIN_ADAPTATION_DATA_SOURCES = [
  {
    key: 'chat_turn',
    table: 'chat_training_logs',
    description: 'Learner <-> coach chat turns (PII-redacted, opt-out aware)',
  },
  {
    key: 'community_phrase',
    table: 'chat_training_logs',
    description: 'Community-validated Bisaya/Filipino phrase pairs',
  },
  {
    key: 'feedback_correction',
    table: 'chat_training_logs',
    description: 'Explicit learner corrections of coach output',
  },
  {
    key: 'learner_community_posts',
    table: 'learner_community_posts',
    description: 'Moderated community posts (authoritative phrase source)',
  },
] as const;

/** Human-readable description of the two-layer split (documentation only). */
export const DOMAIN_ADAPTATION = {
  baseLayer: {
    name: 'Pre-trained foundation models',
    share: '~70% of capability (architectural estimate)',
    components: [
      'Gemini (chat reasoning + JSON coach replies)',
      'Whisper / ElevenLabs Scribe (speech-to-text)',
      'ElevenLabs / Gemini TTS (coach voice)',
      'Local BERT intent classifier (NLU routing)',
    ],
  },
  adaptationLayer: {
    name: 'System-level domain adaptation',
    share: '~30% of capability (architectural estimate)',
    components: [
      'Davao Bisaya / Filipino / Cebuano dialect rules + phonetic guides',
      'Local intent scenarios (jeepney, market, BPO, directions)',
      'Community-validated phrase corpus',
      'Continuous chat/feedback -> JSONL dataset -> fine-tune/eval loop',
    ],
  },
} as const;

export interface DomainAdaptationSummary {
  corpus: Awaited<ReturnType<typeof getTrainingCorpusStats>>;
  datasetsBuilt: number;
  sources: typeof DOMAIN_ADAPTATION_DATA_SOURCES;
}

/** Aggregate stats for admin dashboards and the capstone architecture doc. */
export async function summarizeDomainAdaptationCorpus(
  listDatasets: () => Promise<any[]>
): Promise<DomainAdaptationSummary> {
  const [corpus, datasets] = await Promise.all([getTrainingCorpusStats(), listDatasets()]);
  return {
    corpus,
    datasetsBuilt: datasets.length,
    sources: DOMAIN_ADAPTATION_DATA_SOURCES,
  };
}
