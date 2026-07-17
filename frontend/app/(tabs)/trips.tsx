import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, Trip, ItineraryItem, Settlement } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency, shadow } from '@/src/theme';
import { haptic } from '@/src/haptics';
import { ProgressRing } from '@/src/components/ProgressRing';

const FALLBACK_COVERS = [
  'https://images.pexels.com/photos/32109154/pexels-photo-32109154.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.pexels.com/photos/33948766/pexels-photo-33948766.jpeg',
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=940',
  'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=940',
];

export default function TripsScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeMeta, setActiveMeta] = useState<{
    settle: Settlement | null;
    nextItem: ItineraryItem | null;
    dayCount: number;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const t = await api.listTrips();
      setTrips(t);
      // fetch meta for the first (active) trip
      if (t.length > 0) {
        const trip = t[0];
        const [settle, items] = await Promise.all([
          api.settlement(trip.id).catch(() => null),
          api.listItinerary(trip.id).catch(() => [] as ItineraryItem[]),
        ]);
        const sorted = [...items].sort(
          (a, b) => a.day - b.day || (a.order || 0) - (b.order || 0)
        );
        const nextItem = sorted[0] || null;
        const dayCount = items.reduce((mx, i) => Math.max(mx, i.day), 0);
        setActiveMeta({ settle, nextItem, dayCount });
      } else {
        setActiveMeta(null);
      }
    } catch (e) {
      console.log('load trips err', e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const loading = trips === null;
  const list = trips || [];
  const activeTrip = list[0];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow} testID="home-greeting">Your trips</Text>
        <Text style={styles.title}>
          {loading
            ? ' '
            : list.length === 0
            ? 'Ready when you are.'
            : list.length === 1
            ? 'One trip on deck.'
            : list.length + ' adventures.'}
        </Text>
      </View>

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
          <TripsSkeleton />
        ) : list.length === 0 ? (
          <EmptyState onCreate={() => { haptic.light(); router.push('/create-trip'); }} />
        ) : (
          <>
            {/* Active trip hero */}
            <TripCard
              trip={activeTrip}
              cover={activeTrip.cover_url || FALLBACK_COVERS[0]}
              onPress={() => { haptic.tap(); router.push(`/trip/${activeTrip.id}`); }}
            />

            {/* Secondary widget stack — quiet, glanceable */}
            {activeMeta && (
              <ActiveTripWidgets
                trip={activeTrip}
                settle={activeMeta.settle}
                nextItem={activeMeta.nextItem}
                dayCount={activeMeta.dayCount}
                onOpenWallet={() => router.push(`/trip/${activeTrip.id}/wallet`)}
                onOpenItinerary={() => router.push(`/trip/${activeTrip.id}/itinerary`)}
              />
            )}

            {/* Additional trips */}
            {list.length > 1 && (
              <>
                <Text style={styles.sectionTitle}>More trips</Text>
                {list.slice(1).map((trip, idx) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    compact
                    cover={trip.cover_url || FALLBACK_COVERS[(idx + 1) % FALLBACK_COVERS.length]}
                    onPress={() => { haptic.tap(); router.push(`/trip/${trip.id}`); }}
                  />
                ))}
              </>
            )}
          </>
        )}
        <View style={{ height: 120 }} />
      </ScrollView>

      {list.length > 0 && (
        <Pressable
          testID="create-trip-fab"
          style={styles.fab}
          onPress={() => { haptic.light(); router.push('/create-trip'); }}
        >
          <Ionicons name="sparkles" size={18} color={colors.onBrandPrimary} />
          <Text style={styles.fabText}>Plan with AI</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

function TripCard({
  trip,
  cover,
  compact = false,
  onPress,
}: {
  trip: Trip;
  cover: string;
  compact?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`trip-card-${trip.id}`}
      style={[styles.card, compact && { height: 160 }]}
      onPress={onPress}
    >
      <Image source={cover} style={styles.cover} contentFit="cover" transition={200} />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']}
        style={styles.scrim}
      />
      <View style={styles.cardBody}>
        <Text style={styles.cardDest}>{(trip.destination || '—').toUpperCase()}</Text>
        <Text style={styles.cardTitle} numberOfLines={2}>{trip.name}</Text>
        {!compact && (
          <View style={styles.cardMetaRow}>
            <Text style={styles.cardMetaText}>
              {trip.members.length} {trip.members.length === 1 ? 'traveler' : 'travelers'}
            </Text>
            <Text style={styles.cardMetaDot}>·</Text>
            <Text style={styles.cardMetaText}>
              {formatCurrency(trip.budget, trip.currency)}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

function ActiveTripWidgets({
  trip,
  settle,
  nextItem,
  dayCount,
  onOpenWallet,
  onOpenItinerary,
}: {
  trip: Trip;
  settle: Settlement | null;
  nextItem: ItineraryItem | null;
  dayCount: number;
  onOpenWallet: () => void;
  onOpenItinerary: () => void;
}) {
  const budget = settle?.budget || trip.budget || 0;
  const spent = settle?.total_spent || 0;
  const remaining = Math.max(0, budget - spent);
  const spentPct = budget > 0 ? Math.min(1, spent / budget) : 0;
  const remainingPct = budget > 0 ? Math.max(0, 1 - spentPct) : 0;

  return (
    <View style={styles.widgets}>
      {/* Budget ring */}
      <Pressable
        testID="widget-budget-ring"
        style={styles.widget}
        onPress={() => { haptic.tap(); onOpenWallet(); }}
      >
        <ProgressRing
          progress={remainingPct}
          size={80}
          strokeWidth={7}
          color={spentPct > 0.85 ? colors.warning : colors.brandPrimary}
          trackColor={colors.border}
          label={`${Math.round(remainingPct * 100)}%`}
          sublabel="LEFT"
        />
        <Text style={styles.widgetLabel}>Budget</Text>
        <Text style={styles.widgetValue} numberOfLines={1}>
          {formatCurrency(remaining, trip.currency)}
        </Text>
      </Pressable>

      {/* Next up */}
      <Pressable
        testID="widget-next-up"
        style={styles.widget}
        onPress={() => { haptic.tap(); onOpenItinerary(); }}
      >
        <View style={styles.widgetIconWrap}>
          <Ionicons
            name={nextItem ? 'calendar-outline' : 'add-circle-outline'}
            size={28}
            color={colors.brandPrimary}
          />
        </View>
        <Text style={styles.widgetLabel}>Next up</Text>
        {nextItem ? (
          <>
            <Text style={styles.widgetValue} numberOfLines={1}>
              {nextItem.time || 'Day 1'}
            </Text>
            <Text style={styles.widgetSub} numberOfLines={1}>
              {nextItem.title}
            </Text>
          </>
        ) : (
          <Text style={styles.widgetSub} numberOfLines={2}>
            No itinerary yet
          </Text>
        )}
      </Pressable>

      {/* Trip window chip — honest metadata, not fake weather */}
      <View style={styles.widget} testID="widget-window">
        <View style={styles.widgetIconWrap}>
          <Ionicons name="partly-sunny-outline" size={28} color={colors.brandPrimary} />
        </View>
        <Text style={styles.widgetLabel}>Trip</Text>
        <Text style={styles.widgetValue} numberOfLines={1}>
          {dayCount > 0 ? `${dayCount} ${dayCount === 1 ? 'day' : 'days'}` : '—'}
        </Text>
        <Text style={styles.widgetSub} numberOfLines={1}>
          {trip.members.length} {trip.members.length === 1 ? 'traveler' : 'travelers'}
        </Text>
      </View>
    </View>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <View style={styles.empty} testID="empty-trips-state">
      <View style={styles.emptyIconWrap}>
        <Ionicons name="airplane" size={32} color={colors.brandPrimary} />
      </View>
      <Text style={styles.emptyTitle}>{"Let's plan something."}</Text>
      <Text style={styles.emptySub}>
        {"Tell me who, where, and how long — I'll draft the whole trip."}
      </Text>
      <Pressable
        testID="empty-create-trip-btn"
        style={styles.emptyBtn}
        onPress={onCreate}
      >
        <Ionicons name="sparkles" size={18} color={colors.onBrandPrimary} />
        <Text style={styles.emptyBtnText}>Plan with AI</Text>
      </Pressable>
    </View>
  );
}

function TripsSkeleton() {
  return (
    <View testID="trips-skeleton">
      <View style={[styles.card, { backgroundColor: colors.surfaceTertiary }]} />
      <View style={styles.widgets}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.widget, { backgroundColor: colors.surfaceTertiary }]}>
            <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.surfaceSecondary }} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  eyebrow: { fontSize: fontSizes.subhead, color: colors.muted, marginBottom: 4 },
  title: {
    fontSize: fontSizes.title,
    fontWeight: '700',
    color: colors.onSurface,
    letterSpacing: -0.6,
    lineHeight: 34,
    minHeight: 34,
  },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  card: {
    height: 240,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceTertiary,
    ...shadow.soft,
  },
  cover: { ...StyleSheet.absoluteFillObject },
  scrim: { ...StyleSheet.absoluteFillObject },
  cardBody: { flex: 1, padding: spacing.lg, justifyContent: 'flex-end' },
  cardDest: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  cardTitle: {
    color: '#fff',
    fontSize: fontSizes.title,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardMetaText: { color: 'rgba(255,255,255,0.9)', fontSize: fontSizes.subhead, fontWeight: '500' },
  cardMetaDot: { color: 'rgba(255,255,255,0.5)', fontSize: fontSizes.subhead },

  // Secondary widget stack
  widgets: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  widget: {
    flex: 1,
    minHeight: 160,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'flex-start',
    gap: 6,
  },
  widgetIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  widgetLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: spacing.sm,
  },
  widgetValue: {
    fontSize: fontSizes.body,
    fontWeight: '700',
    color: colors.onSurface,
  },
  widgetSub: { fontSize: fontSizes.caption, color: colors.muted, marginTop: 2 },

  sectionTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.onSurface,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },

  // Empty state
  empty: {
    marginTop: 60,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  emptyIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  emptyTitle: {
    fontSize: fontSizes.title,
    fontWeight: '700',
    color: colors.onSurface,
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  emptySub: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.xxl,
    lineHeight: 24,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.md,
    minHeight: 48,
  },
  emptyBtnText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.body },

  // FAB (single accent action on Trips)
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg + 2,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.pill,
    minHeight: 48,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.body },
});
