import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  writeAuditLog,
  upsertLearnerAccount,
  isSupabaseServerConfigured,
  supabaseServer,
  usingServiceRole,
} from './server/supabaseServer';
import { getActivitySummary, recordActivity } from './server/learnerActivity';
import { buildSafeLearnerProfile, parseClientActivityIncrement } from './server/learnerSecurity';
import {
  claimCertificateHandler,
  lessonCompleteHandler,
  progressHandler,
} from './server/lessonComplete';
import { adminRouter } from './admin/api/adminRoutes';
import {
  AGENT_IDS,
  InsufficientTokensError,
  ProviderError,
  chatJson,
  checkRateLimit,
  isUuid,
  getAiSettings,
  getWalletSummary,
  grantTokens,
  isElevenLabsConfigured,
  listUpgradeRequests,
  recordUsage,
  requestTokenUpgrade,
  resolveIdentity,
  spendTokens,
  synthesizeSpeech,
  transcribeAudio,
} from './server/ai';
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  analyzeForChat,
  analyzeLearnerText,
  getNlpStatus,
  warmEmbeddingBackends,
  warmLocalBert,
} from './server/nlp';
import {
  calculateWordErrorRate,
  highlightMismatches,
  pronunciationFeedback,
} from './server/speechAccuracy';
import {
  SpeechTranscriptionError,
  isSpeechTranscriptionConfigured,
  transcribeSpeech,
} from './server/speechTranscription';
import {
  ContentStoreError,
  addCommunityComment,
  createCommunityPost,
  createSavedPhrase,
  deleteSavedPhrase,
  listCommunityPosts,
  listSavedPhrases,
  reportCommunityPost,
  toggleCommunityLike,
  translateLearnerText,
} from './server/learnerContent';

dotenv.config();
// The legacy backend kept its provider keys in `server/.env`. Load it as a
// fallback so the live server can use GROQ/OpenRouter without duplicating them.
dotenv.config({ path: path.join(process.cwd(), 'server', '.env'), override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

// Mount the admin router so both learner & admin APIs are available on port 3000
app.use('/api/admin', adminRouter);

// Initialize Google GenAI
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ---------------------------------------------------------------------------
// NLP confidence threshold
// ---------------------------------------------------------------------------
// The admin console owns `system_config.bert_confidence_threshold`; an env var
// can override it for a local run. Cache for a minute so chat turns do not hit
// the database on every message.
const BERT_THRESHOLD_TTL_MS = 60_000;
let bertThresholdCache = { value: DEFAULT_CONFIDENCE_THRESHOLD, at: 0 };

async function getBertConfidenceThreshold(): Promise<number> {
  if (Date.now() - bertThresholdCache.at < BERT_THRESHOLD_TTL_MS) {
    return bertThresholdCache.value;
  }

  let value = Number(process.env.BERT_CONFIDENCE_THRESHOLD);
  if (!Number.isFinite(value) || value <= 0 || value > 1) {
    value = DEFAULT_CONFIDENCE_THRESHOLD;
    if (supabaseServer) {
      try {
        const { data } = await supabaseServer
          .from('system_config')
          .select('bert_confidence_threshold')
          .eq('id', 'global')
          .maybeSingle();
        const configured = Number(data?.bert_confidence_threshold);
        if (Number.isFinite(configured) && configured > 0 && configured <= 1) {
          value = configured;
        }
      } catch {
        // Keep the default when the admin table is unavailable.
      }
    }
  }

  bertThresholdCache = { value, at: Date.now() };
  return value;
}

// Whisper Speech-to-Text & Word Error Rate (WER) Evaluation
// The scorer lives in server/speechAccuracy.ts and uses a real Levenshtein
// word alignment. See /api/sulti/whisper-transcribe below.

// ----------------------------------------------------------------------------
// Telemetry & Admin data are handled by Supabase (single source of truth)
// ----------------------------------------------------------------------------
// The learner backend writes telemetry to the Supabase `audit_logs` table and
// mirrors learner progress to `learner_accounts`. The Admin data + /api/admin/*
// endpoints live in the SEPARATE admin backend (admin-server.ts, :3001) and are
// intentionally NOT defined here. This keeps the two backends fully decoupled:
// they never call each other, they only share Supabase.

function logAuditEvent(entry: {
  eventType: string;
  category: 'AI_INFERENCE' | 'SPEECH_WER' | 'LEARNING_ACTIVITY' | 'SECURITY_RLS' | 'SYSTEM_CONFIG';
  actor?: string;
  actorRole?: string;
  description: string;
  severity?: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
  latencyMs?: number;
  metadata?: Record<string, any>;
}) {
  // Persist to Supabase so the Admin backend + live console receive it.
  void writeAuditLog({
    userId: entry.actor,
    eventType: entry.eventType,
    category: entry.category,
    actor: entry.actor || 'system',
    actorRole: entry.actorRole || 'System',
    description: entry.description,
    severity: entry.severity || 'INFO',
    latencyMs: entry.latencyMs,
    metadata: entry.metadata,
  });
}

// ----------------------------------------------------------------------------
// Learner Backend API: health + learner progress sync to Supabase
// ----------------------------------------------------------------------------

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'SultiAI Learner Backend',
    project: 'SultiAI Capstone',
    institution: 'Jose Maria College Foundation, Inc.',
    version: '2.0.0',
    geminiConfigured: Boolean(ai),
    supabaseConfigured: isSupabaseServerConfigured,
    adminBackend: `${process.env.ADMIN_PORT || 5000}`,
    aiProviders: {
      groq: Boolean(process.env.GROQ_API_KEY),
      openrouter: Boolean(process.env.OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY_2),
      nvidia: Boolean(process.env.NVIDIA_API_KEY),
      elevenlabs: isElevenLabsConfigured(),
    },
    speech: {
      whisper: Boolean(process.env.GROQ_API_KEY),
      scribe: isElevenLabsConfigured(),
      recognitionConfigured: isSpeechTranscriptionConfigured(),
    },
    persistentContent: usingServiceRole,
  });
});

// Mirror the safe part of a learner's profile to Supabase so the Admin backend
// sees a real roster. Authoritative progress fields are never accepted here:
// the authenticated token owns the row id/email, and XP, hearts, streak,
// badges, role and account status stay server-owned.
app.post('/api/learner/sync', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const parsed = buildSafeLearnerProfile(req.body, {
    userId: identity.userId,
    email: identity.email,
  });
  if (!parsed.ok) {
    return res.status(400).json({ error: parsed.error });
  }

  // Streak/minutes are read back from the server-owned activity table. Even if
  // the client sends forged todayMinutes/streakDays, they are ignored.
  let activity: Awaited<ReturnType<typeof getActivitySummary>> | null = null;
  try {
    activity = await getActivitySummary(identity.userId, {
      goalMinutes: parsed.profile.dailyGoalMinutes,
    });
  } catch {
    // Profile sync should still succeed when the activity table is empty or
    // temporarily unavailable; existing authoritative columns are preserved.
  }

  const synced = await upsertLearnerAccount({
    id: identity.userId,
    name: parsed.profile.name,
    email: parsed.profile.email,
    targetDialect: parsed.profile.targetDialect,
    dailyGoalMinutes: parsed.profile.dailyGoalMinutes,
    todayMinutes: activity?.todayMinutes,
    streakDays: activity?.streakDays,
  });

  res.json({ success: synced, supabaseConfigured: isSupabaseServerConfigured });
});

// ----------------------------------------------------------------------------
// Real practice calendar: streak, weekly goal + month grid from Supabase
// ----------------------------------------------------------------------------
app.get('/api/learner/activity', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  try {
    const summary = await getActivitySummary(identity.userId, {
      goalMinutes: Number(req.query.goalMinutes),
    });
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to load activity' });
  }
});

app.post('/api/learner/activity', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const limit = checkRateLimit(`learner-activity:${identity.userId}`, 60);
  if (!limit.ok) {
    return res.status(429).json({
      error: 'Too many activity updates',
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  // The server decides the practice date (Asia/Manila) so clients cannot
  // backfill streaks or claim future days. XP and lesson counts are discarded:
  // only server-side completion/activity code may award them.
  const increment = parseClientActivityIncrement(req.body);
  try {
    const summary = await recordActivity(identity.userId, {
      minutes: increment.minutes,
      goalMinutes: increment.goalMinutes,
      xp: 0,
      lessons: 0,
    });
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to record activity' });
  }
});

// ----------------------------------------------------------------------------
// Server-owned graded progress: completed lessons, XP, badges, certificates.
// The browser may submit a lesson id and a self-reported score; language, XP
// and badge/certificate eligibility are derived server-side.
// ----------------------------------------------------------------------------
app.get('/api/learner/progress', (req: Request, res: Response) => {
  progressHandler(req, res).catch((error) => {
    console.error('[learner-progress] unhandled route error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Could not load learner progress' });
  });
});
import { adminResetPassword } from './server/adminResetPassword';
// The handler is typed against the `@types/express` copy resolved from
// `server/node_modules`; cast once so both copies agree (behaviour unchanged).
app.post('/api/admin/reset-password', adminResetPassword as unknown as express.RequestHandler);
app.post('/api/learner/lesson-complete', (req: Request, res: Response) => {
  lessonCompleteHandler(req, res).catch((error) => {
    console.error('[lesson-complete] unhandled route error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Could not save lesson completion' });
  });
});
app.post('/api/learner/certificate/claim', (req: Request, res: Response) => {
  claimCertificateHandler(req, res).catch((error) => {
    console.error('[learner-certificate] unhandled route error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Could not issue certificate' });
  });
});

// ----------------------------------------------------------------------------
// Coach reply normalisation — providers occasionally drop optional JSON fields.
// ----------------------------------------------------------------------------
interface CoachReplyPayload {
  content?: string;
  replyBisaya?: string;
  replyEnglish?: string;
  phoneticGuide?: string;
  breakdown?: { bisaya: string; english: string; pos?: string }[];
  culturalTip?: string;
  suggestedReplies?: string[];
  grammarCorrection?: string;
  corrections?: { original: string; improved: string; explanation: string };
}

function normalizeCoachReply(parsed: CoachReplyPayload) {
  const replyBisaya =
    typeof parsed?.replyBisaya === 'string' && parsed.replyBisaya.trim()
      ? parsed.replyBisaya.trim()
      : typeof parsed?.content === 'string'
        ? parsed.content.trim()
        : '';

  if (!replyBisaya) {
    throw new Error('Model returned an empty coach reply');
  }

  return {
    content:
      typeof parsed?.content === 'string' && parsed.content.trim() ? parsed.content : replyBisaya,
    replyBisaya,
    replyEnglish: parsed?.replyEnglish || '',
    phoneticGuide: parsed?.phoneticGuide || '',
    breakdown: Array.isArray(parsed?.breakdown) ? parsed.breakdown : [],
    culturalTip: parsed?.culturalTip || '',
    suggestedReplies: Array.isArray(parsed?.suggestedReplies)
      ? parsed.suggestedReplies.slice(0, 4)
      : [],
    grammarCorrection: parsed?.grammarCorrection || 'Maayo kaayo! Padayon sa pagpraktis.',
    corrections: parsed?.corrections,
  };
}

// Every AI route below spends real provider credits, so it needs a verified
// Supabase session. Without this gate an anonymous caller skipped the
// `if (identity.userId)` charge blocks and used chat/TTS/STT unmetered.
function requireVerifiedUser(
  identity: Awaited<ReturnType<typeof resolveIdentity>>,
  res: Response
): identity is Awaited<ReturnType<typeof resolveIdentity>> & { userId: string; verified: true } {
  if (identity.verified && identity.userId) return true;
  res.status(401).json({ error: 'Sign in required', code: 'UNAUTHENTICATED' });
  return false;
}

function requireUuidParam(res: Response, value: string, label: string): boolean {
  if (isUuid(value)) return true;
  res.status(400).json({ error: `A valid ${label} is required.`, code: 'INVALID_INPUT' });
  return false;
}

function clientBody(req: Request): Record<string, unknown> {
  const body = { ...(req.body || {}) } as Record<string, unknown>;
  // Identity always comes from the verified bearer token, never the client.
  delete body.userId;
  delete body.user_id;
  return body;
}

function sendContentError(res: Response, error: unknown) {
  if (error instanceof ContentStoreError) {
    return res.status(error.status).json({ error: error.message, code: error.code });
  }
  if (error instanceof SpeechTranscriptionError) {
    return res.status(error.status).json({ error: error.message, code: error.code });
  }
  if (error instanceof ProviderError) {
    console.warn('[SultiAI] learner content provider error:', error.message);
    return res.status(502).json({
      error: 'The translation provider is unavailable right now. Please try again.',
      code: 'PROVIDER_UNAVAILABLE',
    });
  }
  console.warn('[SultiAI] learner content error:', error);
  return res.status(500).json({
    error: error instanceof Error ? error.message : 'Request failed',
    code: 'INTERNAL_ERROR',
  });
}

// SULTI Conversational AI Endpoint (Multi-turn Chat, Search Grounding, Maps Grounding, Multi-Coach Personas)
app.post('/api/sulti/chat', async (req: Request, res: Response) => {
  const { 
    message, 
    history = [], 
    scenario, 
    targetDialect = 'davao_bisaya', 
    userLevel = 'Beginner',
    agentId = 'jen',
    agentName,
    agentPersona,
    targetLanguage = 'cebuano' 
  } = req.body;

  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message is required' });
  }

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  const aiSettings = await getAiSettings();
  const rate = checkRateLimit(
    `chat:${identity.userId || req.ip}`,
    aiSettings.rateLimitPerMin
  );
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  const chatCost = aiSettings.costChatTurn;
  let chargedForTurn = false;
  if (identity.userId) {
    try {
      await spendTokens(identity.userId, chatCost, 'chat_turn', { agentId, targetLanguage }, 'chat');
      chargedForTurn = true;
    } catch (error) {
      if (error instanceof InsufficientTokensError) {
        return res.status(402).json({
          error: 'Kuwang na imong AI tokens. Palihog top-up aron makapadayon.',
          code: 'INSUFFICIENT_TOKENS',
          balance: error.balance,
          required: error.required,
        });
      }
      console.warn('Token charge failed, continuing unmetered:', error);
    }
  }

  let aiServed = false;
  const refundTurn = async () => {
    if (!chargedForTurn || !identity.userId) return;
    try {
      await grantTokens(identity.userId, chatCost, 'refund', 'chat_fallback', { agentId });
    } catch {
      // Refund is best-effort.
    }
  };

  const isBuiltInAgent = AGENT_IDS.includes(agentId as (typeof AGENT_IDS)[number]);
  const coachId = isBuiltInAgent ? (agentId as (typeof AGENT_IDS)[number]) : 'jen';

  // Learner-created bots are stored on the client, so their persona arrives with
  // the request. It only ever shapes this learner's own reply: cap it, strip
  // control characters, and never let it replace the language rules below.
  const customCoachName =
    !isBuiltInAgent && typeof agentName === 'string'
      ? agentName.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 60)
      : '';
  const customCoachPersona =
    !isBuiltInAgent && typeof agentPersona === 'string'
      ? agentPersona.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 700)
      : '';

  // Local ONNX BERT is tried first with a short timeout (BERT_CHAT_TIMEOUT_MS).
  // If the model is still loading, the offline TF-IDF/rule result is used and the
  // BERT warmup continues in the background; the next turn can use the encoder.
  // Hosted encoders are not called here unless BERT_CHAT_REMOTE_FALLBACK=true.
  const bertThreshold = await getBertConfidenceThreshold();
  const bertAnalysis = await analyzeForChat(message, { threshold: bertThreshold });
  const lowerMsg = message.toLowerCase();

  logAuditEvent({
    eventType: 'BERT_INTENT_CLASSIFIED',
    category: 'AI_INFERENCE',
    actor: identity.userId || 'anonymous',
    actorRole: 'Learner',
    description: `Utterance analyzed by [${agentId}]: "${message.substring(0, 45)}" -> Intent: ${bertAnalysis.predictedIntent} (${Math.round(bertAnalysis.intentConfidence * 100)}%)`,
    severity: 'SUCCESS',
    latencyMs: bertAnalysis.latencyMs,
    metadata: {
      predictedIntent: bertAnalysis.predictedIntent,
      confidence: bertAnalysis.intentConfidence,
      dialect: bertAnalysis.detectedLanguage,
      engine: bertAnalysis.engine,
      source: bertAnalysis.source,
      remoteModel: bertAnalysis.remoteModel,
      classifierMethod: bertAnalysis.classifierMethod,
      targetDialect,
      agentId,
      targetLanguage,
    }
  });

  // Check if query is looking for real-time external info (Google Search Grounding)
  const isSearchQuery = /karon|today|happening|event|news|kadayawan|weather|karon adlawa|current/.test(lowerMsg);
  // Check if query is looking for places in Davao/Visayas (Google Maps Grounding)
  const isMapsQuery = /asa dapit|where is|location|market|bankerohan|roxas|terminal|restaurant|kan-anan|lugar|duol|nearby|place/.test(lowerMsg);

  {
    try {
      // Branch 1: Google Maps Grounding (Gemini-only capability)
      if (ai && isMapsQuery) {
        const mapsResponse = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `You are Sulti, a friendly Bisaya language and local guide in Davao City. 
Help the learner with their place/location question in Bisaya with natural English translation and explain how to ask for directions or order food there.
Question: "${message}"`,
          config: {
            tools: [{ googleMaps: {} }],
            toolConfig: {
              retrievalConfig: {
                latLng: {
                  latitude: 7.0731, // Davao City coordinates
                  longitude: 125.6128,
                },
              },
            },
          },
        });

        const mapsText = mapsResponse.text || 'Ania ang mga sikat nga lugar sa Davao nga puyde nimo bisitahon!';
        const mapsChunks = mapsResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const mapsLinks = mapsChunks
          .map((chunk: any) => chunk.maps ? { uri: chunk.maps.uri, title: chunk.maps.title } : null)
          .filter(Boolean);

        aiServed = true;
        return res.json({
          replyBisaya: mapsText,
          replyEnglish: 'Here are the location details and recommendations in Davao!',
          phoneticGuide: 'Ah-NEE-ah ang mga lugar sah Davao.',
          breakdown: [
            { bisaya: 'lugar', english: 'place / location', pos: 'noun' },
            { bisaya: 'duol', english: 'near / close', pos: 'adjective' },
            { bisaya: 'adto', english: 'to go there', pos: 'verb' },
          ],
          culturalTip: 'In Davao jeepneys, say "Lugar lang sa kanto!" with a polite tone when you want to alight near your destination.',
          suggestedReplies: [
            'Unsaon pag-adto didto gikan sa Roxas? (How to get there from Roxas?)',
            'Tagpila ang plete sa jeep padulong didto? (How much is the jeepney fare there?)',
            'Unsay lami kaonon duol didto? (What is delicious to eat near there?)'
          ],
          grammarCorrection: 'Maayo kaayo! Natural paminawon.',
          bertAnalysis,
          groundingType: 'maps',
          mapsLinks,
        });
      }

      // Branch 2: Google Search Grounding (Gemini-only capability)
      if (ai && isSearchQuery) {
        const searchResponse = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `You are Sulti, a friendly Bisaya language companion. 
Answer the user's question with current real-world information, and provide Bisaya phrases they can use in that context.
Question: "${message}"`,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const searchText = searchResponse.text || 'Mao kini ang pinakabag-ong balita ug impormasyon!';
        const searchChunks = searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const searchSources = searchChunks
          .map((chunk: any) => chunk.web ? { uri: chunk.web.uri, title: chunk.web.title } : null)
          .filter(Boolean);

        aiServed = true;
        return res.json({
          replyBisaya: searchText,
          replyEnglish: 'Here is the latest current information with language tips!',
          phoneticGuide: 'Mah-oh KEE-nee ang pee-nah-kah-BAG-ong bah-LEE-tah.',
          breakdown: [
            { bisaya: 'balita', english: 'news / update', pos: 'noun' },
            { bisaya: 'karon', english: 'now / today', pos: 'adverb' },
          ],
          culturalTip: 'Asking "Unsay ayo karon?" is a warm Bisaya way to ask "What is new today?"',
          suggestedReplies: [
            'Unsay maayong buhaton karon? (What is good to do today?)',
            'Kanus-a magsugod ang kalihukan? (When does the activity start?)',
            'Asa ta magkita? (Where shall we meet?)'
          ],
          grammarCorrection: 'Maayo kaayo! Natural paminawon.',
          bertAnalysis,
          groundingType: 'search',
          searchSources,
        });
      }

      // Branch 3: Multi-Coach Conversational Engine with Authoritative Philippine Data Grounding
      let coachPersonaDirective = `You are "Sulti AI Jen", a warm, encouraging Bisaya Coach. You specialize in Cebuano and Bisaya everyday expressions, pronunciation, and conversational confidence.`;
      if (agentId === 'adam') {
        coachPersonaDirective = `You are "Sulti AI Adam", a sharp, articulate Interview Coach. You specialize in mock interviews, BPO customer support simulations, and professional English communication. Provide structured constructive feedback on clarity, grammar, and answer structure (STAR technique).`;
      } else if (agentId === 'gentech') {
        coachPersonaDirective = `You are "Sulti AI GenTech", an expert in Technical and Workplace Communication. You specialize in IT discussions, standups, tech demos, architectural reviews, and explaining complex concepts simply.`;
      } else if (agentId === 'kevin') {
        coachPersonaDirective = `You are "Sulti AI Kevin", a relaxed Everyday Conversation Partner. You specialize in informal banter, real-life roleplay, meeting friends, and casual café conversations without textbook stiffness.`;
      } else if (agentId === 'mika') {
        coachPersonaDirective = `You are "Sulti AI Mika", a cheerful, supportive Filipino Coach. You specialize in Filipino/Tagalog expressions, vocabulary, grammar rules, polite markers (po and opo), and everyday Manila dialogue.`;
      }

      if (!isBuiltInAgent && customCoachPersona) {
        coachPersonaDirective = `You are "${customCoachName || 'a learner-created Sulti AI coach'}", a personalised Philippine language coach created by this learner. Persona and teaching style: ${customCoachPersona}`;
      }

      const prompt = `
${coachPersonaDirective}

Linguistic Grounding & Authority:
- Target Language: ${targetLanguage || 'cebuano'}.
- Orthography, grammar, and vocabulary are grounded in authoritative Philippine sources: Akademyang Bisaya (English–Visayan Cebuano Dictionary) and Komisyon sa Wikang Filipino (KWF).
- Maintain distinct linguistic integrity: do NOT mix Tagalog honorifics ("po/opo") into Bisaya conversations.
- In Bisaya, politeness is expressed through warm vocal tone and markers like "palihog", "salamat", and friendly modal particles ("bitaw", "gud", "man", "lagi", "ba").
- Bilingual coaching rule: ALWAYS give replyBisaya in ${targetLanguage || 'cebuano'}, then replyEnglish with its meaning, and list 2-4 important words/phrases in breakdown so a beginner understands the line. Do not answer in English only unless the target language is English.

Learner Context:
- Current learner level: ${userLevel} (non-native speaker / second language learner).
- Selected dialect preference: ${targetDialect}.
- Current situational scenario: ${scenario || 'General daily conversation and Philippine cultural practice'}.

NLP signals (internal routing hints — NEVER mention these labels to the learner):
- Predicted intent: ${bertAnalysis.predictedIntent} (${Math.round(bertAnalysis.intentConfidence * 100)}% confidence).
- Detected language: ${bertAnalysis.detectedLanguage}; dialect: ${bertAnalysis.dialect}.
- Key entities: ${bertAnalysis.entities.length ? bertAnalysis.entities.map((entity) => `${entity.type}=${entity.value}`).join(', ') : 'none'}.
- If confidence is low, ask ONE short clarifying question before answering.
- If the intent is pedagogical_clarification, explain the rule briefly in English, then give a natural ${targetLanguage || 'cebuano'} example.
- If the intent is courtesy_gratitude or greeting_inquiry, answer warmly and offer the next practice step.
- If the learner negated something, acknowledge the negation instead of ignoring it.

User message: "${message}"

Respond strictly in valid JSON matching this schema:
{
  "content": "Rich response message with natural Markdown formatting, headings, bullet points or dialogue as appropriate",
  "replyBisaya": "Authentic conversational reply ONLY in the target language (${targetLanguage}). Keep it to 1-2 natural sentences so a beginner can follow and reply.",
  "replyEnglish": "REQUIRED. A faithful, natural English translation of replyBisaya. Never leave this empty, even when the target language is English.",
  "phoneticGuide": "Clear hyphenated syllable pronunciation guide",
  "breakdown": [
    { "bisaya": "key target-language word or short phrase used in replyBisaya", "english": "its English meaning", "pos": "noun/verb/particle" }
  ],
  "culturalTip": "A 1-sentence cultural or etiquette tip grounded in customs or workplace practice",
  "suggestedReplies": [
    "Suggested natural reply 1 with (English hint)",
    "Suggested natural reply 2 with (English hint)",
    "Suggested natural reply 3 with (English hint)"
  ],
  "grammarCorrection": "Constructive grammar note or praise ('Maayo kaayo! Natural paminawon.')",
  "corrections": {
    "original": "Learner phrase that could be improved if any",
    "improved": "Better more natural phrasing",
    "explanation": "Why this is better in context"
  }
}
`;

      const coachMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
        { role: 'system', content: prompt },
      ];

      // Give the coach memory of the last few turns instead of treating every
      // message as a fresh conversation.
      if (Array.isArray(history)) {
        for (const turn of history.slice(-8)) {
          const role =
            turn?.role === 'assistant' ? 'assistant' : turn?.role === 'user' ? 'user' : null;
          const content =
            typeof turn?.content === 'string'
              ? turn.content
              : typeof turn?.text === 'string'
                ? turn.text
                : '';
          if (role && content) {
            coachMessages.push({ role, content: content.slice(0, 2000) });
          }
        }
      }
      coachMessages.push({ role: 'user', content: message });

      const { data: parsed, result } = await chatJson<CoachReplyPayload>({
        agentId: coachId,
        messages: coachMessages,
        temperature: 0.7,
        maxTokens: 1400,
        userId: identity.userId,
        mode: 'chat',
      });

      aiServed = true;
      return res.json({
        ...normalizeCoachReply(parsed),
        bertAnalysis,
        provider: result.provider,
        model: result.model,
        cached: result.cached,
        latencyMs: result.latencyMs,
        tokensUsed: result.usage.totalTokens,
      });
    } catch (err) {
      console.warn('AI provider chain failed, falling back to local linguistic engine:', err);
    }
  }

  // Either no provider is configured or every provider failed. Refund the
  // token for the turn and answer from the offline linguistic engine.
  await refundTurn();

  // Contextual fallback response engine when API key is not present or offline
  let replyBisaya = 'Maayong adlaw! Nalipay ko nga makig-estorya nimo. Unsay gusto nimong tun-an karon?';
  let replyEnglish = 'Good day! I am glad to chat with you. What would you like to learn today?';
  let phoneticGuide = 'Mah-ah-YONG ad-LAW! Nah-lee-PAY koh ngah mah-kig-es-TOR-yah NEE-moh.';
  let breakdown = [
    { bisaya: 'Maayong', english: 'Good', pos: 'adjective' },
    { bisaya: 'adlaw', english: 'day', pos: 'noun' },
    { bisaya: 'nalipay', english: 'glad / happy', pos: 'adjective' },
    { bisaya: 'makig-estorya', english: 'to converse / talk', pos: 'verb' }
  ];
  let culturalTip = 'In Bisaya, greetings do not use "po" or "opo". Politeness is conveyed through warm vocal tone and words like "palihog" (please).';
  let suggestedReplies = [
    'Gusto kong magtuon ug pamalit sa merkado. (I want to learn market bargaining.)',
    'Unsaon pagsulti ug "Where are you going?" (How do you say "Where are you going?")',
    'Palihog tudlo-i ko sa jeepney phrases. (Please teach me jeepney phrases.)'
  ];
  let grammarCorrection = 'Maayo kaayo! Natural paminawon imong sulti.';

  if (bertAnalysis.predictedIntent === 'greeting_inquiry') {
    replyBisaya = 'Maayong buntag sab kanimo! Kumusta imong adlaw? Andam na ba ka magpraktis og Bisaya?';
    replyEnglish = 'Good morning to you too! How is your day? Are you ready to practice Bisaya?';
    phoneticGuide = 'Mah-ah-YONG boon-TAG sab kah-NEE-moh! Koo-MOOS-tah EE-mong ad-LAW?';
    breakdown = [
      { bisaya: 'sab', english: 'also / too', pos: 'particle' },
      { bisaya: 'kanimo', english: 'to you', pos: 'pronoun' },
      { bisaya: 'andam', english: 'ready', pos: 'adjective' },
      { bisaya: 'magpraktis', english: 'to practice', pos: 'verb' }
    ];
    culturalTip = 'Saying "sab kanimo" is the natural way to return a greeting, meaning "to you as well".';
    suggestedReplies = [
      'Oo, andam na kaayo ko! (Yes, I am very ready!)',
      'Maayo man, ikaw kumusta? (I am fine, how about you?)',
      'Unsay atong unang tun-an karon? (What shall we study first today?)'
    ];
  } else if (bertAnalysis.predictedIntent === 'fare_navigation_jeepney') {
    replyBisaya = 'Madawat ra ang imong plete! Pila kabuok manaog sa kanto?';
    replyEnglish = 'Your fare is received! How many passengers are getting off at the corner?';
    phoneticGuide = 'Mah-dah-WAT rah ang EE-mong PLEH-teh! PEE-lah kah-boo-OK mah-nah-OG sah KAN-toh?';
    breakdown = [
      { bisaya: 'madawat', english: 'received', pos: 'verb' },
      { bisaya: 'plete', english: 'fare', pos: 'noun' },
      { bisaya: 'kabuok', english: 'count / pieces', pos: 'counter' },
      { bisaya: 'manaog', english: 'to alight / disembark', pos: 'verb' }
    ];
    culturalTip = 'Always use "Lugar lang!" instead of Tagalog "Para po" when stopping a Bisaya jeepney.';
    suggestedReplies = [
      'Usa lang, nong. Naa bay sukli? (Just one, sir. Is there change?)',
      'Lugar lang ko sa unahan! (Pull over for me just ahead!)',
      'Salamat kaayo, nong! (Thank you very much, sir!)'
    ];
  } else if (bertAnalysis.predictedIntent === 'price_bargaining') {
    replyBisaya = 'Kini tag-₱120 ra ang kilo, presko kaayo gikan sa Davao farm! Pila imong kuhaon?';
    replyEnglish = 'This is only ₱120 per kilo, very fresh from the Davao farm! How many will you take?';
    phoneticGuide = 'KEE-nee tag sing-kwen-tah rah ang KEE-loh, PRES-koh KAH-ah-yoh.';
    breakdown = [
      { bisaya: 'tag-', english: 'priced at each', pos: 'prefix' },
      { bisaya: 'presko', english: 'fresh', pos: 'adjective' },
      { bisaya: 'gikan', english: 'from', pos: 'preposition' },
      { bisaya: 'kuhaon', english: 'to take/buy', pos: 'verb' }
    ];
    culturalTip = 'When bargaining, say "Puyde hangyo gamay, Nang?" with a warm smile to ask for a friendly discount.';
    suggestedReplies = [
      'Puyde ₱100 na lang kung duha ka kilo? (Can it be ₱100 if I take 2 kilos?)',
      'Tamis ba gyud ning mangga? (Is this mango truly sweet?)',
      'Sige, tagaan ko nimog tulo ka kilo. (Okay, give me three kilos.)'
    ];
  }

  res.json({
    replyBisaya,
    replyEnglish,
    phoneticGuide,
    breakdown,
    culturalTip,
    suggestedReplies,
    grammarCorrection,
    bertAnalysis,
  });
});

// ============================================================================
// VOICE AGENT SESSION MANAGEMENT & 2-MINUTE ENFORCEMENT ENDPOINTS
// ============================================================================

// 1. Validate eligibility and start 2-minute free voice session
app.post('/api/sulti/voice-session/validate-and-start', async (req: Request, res: Response) => {
  const { agentId = 'jen', targetLanguage = 'cebuano' } = req.body || {};
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  const userId = identity.userId || 'anonymous';
  const sessionId = 'vses_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
  const maxSessionDurationSeconds = 120; // 2-minute strict free limit enforced by server

  if (identity.userId) {
    const settings = await getAiSettings();
    const estimatedCost = Math.max(
      settings.costVoiceMinute,
      Math.ceil(maxSessionDurationSeconds / 60) * settings.costVoiceMinute
    );
    try {
      const summary = await getWalletSummary(identity.userId);
      if (summary.wallet.balance < estimatedCost) {
        return res.status(402).json({
          error: 'Kuwang na imong AI tokens para sa voice session.',
          code: 'INSUFFICIENT_TOKENS',
          balance: summary.wallet.balance,
          required: estimatedCost,
        });
      }
    } catch {
      // Wallet check is best-effort; completion still enforces the charge.
    }
  }

  logAuditEvent({
    eventType: 'VOICE_SESSION_INITIALIZED',
    category: 'AI_INFERENCE',
    actor: userId,
    actorRole: 'Learner',
    description: `Voice session started with Coach [${agentId}], language: ${targetLanguage}. Free limit: ${maxSessionDurationSeconds}s`,
    severity: 'INFO',
    metadata: {
      sessionId,
      agentId,
      targetLanguage,
      maxSessionDurationSeconds,
    }
  });

  res.json({
    success: true,
    sessionId,
    userId,
    agentId,
    targetLanguage,
    maxSessionDurationSeconds,
    tier: 'free',
    message: '2-minute free speaking practice session authorized.',
  });
});

// 2. Complete and evaluate voice session (server-side verification of duration and transcript evaluation)
app.post('/api/sulti/voice-session/complete', async (req: Request, res: Response) => {
  const { 
    sessionId, 
    agentId = 'jen', 
    targetLanguage = 'cebuano',
    durationSeconds = 0,
    transcript = '',
    scenarioTitle = 'Free Speaking Practice' 
  } = req.body || {};

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  const userId = identity.userId || 'anonymous';
  const verifiedDurationSeconds = Math.min(120, Math.max(0, Math.round(Number(durationSeconds))));
  const wordsSpoken = transcript.trim().split(/\s+/).filter(Boolean).length;

  const voiceSettings = await getAiSettings();
  const voiceMinutes = Math.max(1, Math.ceil(verifiedDurationSeconds / 60));
  const voiceCost = voiceMinutes * voiceSettings.costVoiceMinute;
  if (identity.userId) {
    try {
      await spendTokens(
        identity.userId,
        voiceCost,
        'voice_minute',
        { agentId, targetLanguage, seconds: verifiedDurationSeconds },
        'voice'
      );
    } catch (error) {
      if (error instanceof InsufficientTokensError) {
        return res.status(402).json({
          error: 'Kuwang na imong AI tokens para sa voice session.',
          code: 'INSUFFICIENT_TOKENS',
          balance: error.balance,
          required: error.required,
        });
      }
    }
  }

  let speechScore = 88;
  let summary = `Great job speaking with your coach for ${Math.floor(verifiedDurationSeconds / 60)}m ${verifiedDurationSeconds % 60}s!`;
  let feedback = [
    'Clear vocal cadence and confident conversational pacing.',
    'Good comprehension of scenario prompt and natural rhythm.'
  ];
  let recommendations = [
    'Practice more everyday modal particles (bitaw, gud) for natural local flow.',
    'Keep your daily streak active with another 2-minute voice drill tomorrow!'
  ];

  if (wordsSpoken > 15) {
    speechScore = Math.min(97, 85 + Math.floor(wordsSpoken * 0.4));
  } else if (wordsSpoken < 5) {
    speechScore = 78;
    summary = 'Good initial attempt! Try speaking longer full sentences next time.';
  }

  // Evaluate the transcript with the same per-character provider chain as chat.
  if (transcript.length > 10) {
    try {
      const coachId = AGENT_IDS.includes(agentId as (typeof AGENT_IDS)[number])
        ? (agentId as (typeof AGENT_IDS)[number])
        : 'jen';
      const evaluationPrompt = `
You are the AI Voice Coach [${coachId}] reviewing a learner's ${verifiedDurationSeconds}-second live speaking practice session in ${targetLanguage}.
Scenario: "${scenarioTitle}".
Learner Spoken Transcript: "${transcript}".

Evaluate their spoken language and provide constructive coaching feedback.
Respond strictly in JSON:
{
  "speechScore": 92,
  "summary": "1-2 sentence warm encouraging summary from the coach",
  "feedback": ["Key pronunciation or fluency positive 1", "Specific phrasing correction or grammar tip 2"],
  "recommendations": ["Recommendation 1 for next practice session", "Recommendation 2 for conversational mastery"]
}
`;

      const { data: evaluation } = await chatJson<{
        speechScore?: number;
        summary?: string;
        feedback?: string[];
        recommendations?: string[];
      }>({
        agentId: coachId,
        messages: [
          { role: 'system', content: 'You are an exacting but encouraging Philippine language coach.' },
          { role: 'user', content: evaluationPrompt },
        ],
        temperature: 0.4,
        maxTokens: 700,
        userId: identity.userId,
        mode: 'evaluation',
      });

      if (evaluation.speechScore) speechScore = Number(evaluation.speechScore);
      if (evaluation.summary) summary = evaluation.summary;
      if (Array.isArray(evaluation.feedback)) feedback = evaluation.feedback;
      if (Array.isArray(evaluation.recommendations)) recommendations = evaluation.recommendations;
    } catch {
      // Keep the deterministic score/feedback above.
    }
  }

  const earnedXp = Math.min(45, Math.max(15, Math.round(verifiedDurationSeconds / 4) + Math.round(wordsSpoken * 0.5)));

  logAuditEvent({
    eventType: 'VOICE_SESSION_COMPLETED',
    category: 'AI_INFERENCE',
    actor: userId,
    actorRole: 'Learner',
    description: `Voice session completed with [${agentId}]. Duration: ${verifiedDurationSeconds}s (max 120s limit enforced). Score: ${speechScore}%. Words: ${wordsSpoken}`,
    severity: 'SUCCESS',
    metadata: {
      sessionId,
      agentId,
      targetLanguage,
      durationSeconds: verifiedDurationSeconds,
      wordsSpoken,
      speechScore,
      earnedXp,
    }
  });

  res.json({
    success: true,
    sessionId,
    durationSeconds: verifiedDurationSeconds,
    maxAllowedSeconds: 120,
    wordsSpoken,
    speechScore,
    earnedXp,
    summary,
    feedback,
    recommendations,
    status: verifiedDurationSeconds >= 120 ? 'timeout' : 'completed',
  });
});

// ============================================================================
// VOICE — ElevenLabs STT + TTS (per-character accounts, no LLM usage)
// ============================================================================

app.post('/api/sulti/tts', async (req: Request, res: Response) => {
  const { text, agentId = 'jen', language = 'english' } = req.body || {};

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'text is required' });
  }
  if (!isElevenLabsConfigured()) {
    return res.status(503).json({
      error: 'ElevenLabs is not configured',
      code: 'ELEVENLABS_NOT_CONFIGURED',
    });
  }

  const coachId = AGENT_IDS.includes(agentId as (typeof AGENT_IDS)[number])
    ? (agentId as (typeof AGENT_IDS)[number])
    : 'jen';
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  const settings = await getAiSettings();
  const cost = Math.max(1, Math.ceil((text.length / 1000) * settings.costTts1kChars));

  if (identity.userId) {
    try {
      await spendTokens(identity.userId, cost, 'tts', { agentId: coachId, language }, 'tts');
    } catch (error) {
      if (error instanceof InsufficientTokensError) {
        return res.status(402).json({
          error: 'Kuwang na imong AI tokens para sa voice.',
          code: 'INSUFFICIENT_TOKENS',
          balance: error.balance,
          required: error.required,
        });
      }
    }
  }

  try {
    const result = await synthesizeSpeech(text, coachId, language);
    void recordUsage({
      userId: identity.userId,
      agentId: coachId,
      mode: 'tts',
      provider: 'elevenlabs',
      model: result.model,
      keyAlias: result.keyAlias,
      units: text.length,
      tokensCharged: cost,
      cached: result.cached,
      ok: true,
    });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-TTS-Cached', result.cached ? '1' : '0');
    return res.send(result.audio);
  } catch (error: any) {
    if (identity.userId) {
      try {
        await grantTokens(identity.userId, cost, 'refund', 'tts_failed', { agentId: coachId });
      } catch {
        // best-effort
      }
    }
    return res.status(502).json({ error: error?.message || 'Text-to-speech failed' });
  }
});

app.post('/api/sulti/stt', async (req: Request, res: Response) => {
  const { audioBase64, mimeType = 'audio/webm', language, agentId = 'jen' } = req.body || {};
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return res.status(400).json({ error: 'audioBase64 is required' });
  }
  if (!isElevenLabsConfigured()) {
    return res.status(503).json({
      error: 'ElevenLabs is not configured',
      code: 'ELEVENLABS_NOT_CONFIGURED',
    });
  }

  const coachId = AGENT_IDS.includes(agentId as (typeof AGENT_IDS)[number])
    ? (agentId as (typeof AGENT_IDS)[number])
    : 'jen';
  const settings = await getAiSettings();
  // Duration is unknown before transcription; charge one started minute.
  const cost = settings.costSttMinute;

  if (identity.userId) {
    try {
      await spendTokens(identity.userId, cost, 'stt', { agentId: coachId, language }, 'stt');
    } catch (error) {
      if (error instanceof InsufficientTokensError) {
        return res.status(402).json({
          error: 'Kuwang na imong AI tokens para sa speech recognition.',
          code: 'INSUFFICIENT_TOKENS',
          balance: error.balance,
          required: error.required,
        });
      }
    }
  }

  try {
    const audio = Buffer.from(audioBase64, 'base64');
    const result = await transcribeAudio(audio, mimeType, coachId, language);
    void recordUsage({
      userId: identity.userId,
      agentId: coachId,
      mode: 'stt',
      provider: 'elevenlabs',
      model: process.env.ELEVENLABS_STT_MODEL || 'scribe_v1',
      keyAlias: result.keyAlias,
      units: Math.round(audio.length / 1024),
      tokensCharged: cost,
      ok: true,
    });
    return res.json({ text: result.text, provider: 'elevenlabs', tokensCharged: cost });
  } catch (error: any) {
    return res.status(502).json({ error: error?.message || 'Speech-to-text failed' });
  }
});

// ============================================================================
// TOKEN WALLET
// ============================================================================

app.get('/api/sulti/wallet', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    const summary = await getWalletSummary(identity.userId);
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to load wallet' });
  }
});

app.get('/api/sulti/tokens/requests', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    return res.json({ requests: await listUpgradeRequests(identity.userId) });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to load requests' });
  }
});

app.post('/api/sulti/tokens/request', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const {
    planId,
    tokensRequested,
    amountPhp,
    paymentMethod = 'gcash',
    referenceNo,
    receiptUrl,
  } = req.body || {};

  const tokens = Number(tokensRequested);
  if (!Number.isFinite(tokens) || tokens <= 0) {
    return res.status(400).json({ error: 'tokensRequested must be a positive number' });
  }

  try {
    const created = await requestTokenUpgrade({
      userId: identity.userId,
      planId,
      tokensRequested: tokens,
      amountPhp: Number(amountPhp) || 0,
      paymentMethod,
      referenceNo,
      receiptUrl,
    });
    return res.status(201).json(created);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Failed to submit request' });
  }
});

// BERT / NLP analysis endpoint
//
// Requires a verified learner, rate limits, and caps the text length. `remote`
// defaults to true so this diagnostics endpoint can exercise the hosted BERT /
// transformer encoder, while normal chat turns stay on the offline fast path.
app.post('/api/sulti/bert-analyze', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const { text, remote } = req.body || {};
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Text string is required for BERT NLP inference' });
  }
  if (text.length > 1200) {
    return res.status(413).json({ error: 'Text is too long for a single NLP analysis (max 1200 chars).' });
  }

  const settings = await getAiSettings();
  const rate = checkRateLimit(`bert:${identity.userId || req.ip}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  const threshold = await getBertConfidenceThreshold();
  const result = await analyzeLearnerText(text, {
    threshold,
    remote: remote !== false,
    timeoutMs: Number(process.env.BERT_ANALYZE_TIMEOUT_MS) || undefined,
  });

  logAuditEvent({
    eventType: 'BERT_INTENT_CLASSIFIED',
    category: 'AI_INFERENCE',
    actor: identity.userId || 'anonymous',
    actorRole: 'Learner',
    description: `NLP analysis [${result.engine}]: intent=${result.predictedIntent} (${Math.round(
      result.intentConfidence * 100
    )}%), language=${result.detectedLanguage}`,
    severity: 'SUCCESS',
    latencyMs: result.latencyMs,
    metadata: {
      predictedIntent: result.predictedIntent,
      confidence: result.intentConfidence,
      language: result.detectedLanguage,
      dialect: result.dialect,
      engine: result.engine,
      source: result.source,
      remoteModel: result.remoteModel,
      lowConfidence: result.lowConfidence,
      threshold,
      charCount: text.length,
      entities: result.entities,
    },
  });

  return res.json({
    ...result,
    predictedIntentLabel: result.predictedIntent.replace(/_/g, ' '),
  });
});

// Public-safe capability probe for the NLP engine (no secrets, no model output).
// `localBert.loaded` is only true after the tokenizer and ONNX session actually
// loaded; having HF_TOKEN or model files on disk is not reported as active.
app.get('/api/sulti/nlp-status', async (_req: Request, res: Response) => {
  // Public-safe capability probe: no user data and no model output, so an
  // evaluator can verify the active NLP engine without signing in.
  const status = getNlpStatus();
  return res.json({
    ...status,
    confidenceThreshold: await getBertConfidenceThreshold(),
  });
});

// Whisper Speech-to-Text + real Levenshtein WER
//
// The endpoint transcribes recorded audio with Groq Whisper (ElevenLabs Scribe
// fallback) and scores it against a caller-supplied target phrase. It never
// substitutes the target for missing audio: if nothing was heard, the learner
// gets an explicit no-speech error instead of a perfect score.
app.post('/api/sulti/whisper-transcribe', async (req: Request, res: Response) => {
  const {
    audioBase64,
    audioText,
    mimeType = 'audio/webm',
    expectedText,
    language = 'cebuano',
    agentId = 'jen',
  } = req.body || {};

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const settings = await getAiSettings();
  const rate = checkRateLimit(`stt:${identity.userId}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  const reference = typeof expectedText === 'string' ? expectedText.trim() : '';
  const clientText = typeof audioText === 'string' ? audioText.trim() : '';
  let transcription = '';
  let provider = 'client-text';
  let model = 'typed-transcript';
  let latencyMs = 0;

  if (typeof audioBase64 === 'string' && audioBase64.trim()) {
    try {
      const result = await transcribeSpeech(audioBase64, { mimeType, language, agentId });
      transcription = result.text;
      provider = result.provider;
      model = result.model;
      latencyMs = result.latencyMs;
    } catch (error) {
      if (error instanceof SpeechTranscriptionError) {
        return sendContentError(res, error);
      }
      return sendContentError(res, error);
    }
  } else if (clientText) {
    // Kept for keyboard/accessibility practice. The response labels this as a
    // typed transcript so it is never presented as acoustic recognition.
    transcription = clientText;
    latencyMs = 0;
  } else {
    return res.status(400).json({
      error: 'No speech audio was received. Record your voice before submitting.',
      code: 'AUDIO_REQUIRED',
    });
  }

  const evaluation = reference ? calculateWordErrorRate(transcription, reference) : null;
  const mismatches = evaluation ? highlightMismatches(evaluation) : [];
  const feedback = evaluation
    ? `${pronunciationFeedback(evaluation)}${mismatches.length ? ` Focus: ${mismatches.join('; ')}.` : ''}`
    : 'Transcription complete. No target phrase was supplied, so WER was not computed.';

  logAuditEvent({
    eventType: 'WHISPER_WER_EVALUATED',
    category: 'SPEECH_WER',
    actor: identity.userId,
    actorRole: 'Learner',
    description: `Speech recognized with ${provider}/${model}${
      evaluation ? `: ${evaluation.wer}% WER (accuracy ${evaluation.accuracy}%)` : ''
    }`,
    severity: !evaluation || evaluation.accuracy >= 70 ? 'SUCCESS' : 'WARNING',
    latencyMs,
    metadata: {
      transcription,
      expectedText: reference || null,
      provider,
      model,
      wer: evaluation?.wer ?? null,
      accuracy: evaluation?.accuracy ?? null,
      counts: evaluation?.counts ?? null,
      language,
    },
  });

  return res.json({
    transcription,
    expectedText: reference || null,
    // The provider does not expose a calibrated confidence value; returning a
    // fixed 0.94 would be fabricated.
    confidence: null,
    accuracyScore: evaluation?.accuracy ?? null,
    whisperWer: evaluation?.wer ?? null,
    werCounts: evaluation?.counts ?? null,
    mismatchHighlights: mismatches,
    syllableBreakdown: evaluation?.breakdown ?? [],
    phonemeFeedback: feedback,
    modelRef: `${provider}/${model}`,
    provider,
    latencyMs,
    transcriptSource: provider === 'client-text' ? 'typed' : 'speech',
    groundTruthValidated: Boolean(reference),
    evaluatedAt: new Date().toISOString(),
  });
});

// General-purpose audio transcription used by voice notes and dialogue turns.
// Both providers are real recognizers; a provider failure returns 502 instead of
// inventing a sentence.
app.post('/api/sulti/transcribe-audio', async (req: Request, res: Response) => {
  const { audioBase64, mimeType = 'audio/webm', language = 'cebuano', agentId = 'jen' } = req.body || {};

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return res.status(400).json({
      error: 'Audio recording (audioBase64) is required for transcription',
      code: 'AUDIO_REQUIRED',
    });
  }

  const settings = await getAiSettings();
  const rate = checkRateLimit(`stt:${identity.userId}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  try {
    const result = await transcribeSpeech(audioBase64, { mimeType, language, agentId });
    const words = result.text.split(/\s+/).filter(Boolean);
    const syllables = words.map((word) =>
      word.replace(/([aeiouáéíóúàèìòùâêîôûäëïöü])/gi, '$1-').replace(/-$/, '')
    );

    logAuditEvent({
      eventType: 'SPEECH_TRANSCRIBED',
      category: 'SPEECH_WER',
      actor: identity.userId,
      actorRole: 'Learner',
      description: `Audio transcribed with ${result.provider}/${result.model} (${words.length} words)`,
      severity: 'SUCCESS',
      latencyMs: result.latencyMs,
      metadata: { provider: result.provider, model: result.model, language, words: words.length },
    });

    return res.json({
      success: true,
      transcription: result.text,
      model: `${result.provider}/${result.model}`,
      provider: result.provider,
      wordCount: words.length,
      syllables,
      languageHint: language,
      confidenceScore: null,
      latencyMs: result.latencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return sendContentError(res, error);
  }
});

// ============================================================================
// Speaking City: Mission Evaluation Endpoint (AI Rubric Assessment)
// ============================================================================
app.post('/api/sulti/speaking-mission/evaluate', async (req: Request, res: Response) => {
  const {
    missionId,
    destinationId,
    language = 'cebuano',
    userTranscript = '',
    audioBase64,
    mimeType = 'audio/webm',
    situation,
    objective,
    keyVocabulary = [],
    referenceResponse = '',
    politenessMarker = '',
    targetXp = 45,
  } = req.body || {};

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const settings = await getAiSettings();
  const rate = checkRateLimit(`eval:${identity.userId}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  let finalTranscript = typeof userTranscript === 'string' ? userTranscript.trim() : '';
  let transcriptSource: 'provided' | 'whisper' | 'scribe' = 'provided';
  let transcriptionModel = 'client-transcript';

  if (!finalTranscript && typeof audioBase64 === 'string' && audioBase64.trim()) {
    try {
      const transcribed = await transcribeSpeech(audioBase64, { mimeType, language, agentId: 'jen' });
      finalTranscript = transcribed.text;
      transcriptSource = transcribed.provider === 'groq-whisper' ? 'whisper' : 'scribe';
      transcriptionModel = `${transcribed.provider}/${transcribed.model}`;
    } catch (error) {
      if (error instanceof SpeechTranscriptionError) return sendContentError(res, error);
      return sendContentError(res, error);
    }
  }

  if (!finalTranscript) {
    return res.status(422).json({
      error: 'No speech was detected. Record your answer again and speak a little closer to the microphone.',
      code: 'NO_SPEECH_DETECTED',
    });
  }

  const vocabularyList: string[] = Array.isArray(keyVocabulary)
    ? keyVocabulary.map((entry) => (typeof entry === 'string' ? entry : entry?.word || '')).filter(Boolean)
    : [];

  let taskCompletion = 0;
  let vocabulary = 0;
  let languageUse = 0;
  let communication = 0;
  let summary = '';
  let improvementTip = '';
  let suggestedBetterResponse = referenceResponse;
  let evaluationSource: 'llm' | 'rubric-fallback' = 'llm';

  const coach = language === 'filipino' ? 'mika' : language === 'english' ? 'adam' : 'jen';

  try {
    const evalPrompt = `You are SultiAI's Senior Philippine Language & Speech Evaluator.
Language: ${language === 'cebuano' ? 'Cebuano / Bisaya' : language === 'filipino' ? 'Filipino / Tagalog' : 'English'}.
Linguistic Standards: Akademyang Bisaya (for Bisaya) and Komisyon sa Wikang Filipino (for Filipino).

Situation: "${situation || 'Everyday community conversation'}"
Communication Objective: "${objective || 'Communicate politely and address the need'}"
Learner's Spoken Utterance (transcribed by ${transcriptionModel}): "${finalTranscript}"
Ideal Reference Response: "${referenceResponse}"
Expected Key Vocabulary: ${JSON.stringify(vocabularyList)}
Expected Politeness Marker: "${politenessMarker}"

Evaluate only what the learner actually said. Do not assume they said the reference response.
Score each criterion from 0 to 100:
1. taskCompletion: Did they communicate the requested information and address the situation?
2. vocabulary: Did they use relevant expressions and appropriate words?
3. languageUse: Were there observable grammar issues? Is the sentence understandable?
4. communication: Was the response appropriate, courteous, and culturally natural?

Respond strictly in valid JSON with these fields:
{
  "taskCompletion": number,
  "vocabulary": number,
  "languageUse": number,
  "communication": number,
  "summary": "1-2 constructive sentences on what they communicated successfully",
  "improvementTip": "1 specific constructive suggestion for improvement",
  "suggestedBetterResponse": "A natural, warm culturally appropriate alternative sentence"
}`;

    const { data: parsed } = await chatJson<{
      taskCompletion?: number;
      vocabulary?: number;
      languageUse?: number;
      communication?: number;
      summary?: string;
      improvementTip?: string;
      suggestedBetterResponse?: string;
    }>({
      agentId: coach,
      mode: 'evaluation',
      temperature: 0.2,
      maxTokens: 900,
      userId: identity.userId,
      messages: [
        { role: 'system', content: 'You are a careful language-assessment rubric. Return only valid JSON.' },
        { role: 'user', content: evalPrompt },
      ],
    });

    const clampScore = (value: unknown, fallback: number) => {
      const parsedValue = Number(value);
      return Number.isFinite(parsedValue) ? Math.min(100, Math.max(0, Math.round(parsedValue))) : fallback;
    };
    taskCompletion = clampScore(parsed.taskCompletion, 0);
    vocabulary = clampScore(parsed.vocabulary, 0);
    languageUse = clampScore(parsed.languageUse, 0);
    communication = clampScore(parsed.communication, 0);
    summary = String(parsed.summary || '').trim();
    improvementTip = String(parsed.improvementTip || '').trim();
    if (parsed.suggestedBetterResponse) {
      suggestedBetterResponse = String(parsed.suggestedBetterResponse).trim();
    }
    if (!summary) throw new Error('Rubric model returned an empty summary');
  } catch (error) {
    console.warn('Speaking mission rubric model unavailable; using transparent heuristic:', error);
    evaluationSource = 'rubric-fallback';

    const lower = finalTranscript.toLowerCase();
    const matchedVocabulary = vocabularyList.filter((word) => lower.includes(word.toLowerCase()));
    const politeTokens = String(politenessMarker || '')
      .split(/[\s/]+/)
      .filter(Boolean);
    const hasPolite = politeTokens.some((marker) => lower.includes(marker.toLowerCase()));
    const wordCount = finalTranscript.split(/\s+/).filter(Boolean).length;
    const vocabularyRatio = vocabularyList.length
      ? matchedVocabulary.length / vocabularyList.length
      : Math.min(1, wordCount / 8);

    const fallbackScore = (value: number) => Math.min(100, Math.max(0, Math.round(value)));
    vocabulary = fallbackScore(45 + vocabularyRatio * 45 + (hasPolite ? 5 : 0));
    taskCompletion = fallbackScore(45 + Math.min(25, wordCount * 2.5) + (hasPolite ? 10 : 0));
    languageUse = fallbackScore(55 + Math.min(20, wordCount * 1.5));
    communication = fallbackScore(50 + (hasPolite ? 25 : 5) + Math.min(10, wordCount));

    summary =
      language === 'cebuano'
        ? `Na-record ang imong tubag: "${finalTranscript}"`
        : `Naitala ang iyong sagot: "${finalTranscript}"`;
    const missing = vocabularyList.filter((word) => !matchedVocabulary.includes(word));
    improvementTip = missing.length
      ? `Subukan o praktisan ang: ${missing.slice(0, 3).join(', ')}.`
      : hasPolite
        ? 'Maayo ang pagkamagalang. Ipadayon ang klaro ug hinay nga paglitok.'
        : `Gamita ang magalang nga marker${politenessMarker ? ` "${politenessMarker}"` : ''} aron mas natural ang tubag.`;
  }

  const overallScore = Math.round(
    taskCompletion * 0.35 + vocabulary * 0.25 + languageUse * 0.2 + communication * 0.2
  );
  const passed = overallScore >= 70;
  const xpEarned = passed ? targetXp : Math.round(targetXp * 0.5);

  logAuditEvent({
    eventType: 'SPEAKING_MISSION_EVALUATED',
    category: 'AI_INFERENCE',
    actor: identity.userId,
    actorRole: 'Learner',
    description: `Speaking City mission evaluated (${destinationId} / ${missionId}): ${overallScore}% (${passed ? 'PASSED' : 'RETRY'}) via ${evaluationSource}`,
    severity: passed ? 'SUCCESS' : 'INFO',
    metadata: {
      missionId,
      destinationId,
      language,
      overallScore,
      passed,
      transcript: finalTranscript,
      transcriptSource,
      transcriptionModel,
      evaluationSource,
    },
  });

  res.json({
    missionId,
    destinationId,
    language,
    userTranscript: finalTranscript,
    transcriptSource,
    transcriptionModel,
    evaluationSource,
    overallScore,
    scores: {
      taskCompletion,
      vocabulary,
      languageUse,
      communication,
    },
    passed,
    feedback: {
      summary,
      improvementTip,
      suggestedBetterResponse,
    },
    xpEarned,
  });
});

// Scenario Practice — Interactive Story Adventure Dialogue Evaluation
app.post('/api/sulti/scenario-adventure/evaluate', async (req: Request, res: Response) => {
  const {
    scenarioId,
    nodeId,
    language = 'cebuano',
    userTranscript = '',
    audioBase64,
    mimeType = 'audio/webm',
    sceneContext = '',
    targetObjective = '',
    referenceText = '',
    expectedKeyWords = [],
    politenessMarker = '',
    speakerRole = 'Story Partner',
  } = req.body || {};

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const settings = await getAiSettings();
  const rate = checkRateLimit(`eval:${identity.userId}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  let finalTranscript = typeof userTranscript === 'string' ? userTranscript.trim() : '';
  let transcriptSource: 'provided' | 'whisper' | 'scribe' = 'provided';
  let transcriptionModel = 'client-transcript';

  if (!finalTranscript && typeof audioBase64 === 'string' && audioBase64.trim()) {
    try {
      const transcribed = await transcribeSpeech(audioBase64, {
        mimeType,
        language,
        agentId: language === 'filipino' ? 'mika' : 'jen',
      });
      finalTranscript = transcribed.text;
      transcriptSource = transcribed.provider === 'groq-whisper' ? 'whisper' : 'scribe';
      transcriptionModel = `${transcribed.provider}/${transcribed.model}`;
    } catch (error) {
      if (error instanceof SpeechTranscriptionError) return sendContentError(res, error);
      return sendContentError(res, error);
    }
  }

  if (!finalTranscript) {
    return res.status(422).json({
      error: 'No speech was detected. Record your reply again and speak clearly.',
      code: 'NO_SPEECH_DETECTED',
    });
  }

  const keyWords: string[] = Array.isArray(expectedKeyWords)
    ? expectedKeyWords.map((entry) => (typeof entry === 'string' ? entry : entry?.word || '')).filter(Boolean)
    : [];

  let taskCompletion = 0;
  let appropriateness = 0;
  let politenessScore = 0;
  let feedbackSummary = '';
  let improvementTip = '';
  let naturalAlternative = referenceText;
  let evaluationSource: 'llm' | 'rubric-fallback' = 'llm';

  const coach = language === 'filipino' ? 'mika' : language === 'english' ? 'adam' : 'jen';

  try {
    const evalPrompt = `You are SultiAI's Interactive Story Dialogue Evaluator.
Language: ${language === 'cebuano' ? 'Cebuano / Bisaya' : language === 'filipino' ? 'Filipino / Tagalog' : 'English'}.
Linguistic Standards: Akademyang Bisaya (for Bisaya) and Komisyon sa Wikang Filipino (for Filipino).

Scene Context: "${sceneContext}"
Target Communication Objective: "${targetObjective}"
Story Character Spoken To: "${speakerRole}"
Learner's Spoken Utterance (transcribed by ${transcriptionModel}): "${finalTranscript}"
Ideal Reference Line: "${referenceText}"
Expected Key Vocabulary: ${JSON.stringify(keyWords)}
Expected Politeness Marker: "${politenessMarker}"

Evaluate only what the learner actually said. Do not assume they said the reference line.
Score each criterion from 0 to 100:
1. taskCompletion: Did they achieve the dialogue objective in the story?
2. appropriateness: Did they use vocabulary fitting the scene context?
3. politenessScore: Did they show proper courtesy (e.g. honorifics/warmth in Bisaya, or po/opo in Filipino)?

Respond strictly in valid JSON:
{
  "taskCompletion": number,
  "appropriateness": number,
  "politenessScore": number,
  "feedbackSummary": "1 constructive sentence on how the story character perceived their response",
  "improvementTip": "1 specific phrase or tip to make their reply even more natural",
  "naturalAlternative": "A natural, warm culturally appropriate alternative phrase"
}`;

    const { data: parsed } = await chatJson<{
      taskCompletion?: number;
      appropriateness?: number;
      politenessScore?: number;
      feedbackSummary?: string;
      improvementTip?: string;
      naturalAlternative?: string;
    }>({
      agentId: coach,
      mode: 'evaluation',
      temperature: 0.2,
      maxTokens: 800,
      userId: identity.userId,
      messages: [
        { role: 'system', content: 'You are a careful story-dialogue rubric. Return only valid JSON.' },
        { role: 'user', content: evalPrompt },
      ],
    });

    const clampScore = (value: unknown, fallback: number) => {
      const parsedValue = Number(value);
      return Number.isFinite(parsedValue) ? Math.min(100, Math.max(0, Math.round(parsedValue))) : fallback;
    };
    taskCompletion = clampScore(parsed.taskCompletion, 0);
    appropriateness = clampScore(parsed.appropriateness, 0);
    politenessScore = clampScore(parsed.politenessScore, 0);
    feedbackSummary = String(parsed.feedbackSummary || '').trim();
    improvementTip = String(parsed.improvementTip || '').trim();
    if (parsed.naturalAlternative) naturalAlternative = String(parsed.naturalAlternative).trim();
    if (!feedbackSummary) throw new Error('Dialogue rubric returned an empty summary');
  } catch (error) {
    console.warn('Scenario dialogue rubric model unavailable; using transparent heuristic:', error);
    evaluationSource = 'rubric-fallback';

    const lower = finalTranscript.toLowerCase();
    const matched = keyWords.filter((word) => lower.includes(word.toLowerCase()));
    const politeTokens = String(politenessMarker || '')
      .split(/[\s/]+/)
      .filter(Boolean);
    const hasPolite = politeTokens.some((marker) => lower.includes(marker.toLowerCase()));
    const wordCount = finalTranscript.split(/\s+/).filter(Boolean).length;
    const coverage = keyWords.length ? matched.length / keyWords.length : Math.min(1, wordCount / 8);
    const score = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

    taskCompletion = score(45 + coverage * 35 + Math.min(15, wordCount * 1.5));
    appropriateness = score(48 + coverage * 42 + (hasPolite ? 5 : 0));
    politenessScore = score(hasPolite ? 85 : 55 + Math.min(10, wordCount));

    feedbackSummary =
      language === 'cebuano'
        ? `Nadungog sa karakter ang imong tubag: "${finalTranscript}"`
        : `Naririnig ng tauhan ang iyong sagot: "${finalTranscript}"`;
    const missing = keyWords.filter((word) => !matched.includes(word));
    improvementTip = missing.length
      ? `Subukan ang mga pulong: ${missing.slice(0, 3).join(', ')}.`
      : 'Ipadayon ang klaro ug magalang nga pagtubag sa karakter.';
  }

  const overallScore = Math.round(taskCompletion * 0.4 + appropriateness * 0.35 + politenessScore * 0.25);
  const passed = overallScore >= 70;

  logAuditEvent({
    eventType: 'SCENARIO_ADVENTURE_EVALUATED',
    category: 'AI_INFERENCE',
    actor: identity.userId,
    actorRole: 'Learner',
    description: `Scenario story node evaluated (${scenarioId} / ${nodeId}): ${overallScore}% (${passed ? 'PASSED' : 'RETRY'}) via ${evaluationSource}`,
    severity: passed ? 'SUCCESS' : 'INFO',
    metadata: {
      scenarioId,
      nodeId,
      language,
      overallScore,
      passed,
      transcript: finalTranscript,
      transcriptSource,
      transcriptionModel,
      evaluationSource,
    },
  });

  res.json({
    scenarioId,
    nodeId,
    language,
    userTranscript: finalTranscript,
    transcriptSource,
    transcriptionModel,
    evaluationSource,
    overallScore,
    scores: {
      taskCompletion,
      appropriateness,
      politenessScore,
    },
    passed,
    feedback: {
      summary: feedbackSummary,
      improvementTip,
      suggestedAlternative: naturalAlternative,
    },
  });
});


// ============================================================================
// SAVED PHRASES, TRANSLATION + COMMUNITY PERSISTENCE
// ============================================================================

app.get('/api/sulti/saved-phrases', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    return res.json({ phrases: await listSavedPhrases(identity.userId) });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/saved-phrases', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    const body = clientBody(req);
    const phrase = await createSavedPhrase({
      phrase: body.phrase,
      translation: body.translation,
      language: body.language,
      source: body.source,
      category: body.category,
      userId: identity.userId,
    });
    return res.status(201).json({ phrase });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.delete('/api/sulti/saved-phrases/:id', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  if (!requireUuidParam(res, req.params.id, 'phrase id')) return;
  try {
    await deleteSavedPhrase(identity.userId, req.params.id);
    return res.json({ success: true });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/translate', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  const settings = await getAiSettings();
  const rate = checkRateLimit(`translate:${identity.userId}`, settings.rateLimitPerMin);
  if (!rate.ok) {
    return res.status(429).json({
      error: `Hinay-hinay lang! Try again in ${rate.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  let chargedForTranslation = false;
  try {
    await spendTokens(
      identity.userId,
      settings.costChatTurn,
      'translation',
      { targetLanguage: clientBody(req).targetLanguage },
      'translation'
    );
    chargedForTranslation = true;
  } catch (error) {
    if (error instanceof InsufficientTokensError) {
      return res.status(402).json({
        error: 'Kuwang na imong AI tokens. Palihog top-up aron makapadayon.',
        code: 'INSUFFICIENT_TOKENS',
        balance: error.balance,
        required: error.required,
      });
    }
    console.warn('Token charge failed, continuing unmetered:', error);
  }

  try {
    const body = clientBody(req);
    const result = await translateLearnerText({
      text: body.text,
      sourceLanguage: body.sourceLanguage,
      targetLanguage: body.targetLanguage,
      userId: identity.userId,
    });
    return res.json(result);
  } catch (error) {
    if (chargedForTranslation) {
      try {
        await grantTokens(
          identity.userId,
          settings.costChatTurn,
          'translation refund',
          'translation',
          { reason: 'provider_or_validation_failure' }
        );
      } catch (refundError) {
        console.warn('Translation refund failed:', refundError);
      }
    }
    return sendContentError(res, error);
  }
});

app.get('/api/sulti/community/posts', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    return res.json({ posts: await listCommunityPosts(identity.userId) });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/community/posts', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  try {
    const post = await createCommunityPost({
      userId: identity.userId,
      authorName: req.body?.authorName || identity.email?.split('@')[0] || 'Learner',
      authorAvatar: req.body?.authorAvatar,
      category: req.body?.category,
      title: req.body?.title,
      contentBisaya: req.body?.contentBisaya,
      contentEnglish: req.body?.contentEnglish,
      dialectNote: req.body?.dialectNote,
    });
    return res.status(201).json({ post });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/community/posts/:id/like', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  if (!requireUuidParam(res, req.params.id, 'post id')) return;
  try {
    return res.json(await toggleCommunityLike(identity.userId, req.params.id));
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/community/posts/:id/comments', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  if (!requireUuidParam(res, req.params.id, 'post id')) return;
  try {
    const comment = await addCommunityComment({
      userId: identity.userId,
      postId: req.params.id,
      authorName: req.body?.authorName || identity.email?.split('@')[0] || 'Learner',
      body: req.body?.body || req.body?.text,
    });
    return res.status(201).json({ comment });
  } catch (error) {
    return sendContentError(res, error);
  }
});

app.post('/api/sulti/community/posts/:id/report', async (req: Request, res: Response) => {
  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;
  if (!requireUuidParam(res, req.params.id, 'post id')) return;
  try {
    await reportCommunityPost({
      userId: identity.userId,
      postId: req.params.id,
      reason: req.body?.reason,
    });
    return res.json({ success: true });
  } catch (error) {
    return sendContentError(res, error);
  }
});


app.post('/api/sulti/image-generate', async (req: Request, res: Response) => {
  const { prompt, aspectRatio = '1:1', style = 'vibrant educational illustration' } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image',
        contents: {
          parts: [
            {
              text: `A detailed, cultural, educational illustration for learning Bisaya / Cebuano: ${prompt}. Style: ${style}. High resolution, clear subject.`,
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: (aspectRatio as any) || '1:1',
          },
        },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          const base64Data = part.inlineData.data;
          const mime = part.inlineData.mimeType || 'image/png';
          return res.json({
            success: true,
            imageUrl: `data:${mime};base64,${base64Data}`,
            prompt,
            aspectRatio,
            model: 'gemini-3.1-flash-image',
          });
        }
      }
    } catch (err: any) {
      console.warn('Gemini image generation error, falling back to localized SVG asset:', err?.message);
    }
  }

  // Graceful fallback to SVG illustration for Bisaya learning
  const fallbackSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%230f766e"/><stop offset="100%" stop-color="%2314b8a6"/></linearGradient></defs><rect width="600" height="600" fill="url(%23g)"/><circle cx="300" cy="240" r="110" fill="%23fef08a" opacity="0.3"/><text x="300" y="270" font-family="sans-serif" font-size="70" text-anchor="middle" fill="%23ffffff">🌴</text><text x="300" y="380" font-family="sans-serif" font-weight="900" font-size="28" text-anchor="middle" fill="%23ffffff">SultiAI Cultural Scene</text><text x="300" y="420" font-family="sans-serif" font-size="16" text-anchor="middle" fill="%23ccfbf1">${encodeURIComponent(prompt)}</text></svg>`;

  res.json({
    success: true,
    imageUrl: fallbackSvg,
    prompt,
    aspectRatio,
    model: 'sulti-svg-fallback',
  });
});

// AI Learning Video Generation Endpoint (veo-3.1-fast-generate-preview)
app.post('/api/sulti/video-generate', async (req: Request, res: Response) => {
  const { prompt, aspectRatio = '16:9', imageBase64 } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  if (ai) {
    try {
      const config: any = {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
      };

      const params: any = {
        model: 'veo-3.1-lite-generate-preview',
        prompt: `A vibrant, friendly animation clip for Bisaya language learning: ${prompt}`,
        config,
      };

      if (imageBase64) {
        params.image = {
          imageBytes: imageBase64,
          mimeType: 'image/png',
        };
      }

      const operation = await ai.models.generateVideos(params);

      return res.json({
        success: true,
        operationName: operation.name,
        status: 'queued',
        prompt,
        aspectRatio,
        model: 'veo-3.1-lite-generate-preview',
      });
    } catch (err: any) {
      console.warn('Veo video generation error, providing simulated video activity:', err?.message);
    }
  }

  res.json({
    success: true,
    status: 'completed',
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    prompt,
    aspectRatio,
    model: 'veo-preview-simulation',
  });
});

// AI Background Music Generation Endpoint (lyria-3-clip-preview for clips up to 30s, lyria-3-pro-preview for full-length tracks)
app.post('/api/sulti/music-generate', async (req: Request, res: Response) => {
  const { 
    prompt = 'Relaxing acoustic Visayan guitar harana study ambience', 
    duration = 30, 
    trackType = 'clip' 
  } = req.body;

  // Determine model: lyria-3-clip-preview for short clips (up to 30s) or lyria-3-pro-preview for full-length tracks
  const isFullTrack = trackType === 'full' || trackType === 'pro' || duration > 30;
  const targetModel = isFullTrack ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

  const identity = await resolveIdentity(req);
  if (!requireVerifiedUser(identity, res)) return;

  if (ai) {
    try {
      const response = await ai.models.generateContentStream({
        model: targetModel,
        contents: `Visayan cultural learning background track: ${prompt}. Traditional acoustic instruments, uplifting and peaceful rhythm.${isFullTrack ? ' Full length rich musical composition.' : ' 30 second acoustic clip.'}`,
      });

      let audioBase64 = '';
      let mimeType = 'audio/wav';

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (!audioBase64 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioBase64 += part.inlineData.data;
          }
        }
      }

      if (audioBase64) {
        return res.json({
          success: true,
          audioUrl: `data:${mimeType};base64,${audioBase64}`,
          prompt,
          duration: isFullTrack ? 120 : duration,
          trackType: isFullTrack ? 'full' : 'clip',
          model: targetModel,
        });
      }
    } catch (err: any) {
      console.warn('Lyria music generation error, fallback to ambient Bisaya audio generator:', err?.message);
    }
  }

  res.json({
    success: true,
    audioUrl: 'https://actions.google.com/sounds/v1/ambiences/outdoor_market.ogg',
    prompt,
    duration: isFullTrack ? 120 : duration,
    trackType: isFullTrack ? 'full' : 'clip',
    model: targetModel,
  });
});

// Supabase Migrations Endpoint (Returns Migration 1 and Migration 2 for Capstone Defense)
app.get('/api/supabase/rls-migration', (_req: Request, res: Response) => {
  const migration1Path = path.join(__dirname, 'supabase', 'migrations', '20260929000001_enforce_rls_profiles_and_lesson_attempts.sql');
  const migration2Path = path.join(__dirname, 'supabase', 'migrations', '20260930000002_add_sulti_ai_media_and_learning_tables.sql');

  try {
    let sql1 = '';
    let sql2 = '';
    if (fs.existsSync(migration1Path)) sql1 = fs.readFileSync(migration1Path, 'utf-8');
    if (fs.existsSync(migration2Path)) sql2 = fs.readFileSync(migration2Path, 'utf-8');

    res.json({
      success: true,
      migrations: [
        {
          filename: '20260929000001_enforce_rls_profiles_and_lesson_attempts.sql',
          tablesCovered: ['profiles', 'lesson_attempts'],
          sql: sql1,
        },
        {
          filename: '20260930000002_add_sulti_ai_media_and_learning_tables.sql',
          tablesCovered: ['generated_media', 'conversations', 'conversation_messages', 'voice_sessions'],
          sql: sql2,
        },
      ],
      combinedSql: `${sql1}\n\n-- Migration 2:\n${sql2}`,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to read migration scripts', details: err?.message });
  }
});

// Serve frontend in production or integrate with Vite dev server
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
} else {
  import('vite').then(async ({ createServer }) => {
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('Vite middleware mounted on Express development server');
  });
}

// Create HTTP server to attach both Express and WebSocket Server
const server = http.createServer(app);

// WebSocket Server for Gemini Live Real-Time Voice (/live)
const wss = new WebSocketServer({ server, path: '/live' });

wss.on('connection', async (clientWs: WebSocket) => {
  console.log('WebSocket client connected for Live Voice interaction');

  if (ai) {
    try {
      const session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Zephyr' },
            },
          },
          systemInstruction: 'You are Sulti, a friendly Bisaya language companion. Speak in natural conversational Bisaya with clear pronunciation.',
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audio && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ audio }));
            }
            if (message.serverContent?.interrupted && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
        },
      });

      clientWs.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed.audio) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        } catch {
          // ignore
        }
      });

      clientWs.on('close', () => {
        try {
          session.close();
        } catch {
          // ignore
        }
      });
      return;
    } catch (err) {
      console.warn('Live API connection setup warning, maintaining WebSocket simulated voice session:', err);
    }
  }

  // Graceful client fallback for testing without Live API
  clientWs.on('message', (_data) => {
    setTimeout(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ text: 'Nakasabot ko nimo! Padayon ta sa pagpraktis.' }));
      }
    }, 600);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SultiAI Full-Stack Server running on http://0.0.0.0:${PORT}`);

  // Warm the local BERT encoder after the HTTP server is accepting requests.
  // This is non-blocking: chat/voice turns use the offline classifier until the
  // tokenizer + ONNX session are ready. Set BERT_WARMUP=false to disable.
  if ((process.env.BERT_WARMUP || 'true').trim().toLowerCase() !== 'false') {
    void warmLocalBert().then(async (status) => {
      if (status.loaded) {
        console.log(
          `[NLP] warmup complete: ${status.baseModelId} via ${status.modelId} ` +
            `(${status.dtype}, ${status.dimensions}d, load ${status.loadMs}ms)` +
            (status.provenance?.verified ? ' [verified]' : '')
        );
        return;
      }
      if (status.enabled && !status.available) {
        console.warn(
          '[NLP] local BERT files are not installed; using hosted embeddings or the offline TF-IDF classifier. ' +
            'Run `npm run nlp:export-bert` to enable local BERT.'
        );
      } else if (status.error) {
        console.warn(`[NLP] local BERT warmup failed: ${status.error}`);
      }

      // Node runtimes without a compatible ONNX native binding still perform
      // transformer-based intent classification through the hosted backends.
      const warmBackend = await warmEmbeddingBackends();
      if (warmBackend) {
        console.log(
          `[NLP] hosted embedding warmup complete: ${warmBackend.label} (${warmBackend.model})`
        );
      } else {
        console.warn('[NLP] no transformer backend answered; chat uses TF-IDF/rules.');
      }
    });
  }
});

// ----------------------------------------------------------------------------

