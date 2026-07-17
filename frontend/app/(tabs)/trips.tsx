import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, Trip } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency } from '@/src/theme';
import { haptic } from '@/src/haptics';

const FALLBACK_COVERS = [
  'https://images.pexels.com/photos/32109154/pexels-photo-32109154.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.pexels.com/photos/33948766/pexels-photo-33948766.jpeg',
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=940',
  'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=940',
];

export default function TripsScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const t = await api.listTrips();
      setTrips(t);
    } catch (e) {
      console.log('load trips error', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow} testID="home-greeting">Your trips</Text>
        <Text style={styles.title}>
          {trips.length === 0 ? 'Ready when you are.' : trips.length === 1 ? 'One trip on deck.' : trips.length + ' adventures.'}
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
          <View style={styles.emptyBox}>
            <ActivityIndicator color={colors.brandPrimary} />
          </View>
        ) : trips.length === 0 ? (
          <EmptyState onCreate={() => { haptic.light(); router.push('/create-trip'); }} />
        ) : (
          trips.map((trip, idx) => (
            <Pressable
              key={trip.id}
              testID={`trip-card-${trip.id}`}
              style={styles.card}
              onPress={() => { haptic.tap(); router.push(`/trip/${trip.id}`); }}
            >
              <Image
                source={trip.cover_url || FALLBACK_COVERS[idx % FALLBACK_COVERS.length]}
                style={styles.cover}
                contentFit="cover"
                transition={200}
              />
              <LinearGradient
                colors={['rgba(44,43,42,0)', 'rgba(44,43,42,0.75)']}
                style={styles.scrim}
              />
              <View style={styles.cardBody}>
                <Text style={styles.cardDest}>{trip.destination || '—'}</Text>
                <Text style={styles.cardTitle} numberOfLines={2}>{trip.name}</Text>
                <View style={styles.cardMetaRow}>
                  <Text style={styles.cardMetaText}>
                    {trip.members.length} {trip.members.length === 1 ? 'traveler' : 'travelers'}
                  </Text>
                  <Text style={styles.cardMetaDot}>·</Text>
                  <Text style={styles.cardMetaText}>
                    {formatCurrency(trip.budget, trip.currency)}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))
        )}
        <View style={{ height: 120 }} />
      </ScrollView>

      {trips.length > 0 && (
        <Pressable
          testID="create-trip-fab"
          style={styles.fab}
          onPress={() => { haptic.light(); router.push('/create-trip'); }}
        >
          <Ionicons name="sparkles" size={20} color={colors.onBrandPrimary} />
          <Text style={styles.fabText}>Plan with AI</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <View style={styles.empty} testID="empty-trips-state">
      <View style={styles.emptyIconWrap}>
        <Ionicons name="airplane" size={36} color={colors.brandPrimary} />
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  eyebrow: { fontSize: fontSizes.sm, color: colors.muted, marginBottom: 2 },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.6 },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  emptyBox: { marginTop: spacing.xxxl, alignItems: 'center', paddingHorizontal: spacing.xl },
  empty: {
    marginTop: 60,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  emptyIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  emptyTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.onSurface,
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  emptySub: {
    fontSize: fontSizes.lg,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.xxl,
    lineHeight: 22,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 4,
    borderRadius: radius.pill,
  },
  emptyBtnText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.lg },

  card: {
    height: 240,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    backgroundColor: colors.surfaceTertiary,
  },
  cover: { ...StyleSheet.absoluteFillObject },
  scrim: { ...StyleSheet.absoluteFillObject },
  cardBody: { flex: 1, padding: spacing.xl, justifyContent: 'flex-end' },
  cardDest: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: fontSizes.sm,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  cardTitle: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardMetaText: { color: 'rgba(255,255,255,0.9)', fontSize: fontSizes.base, fontWeight: '500' },
  cardMetaDot: { color: 'rgba(255,255,255,0.5)', fontSize: fontSizes.base },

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
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.lg },
});
