import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, ItineraryItem, Trip } from '@/src/api';
import { colors, spacing, radius, fontSizes, categoryMeta } from '@/src/theme';

const CATEGORIES = ['hotel', 'attraction', 'restaurant', 'fuel', 'medical', 'shopping'];

export default function MapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [t, it] = await Promise.all([api.getTrip(id), api.listItinerary(id)]);
      setTrip(t);
      setItems(it);
    } catch (e) {
      console.log('map load err', e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const grouped = useMemo(() => {
    const g: Record<string, ItineraryItem[]> = {};
    items.forEach((it) => {
      const c = it.category;
      if (!g[c]) g[c] = [];
      g[c].push(it);
    });
    return g;
  }, [items]);

  const visibleCategories = activeFilter
    ? [activeFilter]
    : Object.keys(grouped).filter((c) => CATEGORIES.includes(c));

  if (loading || !trip) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          testID="map-back-btn"
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={styles.headerLabel}>MAP · {trip.destination.toUpperCase()}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>Places on this trip</Text>
        </View>
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContent}
        style={styles.chipsRow}
      >
        <Pressable
          testID="filter-all"
          style={[styles.chip, activeFilter === null && styles.chipActive]}
          onPress={() => setActiveFilter(null)}
        >
          <Text style={[styles.chipText, activeFilter === null && styles.chipTextActive]}>All</Text>
        </Pressable>
        {CATEGORIES.map((c) => {
          const meta = categoryMeta[c];
          const active = activeFilter === c;
          return (
            <Pressable
              key={c}
              testID={`filter-${c}`}
              style={[
                styles.chip,
                active && { backgroundColor: meta.bg, borderColor: meta.color },
              ]}
              onPress={() => setActiveFilter(c)}
            >
              <Ionicons name={meta.icon as any} size={14} color={active ? meta.color : colors.muted} />
              <Text style={[styles.chipText, active && { color: meta.color, fontWeight: '700' }]}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Fake map card + legend */}
      <View style={styles.mapCanvas} testID="map-canvas">
        <View style={styles.mapPattern} />
        <View style={styles.mapCenterMarker}>
          <View style={styles.mapCenterHalo} />
          <View style={styles.mapCenterPin}>
            <Ionicons name="location" size={22} color="#fff" />
          </View>
          <Text style={styles.mapCenterLabel}>{trip.destination}</Text>
        </View>

        {/* Category legend chips floating */}
        <View style={styles.legend}>
          <Text style={styles.legendTitle}>Legend</Text>
          <View style={styles.legendGrid}>
            {CATEGORIES.map((c) => {
              const m = categoryMeta[c];
              const count = (grouped[c] || []).length;
              return (
                <View key={c} style={styles.legendItem}>
                  <View style={[styles.legendPin, { backgroundColor: m.color }]}>
                    <Ionicons name={m.icon as any} size={10} color="#fff" />
                  </View>
                  <Text style={styles.legendText}>{m.label}</Text>
                  <Text style={styles.legendCount}>{count}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {visibleCategories.length === 0 || items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No places yet</Text>
            <Text style={styles.emptySub}>AI adds places as it plans your itinerary.</Text>
          </View>
        ) : (
          visibleCategories.map((c) => {
            const meta = categoryMeta[c] || categoryMeta.activity;
            const list = grouped[c] || [];
            if (list.length === 0) return null;
            return (
              <View key={c} style={{ marginBottom: spacing.lg }}>
                <View style={styles.groupHeader}>
                  <View style={[styles.groupIcon, { backgroundColor: meta.bg }]}>
                    <Ionicons name={meta.icon as any} size={14} color={meta.color} />
                  </View>
                  <Text style={styles.groupTitle}>{meta.label}</Text>
                  <Text style={styles.groupCount}>{list.length}</Text>
                </View>
                {list.map((it) => (
                  <View key={it.id} style={styles.placeRow} testID={`place-${it.id}`}>
                    <View style={[styles.placePin, { backgroundColor: meta.color }]}>
                      <Ionicons name={meta.icon as any} size={14} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.placeTitle} numberOfLines={1}>{it.title}</Text>
                      {it.location ? (
                        <Text style={styles.placeSub} numberOfLines={1}>{it.location}</Text>
                      ) : null}
                    </View>
                    <View style={styles.dayTag}>
                      <Text style={styles.dayTagText}>D{it.day}</Text>
                    </View>
                  </View>
                ))}
              </View>
            );
          })
        )}
        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontSize: 11, color: colors.muted, letterSpacing: 0.5, fontWeight: '600' },
  headerTitle: { fontSize: fontSizes.xl, fontWeight: '800', color: colors.onSurface },

  chipsRow: { maxHeight: 56, marginBottom: spacing.sm },
  chipsContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  chip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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

  mapCanvas: {
    marginHorizontal: spacing.lg,
    height: 240,
    borderRadius: radius.lg,
    backgroundColor: '#E9E5DE',
    overflow: 'hidden',
    marginBottom: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  mapPattern: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    borderColor: colors.border,
    borderWidth: 0,
  },
  mapCenterMarker: {
    position: 'absolute',
    top: '38%',
    left: '50%',
    transform: [{ translateX: -50 }, { translateY: -30 }],
    alignItems: 'center',
    width: 100,
  },
  mapCenterHalo: {
    position: 'absolute',
    top: 4,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.brandPrimary + '30',
  },
  mapCenterPin: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCenterLabel: {
    marginTop: spacing.sm,
    backgroundColor: '#fff',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
    fontSize: fontSizes.sm,
    fontWeight: '700',
    color: colors.onSurface,
    overflow: 'hidden',
  },
  legend: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    backgroundColor: '#FFFFFFEE',
    borderRadius: radius.md,
    padding: spacing.sm + 2,
  },
  legendTitle: { fontSize: 10, color: colors.muted, fontWeight: '800', textTransform: 'uppercase', marginBottom: 4 },
  legendGrid: { gap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendPin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: { fontSize: 11, color: colors.onSurface, fontWeight: '600' },
  legendCount: { fontSize: 11, color: colors.muted, marginLeft: 'auto' },

  list: { paddingHorizontal: spacing.lg },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  groupIcon: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface, flex: 1 },
  groupCount: {
    fontSize: 11,
    color: colors.muted,
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    fontWeight: '700',
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  placePin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeTitle: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '700' },
  placeSub: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },
  dayTag: {
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  dayTagText: { fontSize: 11, fontWeight: '800', color: colors.onSurfaceTertiary },

  empty: { alignItems: 'center', paddingVertical: spacing.xxxl },
  emptyText: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface },
  emptySub: { fontSize: fontSizes.base, color: colors.muted, marginTop: 4 },
});
