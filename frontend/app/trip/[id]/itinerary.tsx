import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, ItineraryItem, Trip } from '@/src/api';
import { colors, spacing, radius, fontSizes, categoryMeta } from '@/src/theme';

export default function ItineraryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeDay, setActiveDay] = useState(1);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [t, it] = await Promise.all([api.getTrip(id), api.listItinerary(id)]);
      setTrip(t);
      setItems(it);
    } catch (e) {
      console.log('itinerary load err', e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const days = useMemo(() => {
    const s = new Set(items.map((i) => i.day));
    return Array.from(s).sort((a, b) => a - b);
  }, [items]);

  const filtered = useMemo(
    () => items.filter((i) => i.day === activeDay).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [items, activeDay]
  );

  async function removeItem(itemId: string) {
    await api.deleteItinerary(itemId);
    setItems((prev) => prev.filter((p) => p.id !== itemId));
  }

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
          testID="itin-back-btn"
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={styles.headerLabel}>ITINERARY</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{trip.name}</Text>
        </View>
      </View>

      {days.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayChipsContent}
          style={styles.dayChipsRow}
        >
          {days.map((d) => (
            <Pressable
              key={d}
              testID={`day-chip-${d}`}
              onPress={() => setActiveDay(d)}
              style={[styles.dayChip, activeDay === d && styles.dayChipActive]}
            >
              <Text style={[styles.dayChipText, activeDay === d && styles.dayChipTextActive]}>
                Day {d}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={48} color={colors.muted} />
            <Text style={styles.emptyText}>No items for this day yet.</Text>
          </View>
        ) : (
          filtered.map((it, idx) => {
            const meta = categoryMeta[it.category] || categoryMeta.activity;
            const next = filtered[idx + 1];
            return (
              <View key={it.id}>
                <View style={styles.card} testID={`itinerary-item-${it.id}`}>
                  <View style={styles.cardLeft}>
                    <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                      <Ionicons name={meta.icon as any} size={20} color={meta.color} />
                    </View>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>{it.time || '—'}</Text>
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.itemTitle}>{it.title}</Text>
                      <Pressable
                        testID={`delete-itin-${it.id}`}
                        onPress={() =>
                          Alert.alert('Remove item', 'Remove this from itinerary?', [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Remove', style: 'destructive', onPress: () => removeItem(it.id) },
                          ])
                        }
                        hitSlop={10}
                      >
                        <Ionicons name="close" size={18} color={colors.muted} />
                      </Pressable>
                    </View>
                    <View style={[styles.catPill, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.catPillText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                    {it.location ? (
                      <View style={styles.locRow}>
                        <Ionicons name="location-outline" size={14} color={colors.muted} />
                        <Text style={styles.locText}>{it.location}</Text>
                      </View>
                    ) : null}
                    {it.notes ? <Text style={styles.notes}>{it.notes}</Text> : null}
                    <Text style={styles.duration}>{it.duration_min} min</Text>
                  </View>
                </View>
                {next && (
                  <View style={styles.connector}>
                    <View style={styles.dot} />
                    <Text style={styles.connectorText}>
                      ~ travel time to {next.title.split(' ').slice(0, 3).join(' ')}
                    </Text>
                  </View>
                )}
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

  dayChipsRow: { maxHeight: 56, marginBottom: spacing.sm },
  dayChipsContent: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.sm },
  dayChip: {
    height: 36,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    justifyContent: 'center',
    flexShrink: 0,
  },
  dayChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  dayChipText: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '600' },
  dayChipTextActive: { color: colors.onBrandPrimary },

  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  empty: {
    marginTop: spacing.xxxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyText: { color: colors.muted, fontSize: fontSizes.base },

  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  cardLeft: { alignItems: 'center', gap: spacing.sm, width: 52 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeCol: { alignItems: 'center' },
  timeText: { fontSize: fontSizes.sm, color: colors.muted, fontWeight: '700' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  itemTitle: { flex: 1, fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface, marginRight: spacing.sm },
  catPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
    marginTop: 4,
  },
  catPillText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm },
  locText: { fontSize: fontSizes.sm, color: colors.onSurfaceTertiary },
  notes: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 4, fontStyle: 'italic' },
  duration: { fontSize: 11, color: colors.muted, marginTop: 4 },

  connector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xl,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  connectorText: { fontSize: fontSizes.sm, color: colors.muted, fontStyle: 'italic' },
});
