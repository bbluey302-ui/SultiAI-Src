// ============================================================================
// Training & Model Adaptation — public module surface
// ----------------------------------------------------------------------------
// Layer 2 (domain adaptation) of the hybrid AI architecture. See
// docs/AI_TRAINING_ARCHITECTURE.md for the full design.
// ============================================================================

export {
  redactPii,
  isTrainingOptedOut,
  logChatTrainingTurn,
  logCommunityContribution,
  logFeedbackCorrection,
  buildTrainingDataset,
  listTrainingDatasets,
  getTrainingCorpusStats,
} from './chatTraining';
export type {
  ChatTrainingTurn,
  TrainingDatasetRecord,
  BuildDatasetOptions,
  BuildDatasetResult,
} from './chatTraining';

export {
  DOMAIN_ADAPTATION,
  DOMAIN_ADAPTATION_DATA_SOURCES,
  summarizeDomainAdaptationCorpus,
} from './domainAdaptation';
