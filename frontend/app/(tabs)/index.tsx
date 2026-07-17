import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, DiscoverPlace, Trip } from '@/src/api';
import { colors, spacing, radius, fontSizes } from '@/src/theme';
import { haptic } from '@/src/haptics';

type FilterKey = 'all' | 'famous' | 'hidden' | 'nearby' | 'plans';

const FILTERS: { key: FilterKey; label: string; icon: string }[] = [
  { key: 'all', label: 'For you', icon: 'sparkles' },
  { key: 'famous', label: 'Famous', icon: 'star' },
  { key: 'hidden', label: 'Hidden gems', icon: 'diamond' },
  { key: 'nearby', label: 'Nearby', icon: 'locate' },
  { key: 'plans', label: 'Plans', icon: 'map' },
];

export default function DiscoverScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [items, setItems] = useState<DiscoverPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<DiscoverPlace | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listDiscover(filter);
      setItems(res.items);
    } catch (e) {
      console.log('discover err', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Discover</Text>
        <Text style={styles.title}>Where to next?</Text>
      </View>

      {/* Sticky filter row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chipsContent}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              testID={`filter-${f.key}`}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Ionicons
                name={f.icon as any}
                size={14}
                color={active ? colors.onBrandPrimary : colors.onSurface}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.brandPrimary}
          />
        }
      >
        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Nothing here yet — try another filter.</Text>
          </View>
        ) : (
          items.map((p) => <DiscoverCard key={p.id} place={p} onPress={() => setSelected(p)} />)
        )}
        <View style={{ height: spacing.xxxl }} />
      </ScrollView>

      <PlaceSheet place={selected} onClose={() => setSelected(null)} />
    </SafeAreaView>
  );
}

function DiscoverCard({
  place,
  onPress,
}: {
  place: DiscoverPlace;
  onPress: () => void;
}) {
  const isPlan = place.kind === 'plan';
  return (
    <Pressable
      testID={`discover-card-${place.id}`}
      style={styles.card}
      onPress={() => { haptic.tap(); onPress(); }}
    >
      <Image source={place.image} style={styles.cardImg} contentFit="cover" transition={200} />
      <LinearGradient
        colors={['rgba(44,43,42,0)', 'rgba(44,43,42,0.85)']}
        style={styles.cardScrim}
      />
      {isPlan ? (
        <View style={styles.cardBadgeRow}>
          <View style={[styles.badge, { backgroundColor: colors.brandPrimary }]}>
            <Ionicons name="map" size={11} color="#fff" />
            <Text style={styles.badgeText}>Plan</Text>
          </View>
        </View>
      ) : null}
      <View style={styles.cardBody}>
        <Text style={styles.cardRegion}>{place.region}</Text>
        <Text style={styles.cardTitle} numberOfLines={2}>{place.name}</Text>
        <Text style={styles.cardHook} numberOfLines={2}>{place.hook}</Text>
      </View>
    </Pressable>
  );
}

function PlaceSheet({
  place,
  onClose,
}: {
  place: DiscoverPlace | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (place) {
      api.listTrips().then(setTrips).catch(() => {});
      setError(null);
    }
  }, [place]);

  if (!place) return null;

  async function save(tripId: string | null) {
    if (!place) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveDiscover(place.id, tripId);
      haptic.success();
      onClose();
      router.push(`/trip/${res.trip_id}` as any);
    } catch (e) {
      haptic.warning();
      setError('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const isPlan = place.kind === 'plan';

  return (
    <Modal visible={!!place} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.sheetRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.sheetHeader}>
              <Image
                source={place.image}
                style={styles.sheetImg}
                contentFit="cover"
                transition={200}
              />
              <LinearGradient
                colors={['rgba(44,43,42,0)', 'rgba(44,43,42,0.85)']}
                style={styles.cardScrim}
              />
              <Pressable
                testID="sheet-close"
                style={styles.sheetClose}
                onPress={onClose}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color="#fff" />
              </Pressable>
              <View style={styles.sheetTitleWrap}>
                <View style={[styles.badge, { alignSelf: 'flex-start' }]}>
                  <Ionicons name="location" size={11} color={colors.brandPrimary} />
                  <Text style={[styles.badgeText, { color: colors.onSurface }]}>{place.region}</Text>
                </View>
                <Text style={styles.sheetTitle}>{place.name}</Text>
              </View>
            </View>

            <View style={styles.sheetBody}>
              <Text style={styles.sheetHook}>{place.hook}</Text>

              <View style={styles.metaGrid}>
                {place.distance_km != null && (
                  <View style={styles.metaBox}>
                    <Ionicons name="walk" size={16} color={colors.brandPrimary} />
                    <Text style={styles.metaBoxLabel}>Distance</Text>
                    <Text style={styles.metaBoxValue}>{place.distance_km} km</Text>
                  </View>
                )}
                {place.best_time && (
                  <View style={styles.metaBox}>
                    <Ionicons name="time" size={16} color={colors.brandPrimary} />
                    <Text style={styles.metaBoxLabel}>Best time</Text>
                    <Text style={styles.metaBoxValue}>{place.best_time}</Text>
                  </View>
                )}
                {place.entry_fee && (
                  <View style={styles.metaBox}>
                    <Ionicons name="pricetag" size={16} color={colors.brandPrimary} />
                    <Text style={styles.metaBoxLabel}>Entry</Text>
                    <Text style={styles.metaBoxValue}>{place.entry_fee}</Text>
                  </View>
                )}
                {place.rating != null && (
                  <View style={styles.metaBox}>
                    <Ionicons name="star" size={16} color={colors.warning} />
                    <Text style={styles.metaBoxLabel}>Rating</Text>
                    <Text style={styles.metaBoxValue}>{place.rating.toFixed(1)}</Text>
                  </View>
                )}
              </View>

              {isPlan && place.itinerary && (
                <>
                  <Text style={styles.sectionTitle}>{"What's in this plan"}</Text>
                  {place.itinerary.map((day: any) => (
                    <View key={day.day} style={styles.planDay}>
                      <View style={styles.planDayHeader}>
                        <View style={styles.dayPill}>
                          <Text style={styles.dayPillText}>Day {day.day}</Text>
                        </View>
                        <Text style={styles.planDayTitle}>{day.title}</Text>
                      </View>
                      {(day.items || []).map((it: any, idx: number) => (
                        <View key={idx} style={styles.planItem}>
                          <View style={styles.planItemDot} />
                          <Text style={styles.planItemText}>
                            <Text style={{ fontWeight: '700' }}>{it.time || '—'}</Text>{' '}
                            {it.title}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </>
              )}

              <View style={styles.disclaimer}>
                <Ionicons name="information-circle-outline" size={14} color={colors.muted} />
                <Text style={styles.disclaimerText}>
                  Prices, hours & distances are estimates. Verify before relying.
                </Text>
              </View>

              {error && <Text style={styles.errText}>{error}</Text>}

              <Text style={styles.sectionTitle}>
                {isPlan ? 'Save as a new trip' : 'Save to trip'}
              </Text>
              {!isPlan && trips.length > 0 && (
                <>
                  {trips.map((t) => (
                    <Pressable
                      key={t.id}
                      testID={`save-to-trip-${t.id}`}
                      style={styles.tripPickRow}
                      disabled={saving}
                      onPress={() => save(t.id)}
                    >
                      <View style={styles.tripPickIcon}>
                        <Ionicons name="airplane" size={16} color={colors.brandPrimary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tripPickName}>{t.name}</Text>
                        <Text style={styles.tripPickDest}>{t.destination}</Text>
                      </View>
                      <Ionicons name="add-circle" size={22} color={colors.brandPrimary} />
                    </Pressable>
                  ))}
                </>
              )}
              <Pressable
                testID="save-to-new-trip"
                style={[styles.primaryBtn, saving && { opacity: 0.5 }]}
                disabled={saving}
                onPress={() => save(null)}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onBrandPrimary} />
                ) : (
                  <>
                    <Ionicons name="add" size={18} color={colors.onBrandPrimary} />
                    <Text style={styles.primaryBtnText}>
                      {isPlan ? 'Use this plan (create trip)' : 'Save to new trip'}
                    </Text>
                  </>
                )}
              </Pressable>
              <View style={{ height: spacing.xxxl }} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  eyebrow: { fontSize: fontSizes.sm, color: colors.muted, marginBottom: 2 },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.5 },
  headerCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
  },
  headerCtaText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.base },

  chipsRow: { maxHeight: 56, marginTop: spacing.sm, marginBottom: spacing.sm },
  chipsContent: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.sm },
  chip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.onSurface, borderColor: colors.onSurface },
  chipText: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '600' },
  chipTextActive: { color: colors.onSurfaceInverse },

  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  empty: { paddingVertical: 80, alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: fontSizes.base },

  card: {
    height: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    backgroundColor: colors.surfaceTertiary,
  },
  cardImg: { ...StyleSheet.absoluteFillObject },
  cardScrim: { ...StyleSheet.absoluteFillObject },
  cardBadgeRow: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFFEE',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badgeText: { color: '#fff', fontSize: fontSizes.sm, fontWeight: '700' },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFFEE',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  ratingText: { color: colors.onSurface, fontWeight: '700', fontSize: fontSizes.sm },

  cardBody: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.xl },
  cardRegion: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: fontSizes.sm,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  cardTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: spacing.xs,
  },
  cardHook: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: fontSizes.base,
    lineHeight: 20,
  },
  cardMetaRow: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardMetaText: { color: '#fff', fontSize: fontSizes.sm, fontWeight: '600' },

  // Sheet
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  sheetHeader: { height: 240, backgroundColor: colors.surfaceTertiary },
  sheetImg: { ...StyleSheet.absoluteFillObject },
  sheetClose: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitleWrap: { position: 'absolute', bottom: spacing.lg, left: spacing.lg, right: spacing.lg },
  sheetTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: spacing.sm,
  },
  sheetBody: { padding: spacing.lg },
  sheetHook: {
    fontSize: fontSizes.lg,
    color: colors.onSurface,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  metaBox: {
    width: '48%',
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  metaBoxLabel: { fontSize: 11, color: colors.muted, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  metaBoxValue: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '700', marginTop: 2 },

  sectionTitle: {
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.onSurface,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  planDay: { marginBottom: spacing.lg },
  planDayHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  dayPill: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  dayPillText: { color: colors.onBrandPrimary, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  planDayTitle: { flex: 1, fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface },
  planItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    paddingLeft: spacing.sm,
  },
  planItemDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.brandPrimary },
  planItemText: { flex: 1, fontSize: fontSizes.base, color: colors.onSurfaceTertiary },

  disclaimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm + 2,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  disclaimerText: { flex: 1, fontSize: fontSizes.sm, color: colors.onSurfaceTertiary },

  errText: { color: colors.error, fontSize: fontSizes.base, marginBottom: spacing.sm },

  tripPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  tripPickIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripPickName: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '700' },
  tripPickDest: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },

  primaryBtn: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.pill,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.lg },
});
