export const colors = {
  surface: '#F9F8F6',
  onSurface: '#2C2B2A',
  surfaceSecondary: '#FFFFFF',
  onSurfaceSecondary: '#2C2B2A',
  surfaceTertiary: '#F0EFEA',
  onSurfaceTertiary: '#4A4846',
  surfaceInverse: '#2C2B2A',
  onSurfaceInverse: '#F9F8F6',
  brand: '#D47A6A',
  brandPrimary: '#D47A6A',
  onBrandPrimary: '#FFFFFF',
  brandSecondary: '#7C9082',
  onBrandSecondary: '#FFFFFF',
  brandTertiary: '#F2E2DF',
  onBrandTertiary: '#D47A6A',
  success: '#7C9082',
  warning: '#E8B05C',
  error: '#C25953',
  info: '#4A4846',
  border: '#E5E3DD',
  borderStrong: '#D1CEC7',
  divider: '#E5E3DD',
  muted: '#8C8A85',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

export const fontSizes = {
  sm: 12,
  base: 14,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

// Category colors for pins & itinerary items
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
  activity: { color: '#D47A6A', bg: '#F2E2DF', icon: 'sparkles', label: 'Activity' },
};

export const expenseCategoryMeta: Record<
  string,
  { color: string; bg: string; icon: string; label: string }
> = {
  food: { color: '#F9A825', bg: '#FCEFD1', icon: 'restaurant', label: 'Food' },
  transport: { color: '#4A4846', bg: '#F0EFEA', icon: 'car', label: 'Transport' },
  hotel: { color: '#2E7D32', bg: '#E4F0E5', icon: 'bed', label: 'Hotel' },
  shopping: { color: '#EF6C00', bg: '#FCE4D0', icon: 'bag-handle', label: 'Shopping' },
  activity: { color: '#D47A6A', bg: '#F2E2DF', icon: 'sparkles', label: 'Activity' },
  other: { color: '#8C8A85', bg: '#F0EFEA', icon: 'ellipsis-horizontal', label: 'Other' },
};

export function formatCurrency(amount: number, currency: string = 'INR') {
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency + ' ';
  const abs = Math.abs(amount);
  const formatted = abs >= 1000
    ? abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })
    : abs.toFixed(0);
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}
