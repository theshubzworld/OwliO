export const FLOATING_BAR_POSITIONS = [
  { id: 'top-left', label: 'Top left', align: 'left', edge: 'top' },
  { id: 'top-center', label: 'Top center', align: 'center', edge: 'top' },
  { id: 'top-right', label: 'Top right', align: 'right', edge: 'top' },
  { id: 'bottom-left', label: 'Bottom left', align: 'left', edge: 'bottom' },
  { id: 'bottom-center', label: 'Bottom center', align: 'center', edge: 'bottom' },
  { id: 'bottom-right', label: 'Bottom right', align: 'right', edge: 'bottom' },
] as const;

export type FloatingBarPosition = typeof FLOATING_BAR_POSITIONS[number]['id'];
export type FloatingBarAlign = typeof FLOATING_BAR_POSITIONS[number]['align'];
export type FloatingBarEdge = typeof FLOATING_BAR_POSITIONS[number]['edge'];
export type FloatingBarVisibility = 'always' | 'while_dictating' | 'hidden';

export const FLOATING_BAR_POSITION_IDS = FLOATING_BAR_POSITIONS.map(
  (position) => position.id
) as readonly FloatingBarPosition[];

export const DEFAULT_FLOATING_BAR_POSITION: FloatingBarPosition = 'bottom-center';

export function normalizeFloatingBarPosition(value: unknown): FloatingBarPosition {
  return FLOATING_BAR_POSITIONS.find((position) => position.id === value)?.id ?? DEFAULT_FLOATING_BAR_POSITION;
}

export function getFloatingBarPositionMeta(value: unknown) {
  return FLOATING_BAR_POSITIONS.find((position) => position.id === value) ?? FLOATING_BAR_POSITIONS[4];
}
