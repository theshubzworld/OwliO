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
