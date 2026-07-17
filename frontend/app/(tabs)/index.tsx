import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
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
import { colors, spacing, radius, fontSizes, shadow } from '@/src/theme';
import { haptic } from '@/src/haptics';

type FilterKey = 'all' | 'famous' | 'hidden' | 'nearby' | 'plans';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'For you' },
  { key: 'famous', label: 'Famous' },
  { key: 'hidden', label: 'Hidden gems' },
  { key: 'nearby', label: 'Nearby' },
  { key: 'plans', label: 'Plans' },
];

// Cards are sized so ~1.5 fit on a standard 390pt-wide iPhone
// (image 260 + info 100 = 360pt total). Combined with 12pt gap that
// gives one full card + ~150pt of next card visible.
const CARD_HEIGHT = 360;
const CARD_IMG = 260;

export default function DiscoverScreen() {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [items, setItems] = useState<DiscoverPlace[]>([]);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<DiscoverPlace | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listDiscover(filter);
      setItems(res.items);
      setStatus('ok');
    } catch (e) {
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    setStatus('loading');
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Discover</Text>
        <Text style={styles.title}>Where to next?</Text>
      </View>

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
              onPress={() => { haptic.tap(); setFilter(f.key); }}
              hitSlop={8}
            >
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
        {status === 'loading' && <Skeletons />}

        {status === 'error' && (
          <View style={styles.errorBox} testID="discover-error">
            <Ionicons name="cloud-offline-outline" size={32} color={colors.muted} />
            <Text style={styles.errorTitle}>{"Couldn't load Discover"}</Text>
            <Text style={styles.errorSub}>Check your connection and try again.</Text>
            <Pressable
              testID="discover-retry"
              style={styles.retryBtn}
              onPress={() => { setStatus('loading'); load(); }}
            >
              <Ionicons name="refresh" size={16} color={colors.onBrandPrimary} />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {status === 'ok' && items.length === 0 && (
          <View style={styles.emptyBox} testID="discover-empty">
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptySub}>Try another filter to see more places.</Text>
          </View>
        )}

        {status === 'ok' &&
          items.map((p) => (
            <DiscoverCard key={p.id} place={p} onPress={() => setSelected(p)} />
          ))}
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
      {/* Image + scrim */}
      <View style={styles.cardImgWrap}>
        <Image
          source={place.image}
          style={styles.cardImg}
          contentFit="cover"
          transition={200}
        />
        <LinearGradient
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
          style={styles.cardScrim}
        />
        {isPlan ? (
          <View style={styles.badgeTop}>
            <Ionicons name="map" size={11} color="#fff" />
            <Text style={styles.badgeTopText}>Plan</Text>
          </View>
        ) : null}
        {place.rating != null && (
          <View style={styles.ratingTop}>
            <Ionicons name="star" size={11} color={colors.warning} />
            <Text style={styles.ratingTopText}>{place.rating.toFixed(1)}</Text>
          </View>
        )}
        <View style={styles.cardImgFooter}>
          <Text style={styles.cardRegion}>{place.region.toUpperCase()}</Text>
          <Text style={styles.cardTitle} numberOfLines={1}>{place.name}</Text>
        </View>
      </View>

      {/* Info strip */}
      <View style={styles.cardInfo}>
        <Text style={styles.cardHook} numberOfLines={1}>{place.hook}</Text>
        <View style={styles.metaRow}>
          {place.distance_km != null && (
            <MetaItem icon="walk-outline" text={`${place.distance_km} km`} />
          )}
          {place.best_time && (
            <MetaItem icon="time-outline" text={place.best_time} />
          )}
          {place.entry_fee && (
            <MetaItem icon="pricetag-outline" text={place.entry_fee} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

function MetaItem({ icon, text }: { icon: any; text: string }) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={12} color={colors.muted} />
      <Text style={styles.metaText} numberOfLines={1}>{text}</Text>
    </View>
  );
}

function Skeletons() {
  return (
    <View testID="discover-skeleton">
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surfaceSecondary }]}>
          <View style={[styles.cardImgWrap, styles.skelBlock]} />
          <View style={styles.cardInfo}>
            <View style={[styles.skelLine, { width: '70%' }]} />
            <View style={[styles.skelLine, { width: '40%', marginTop: 6 }]} />
          </View>
        </View>
      ))}
    </View>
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
              <Image source={place.image} style={styles.sheetImg} contentFit="cover" />
              <LinearGradient
                colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']}
                style={styles.sheetScrim}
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
                <Text style={styles.sheetRegion}>{place.region.toUpperCase()}</Text>
                <Text style={styles.sheetTitle}>{place.name}</Text>
              </View>
            </View>

            <View style={styles.sheetBody}>
              <Text style={styles.sheetHook}>{place.hook}</Text>

              <View style={styles.metaGrid}>
                {place.distance_km != null && (
                  <MetaBox icon="walk" label="Distance" value={`${place.distance_km} km`} />
                )}
                {place.best_time && (
                  <MetaBox icon="time" label="Best time" value={place.best_time} />
                )}
                {place.entry_fee && (
                  <MetaBox icon="pricetag" label="Entry" value={place.entry_fee} />
                )}
                {place.rating != null && (
                  <MetaBox
                    icon="star"
                    label="Rating"
                    value={place.rating.toFixed(1)}
                    iconColor={colors.warning}
                  />
                )}
              </View>

              {isPlan && place.itinerary && (
                <>
                  <Text style={styles.sectionTitle}>{"What's in this plan"}</Text>
                  {place.itinerary.map((day: any) => (
                    <View key={day.day} style={styles.planDay}>
                      <View style={styles.planDayHeader}>
                        <Text style={styles.dayPill}>DAY {day.day}</Text>
                        <Text style={styles.planDayTitle}>{day.title}</Text>
                      </View>
                      {(day.items || []).map((it: any, idx: number) => (
                        <View key={idx} style={styles.planItem}>
                          <View style={styles.planItemDot} />
                          <Text style={styles.planItemText}>
                            <Text style={{ fontWeight: '600' }}>{it.time || '—'}</Text>{' '}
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

              {!isPlan && trips.length > 0 && (
                <>
                  <Text style={styles.sectionTitle}>Add to a trip</Text>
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
                      <Ionicons name="add-circle-outline" size={22} color={colors.brandPrimary} />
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
                <Ionicons name="add" size={18} color={colors.onBrandPrimary} />
                <Text style={styles.primaryBtnText}>
                  {isPlan ? 'Use this plan' : 'Save to new trip'}
                </Text>
              </Pressable>
              <View style={{ height: spacing.xxxl }} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MetaBox({
  icon,
  label,
  value,
  iconColor,
}: {
  icon: any;
  label: string;
  value: string;
  iconColor?: string;
}) {
  return (
    <View style={styles.metaBox}>
      <Ionicons name={icon} size={16} color={iconColor || colors.brandPrimary} />
      <Text style={styles.metaBoxLabel}>{label}</Text>
      <Text style={styles.metaBoxValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  eyebrow: { fontSize: fontSizes.subhead, color: colors.muted, marginBottom: 4 },
  title: {
    fontSize: fontSizes.title,
    fontWeight: '700',
    color: colors.onSurface,
    letterSpacing: -0.6,
    lineHeight: 34,
  },

  chipsRow: { maxHeight: 56, marginTop: spacing.sm, marginBottom: spacing.sm },
  chipsContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.onSurface, borderColor: colors.onSurface },
  chipText: { fontSize: fontSizes.subhead, color: colors.onSurface, fontWeight: '600' },
  chipTextActive: { color: colors.onSurfaceInverse },

  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  card: {
    height: CARD_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    ...shadow.soft,
  },
  cardImgWrap: { height: CARD_IMG, backgroundColor: colors.surfaceTertiary },
  cardImg: { ...StyleSheet.absoluteFillObject },
  cardScrim: { ...StyleSheet.absoluteFillObject },
  badgeTop: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badgeTopText: { color: '#fff', fontSize: fontSizes.caption, fontWeight: '700' },
  ratingTop: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFFF0',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  ratingTopText: { color: colors.onSurface, fontWeight: '700', fontSize: fontSizes.caption },
  cardImgFooter: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
  },
  cardRegion: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  cardTitle: {
    color: '#fff',
    fontSize: fontSizes.heading,
    fontWeight: '700',
    letterSpacing: -0.3,
  },

  cardInfo: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    justifyContent: 'center',
  },
  cardHook: {
    fontSize: fontSizes.subhead,
    color: colors.onSurface,
    marginBottom: spacing.sm,
  },
  metaRow: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: fontSizes.caption, color: colors.muted, fontWeight: '500' },

  // Skeleton
  skelBlock: { backgroundColor: colors.surfaceTertiary },
  skelLine: {
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.surfaceTertiary,
  },

  // Error / empty
  errorBox: { alignItems: 'center', paddingVertical: 80, gap: spacing.sm },
  errorTitle: { fontSize: fontSizes.heading, fontWeight: '700', color: colors.onSurface, marginTop: spacing.sm },
  errorSub: { fontSize: fontSizes.subhead, color: colors.muted, marginBottom: spacing.lg },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    minHeight: 44,
  },
  retryText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.body },
  emptyBox: { alignItems: 'center', paddingVertical: 80 },
  emptyTitle: { fontSize: fontSizes.heading, fontWeight: '700', color: colors.onSurface },
  emptySub: { fontSize: fontSizes.subhead, color: colors.muted, marginTop: 4 },

  // Sheet
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  sheetHeader: { height: 240, backgroundColor: colors.surfaceTertiary },
  sheetImg: { ...StyleSheet.absoluteFillObject },
  sheetScrim: { ...StyleSheet.absoluteFillObject },
  sheetClose: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitleWrap: { position: 'absolute', bottom: spacing.lg, left: spacing.lg, right: spacing.lg },
  sheetRegion: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  sheetTitle: { color: '#fff', fontSize: fontSizes.title, fontWeight: '700', letterSpacing: -0.4 },
  sheetBody: { padding: spacing.lg },
  sheetHook: { fontSize: fontSizes.body, color: colors.onSurface, lineHeight: 24, marginBottom: spacing.lg },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  metaBox: {
    width: '48%',
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  metaBoxLabel: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  metaBoxValue: { fontSize: fontSizes.body, color: colors.onSurface, fontWeight: '600', marginTop: 2 },

  sectionTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.onSurface,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  planDay: { marginBottom: spacing.lg },
  planDayHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  dayPill: {
    backgroundColor: colors.brandTertiary,
    color: colors.brandPrimary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
  },
  planDayTitle: { flex: 1, fontSize: fontSizes.body, fontWeight: '600', color: colors.onSurface },
  planItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  planItemDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  planItemText: { flex: 1, fontSize: fontSizes.subhead, color: colors.onSurfaceSecondary },

  disclaimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm + 2,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  disclaimerText: { flex: 1, fontSize: fontSizes.caption, color: colors.onSurfaceSecondary },

  errText: { color: colors.error, fontSize: fontSizes.subhead, marginBottom: spacing.sm },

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
    minHeight: 44,
  },
  tripPickIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripPickName: { fontSize: fontSizes.body, color: colors.onSurface, fontWeight: '600' },
  tripPickDest: { fontSize: fontSizes.caption, color: colors.muted, marginTop: 2 },

  primaryBtn: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.md,
    minHeight: 48,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.body },
});
