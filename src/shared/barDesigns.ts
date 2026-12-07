export type BarCategory = 'characters' | 'listening' | 'minimal';

export const BAR_CATEGORIES: ReadonlyArray<{ id: 'all' | BarCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'characters', label: 'Characters' },
  { id: 'listening', label: 'Listening' },
  { id: 'minimal', label: 'Minimal' },
] as const;

export const BAR_DESIGNS = [
  // Original Characters & Cozy Companions
  { id: 'owl', name: 'Owlio owl', category: 'characters' as BarCategory, description: 'Your original little companion.' },
  { id: 'studio_owl', name: 'Studio Owlio', category: 'listening' as BarCategory, description: 'Owlio wearing glowing studio headphones.' },
  { id: 'fennec', name: 'Fennec fox', category: 'listening' as BarCategory, description: 'Big ears perk wide open the moment you speak.' },
  { id: 'bunny', name: 'Listening bunny', category: 'listening' as BarCategory, description: 'Soft lop ears spring upright when dictating.' },
  { id: 'parrot', name: 'Echo parakeet', category: 'listening' as BarCategory, description: 'Attentive little bird with a curious head-tilt.' },
  { id: 'cat', name: 'Sleepy cat', category: 'characters' as BarCategory, description: 'Curled up at rest, all ears when you speak.' },
  { id: 'cloud', name: 'Little cloud', category: 'characters' as BarCategory, description: 'A soft cloud with a gentle listening bounce.' },
  { id: 'robot', name: 'Friendly robot', category: 'characters' as BarCategory, description: 'A tiny face that reacts to your voice.' },
  { id: 'firefly', name: 'Firefly', category: 'characters' as BarCategory, description: 'A little light that wakes when you dictate.' },
  { id: 'pebble', name: 'Glowing pebble', category: 'characters' as BarCategory, description: 'A smooth pebble with a voice-responsive glow.' },

  // Listening Audio & Acoustic Icons
  { id: 'headphones', name: 'Headphone buddy', category: 'listening' as BarCategory, description: 'Studio headphones with live voice bars inside.' },
  { id: 'mic', name: 'Vintage studio mic', category: 'listening' as BarCategory, description: 'Classic broadcast mic glowing with sound waves.' },
  { id: 'vinyl', name: 'Mini vinyl deck', category: 'listening' as BarCategory, description: 'Tonearm drops & spins the record as you speak.' },
  { id: 'radar', name: 'Acoustic dish', category: 'listening' as BarCategory, description: 'Mini sound receiver locking onto your voice.' },
  { id: 'shell', name: 'Listening shell', category: 'listening' as BarCategory, description: 'Pastel sea-shell humming with acoustic ripples.' },
  { id: 'ripple', name: 'Voice ripple', category: 'listening' as BarCategory, description: 'Clean sound core with concentric voice waves.' },

  // Minimal & Sleek Audio Indicators
  { id: 'sound_capsule', name: 'Sound capsule', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Slim obsidian capsule that wakes into 5 crisp voice bars.' },
  { id: 'sonic_dots', name: 'Sonic dots', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Five luminous dots rippling smoothly to your voice.' },
  { id: 'liquid_wave', name: 'Liquid ribbon', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Continuous hairline waveform curving organically on voice.' },
  { id: 'prism_spectrum', name: 'Prism spectrum', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Seven fine violet-to-cyan studio equalizer bars.' },
  { id: 'pulse_core', name: 'Pulse lens', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Compact hardware mic lens with breathing acoustic rings.' },
  { id: 'stealth_bar', name: 'Stealth bar', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Subtle dock hairline that opens into crisp stereo bars.' },
  { id: 'studio_vu', name: 'Studio VU', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Hardware-inspired segmented LED audio level meter.' },
  { id: 'halo_orbit', name: 'Halo dial', category: 'minimal' as BarCategory, isCompactBar: true, description: 'Minimal circular dial with orbiting thinking arc.' },
  { id: 'waveform', name: 'Mini waveform', category: 'minimal' as BarCategory, description: 'Clean sound waves, without a character.' },
] as const;

export type BarDesign = typeof BAR_DESIGNS[number]['id'];
export type BarState = 'idle' | 'starting' | 'listening' | 'processing' | 'pasted' | 'error';

export function normalizeBarDesign(value: unknown): BarDesign {
  return BAR_DESIGNS.find(design => design.id === value)?.id ?? 'owl';
}

export function isCompactBarDesign(value: unknown): boolean {
  const found = BAR_DESIGNS.find(design => design.id === value);
  return Boolean(found && 'isCompactBar' in found && found.isCompactBar);
}
