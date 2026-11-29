const builtins = new Set(['tiny', 'base', 'small', 'medium', 'large-v3', 'turbo', 'bodhan-flex', 'bark-pro']);
const repoPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;
const tokenPattern = /^hf_[A-Za-z0-9]+$/;

export const GROQ_SPEECH_MODELS = [
  { id: 'whisper-large-v3-turbo', label: 'Whisper Large v3 Turbo · Faster' },
  { id: 'whisper-large-v3', label: 'Whisper Large v3 · Higher accuracy' },
] as const;
export type GroqSpeechModel = typeof GROQ_SPEECH_MODELS[number]['id'];
export const DEFAULT_GROQ_SPEECH_MODEL: GroqSpeechModel = 'whisper-large-v3-turbo';

export function groqSpeechModelLabel(model?: string): string {
  return model === 'whisper-large-v3' ? 'Whisper Large v3' : 'Whisper Large v3 Turbo';
}

export const OPENAI_SPEECH_MODELS = [
  { id: 'gpt-4o-mini-transcribe', label: 'GPT-4o Mini Transcribe · Fast' },
  { id: 'gpt-4o-transcribe', label: 'GPT-4o Transcribe · Accurate' },
  { id: 'whisper-1', label: 'Whisper-1 · Classic' },
] as const;
export type OpenAiSpeechModel = typeof OPENAI_SPEECH_MODELS[number]['id'];
export const DEFAULT_OPENAI_SPEECH_MODEL: OpenAiSpeechModel = 'gpt-4o-mini-transcribe';

export function openAiSpeechModelLabel(model?: string): string {
  if (model === 'gpt-4o-transcribe') return 'GPT-4o Transcribe';
  if (model === 'whisper-1') return 'Whisper-1';
  return 'GPT-4o Mini Transcribe';
}

export const OPENAI_WRITING_MODELS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna · Ultra-fast & low cost (recommended)' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra · Flagship polish & reasoning' },
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna · High-volume efficiency' },
  { id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini · Fast & balanced' },
  { id: 'gpt-5.4-nano', label: 'GPT-5.4 Nano · Ultra-low cost' },
  { id: 'gpt-5.4', label: 'GPT-5.4 · High capability' },
  { id: 'gpt-5-mini', label: 'GPT-5 Mini · Fast reasoning' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini · Classic fast' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini · Legacy balanced' },
] as const;
export type OpenAiWritingModel = typeof OPENAI_WRITING_MODELS[number]['id'];
export const DEFAULT_OPENAI_WRITING_MODEL: OpenAiWritingModel = 'gpt-6-luna';

export function openAiWritingModelLabel(model?: string): string {
  return OPENAI_WRITING_MODELS.find(item => item.id === model)?.id || DEFAULT_OPENAI_WRITING_MODEL;
}

export const GEMINI_WRITING_MODELS = [
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite · Ultra-fast (recommended)' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash · Fast & balanced' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro · Highest accuracy' },
  { id: 'gemini-3.1-flash-lite-preview', label: 'Gemini 3.1 Flash-Lite · Latest preview' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash · Latest preview' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash · Classic fast' },
] as const;
export type GeminiWritingModel = typeof GEMINI_WRITING_MODELS[number]['id'];
export const DEFAULT_GEMINI_WRITING_MODEL: GeminiWritingModel = 'gemini-2.5-flash-lite';

export function huggingFaceToken(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > 512) throw new Error('Enter a Hugging Face read token beginning with hf_.');
  const token = value.trim();
  if (!token) return undefined;
  if (!tokenPattern.test(token)) throw new Error('Enter a Hugging Face read token beginning with hf_.');
  return token;
}

export function speechModelLabel(model: string): string {
  if(model==='bark-pro'||model.toLowerCase()==='hf:conwayresearch/underdog-bark-3.0-pro')return 'Underdog Bark 3.0 Pro';
  if(model==='bodhan-flex')return 'Bodhan Flex';
  return model.replace(/^hf:/,'');
}

export function huggingFaceRepository(value: unknown): string {
  if (typeof value !== 'string' || value.length > 300) throw new Error('Enter a Hugging Face model URL or owner/model name.');
  let repo = value.trim();
  if (repo.includes('://')) {
    const url = new URL(repo);
    if (url.protocol !== 'https:' || url.host !== 'huggingface.co' || url.username || url.password || url.search || url.hash) throw new Error('Use an HTTPS model URL on huggingface.co without a query or credentials.');
    repo = url.pathname.replace(/^\/+|\/+$/g, '').replace(/\/tree\/main$/, '');
  }
  if (!repoPattern.test(repo) || repo.includes('..') || ['datasets', 'spaces'].includes(repo.split('/')[0])) throw new Error('Enter a model repository, for example https://huggingface.co/Trelis/whisper-hinglish-preview.');
  return repo;
}

export function speechModelId(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Choose a supported speech model.');
  if (builtins.has(value)) return value;
  if (value.startsWith('hf:') && huggingFaceRepository(value.slice(3)) === value.slice(3)) return value;
  throw new Error('Choose a supported, downloaded speech model.');
}
