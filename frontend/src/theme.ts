// Design tokens — Apple-grade restraint palette
export const colors = {
  // Backgrounds
  surface: '#FAF8F5',
  surfaceSecondary: '#FFFFFF',
  surfaceTertiary: '#F2EEE8',
  surfaceInverse: '#1C1917',
  // Text
  onSurface: '#1C1917',
  onSurfaceSecondary: '#6B6560',
  onSurfaceTertiary: '#6B6560',
  onSurfaceInverse: '#FAF8F5',
  muted: '#9C958E',
  // Accent (PRIMARY ACTIONS ONLY)
  brand: '#C15F3C',
  brandPrimary: '#C15F3C',
  brandPressed: '#A54E2E',
  onBrandPrimary: '#FFFFFF',
  brandSecondary: '#3F8A5C',
  onBrandSecondary: '#FFFFFF',
  brandTertiary: '#F5E3DA', // muted terracotta tint for icon backgrounds
  onBrandTertiary: '#C15F3C',
  // Semantic
  success: '#3F8A5C',
  warning: '#C9862E',
  error: '#C0392B',
  info: '#6B6560',
  // Structural
  border: '#EAE6E1',
  borderStrong: '#D8D2CB',
  divider: '#EAE6E1',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 6,
  md: 12,        // buttons
  lg: 16,        // cards
  xl: 20,
  sheet: 24,     // bottom sheets
  pill: 999,
};

export const shadow = {
  soft: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
} as const;

export const fontSizes = {
  caption: 13,
  subhead: 15,
  body: 17,
  heading: 22,
  title: 28,
  display: 34,
  numericHero: 40,
  // legacy aliases used in earlier screens
  sm: 13,
  base: 15,
  lg: 17,
  xl: 22,
  xxl: 28,
  xxxl: 34,
};

// Category colors for pins & itinerary items — kept for map/itinerary category glyphs.
// These are NEVER used for primary actions (accent stays terracotta).
export const categoryMeta: Record<
  string,
  { color: string; bg: string; icon: string; label: string }
> = {
  hotel: { color: '#2E7D32', bg: '#E4F0E5', icon: 'bed', label: 'Hotel' },
  attraction: { color: '#1565C0', bg: '#E1EAF5', icon: 'camera', label: 'Attraction' },
  restaurant: { color: '#F9A825', bg: '#FCEFD1', icon: 'restaurant', label: 'Restaurant' },
  fuel: { color: '#C62828', bg: '#F5DDDC', icon: 'car', label: 'Fuel' },
  medical: { color: '#6A1B9A', bg: '#EADDF2', icon: 'medkit', label: 'Medical' },
  shopping: { color: '#EF6C00', bg: '#FCE4D0', icon: 'bag-handle', label: 'Shopping' },
  transport: { color: '#4A4846', bg: '#F0EFEA', icon: 'airplane', label: 'Transport' },
  activity: { color: '#C15F3C', bg: '#F5E3DA', icon: 'sparkles', label: 'Activity' },
};

export const expenseCategoryMeta: Record<
  string,
  { color: string; bg: string; icon: string; label: string }
> = {
  food: { color: '#F9A825', bg: '#FCEFD1', icon: 'restaurant', label: 'Food' },
  transport: { color: '#4A4846', bg: '#F0EFEA', icon: 'car', label: 'Transport' },
  hotel: { color: '#2E7D32', bg: '#E4F0E5', icon: 'bed', label: 'Hotel' },
  shopping: { color: '#EF6C00', bg: '#FCE4D0', icon: 'bag-handle', label: 'Shopping' },
  activity: { color: '#C15F3C', bg: '#F5E3DA', icon: 'sparkles', label: 'Activity' },
  other: { color: '#6B6560', bg: '#F2EEE8', icon: 'ellipsis-horizontal', label: 'Other' },
};

export function formatCurrency(amount: number, currency: string = 'INR') {
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency + ' ';
  const abs = Math.abs(amount);
  const formatted = abs >= 1000
    ? abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })
    : abs.toFixed(0);
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}
