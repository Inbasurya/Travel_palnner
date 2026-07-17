import { useCallback, useEffect, useState } from 'react';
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

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.hi} testID="home-greeting">Namaste, traveler</Text>
          <Text style={styles.title}>Your Trips</Text>
        </View>
        <Pressable
          testID="create-trip-btn"
          style={styles.headerCta}
          onPress={() => router.push('/create-trip')}
        >
          <Ionicons name="sparkles" size={16} color={colors.onBrandPrimary} />
          <Text style={styles.headerCtaText}>Plan with AI</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.brandPrimary}
          />
        }
      >
        {loading ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={colors.brandPrimary} />
          </View>
        ) : trips.length === 0 ? (
          <View style={styles.emptyBox} testID="empty-trips-state">
            <View style={styles.emptyIconWrap}>
              <Ionicons name="map" size={44} color={colors.brandPrimary} />
            </View>
            <Text style={styles.emptyTitle}>No trips planned yet</Text>
            <Text style={styles.emptySubtitle}>
              Let AI build your next adventure in seconds.
            </Text>
            <Pressable
              testID="empty-create-trip-btn"
              style={styles.primaryBtn}
              onPress={() => router.push('/create-trip')}
            >
              <Ionicons name="sparkles" size={16} color={colors.onBrandPrimary} />
              <Text style={styles.primaryBtnText}>Create Trip</Text>
            </Pressable>
          </View>
        ) : (
          trips.map((trip, idx) => (
            <Pressable
              key={trip.id}
              testID={`trip-card-${trip.id}`}
              style={styles.card}
              onPress={() => router.push(`/trip/${trip.id}`)}
            >
              <Image
                source={trip.cover_url || FALLBACK_COVERS[idx % FALLBACK_COVERS.length]}
                style={styles.cover}
                contentFit="cover"
                transition={200}
              />
              <LinearGradient
                colors={['rgba(44,43,42,0)', 'rgba(44,43,42,0.85)']}
                style={styles.scrim}
              />
              <View style={styles.cardBody}>
                <View style={styles.destBadge}>
                  <Ionicons name="location" size={12} color={colors.brandPrimary} />
                  <Text style={styles.destBadgeText}>{trip.destination || '—'}</Text>
                </View>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {trip.name}
                </Text>
                <View style={styles.cardMetaRow}>
                  <View style={styles.cardMeta}>
                    <Ionicons name="people" size={14} color="rgba(255,255,255,0.8)" />
                    <Text style={styles.cardMetaText}>
                      {trip.members.length} {trip.members.length === 1 ? 'traveler' : 'travelers'}
                    </Text>
                  </View>
                  <View style={styles.cardMeta}>
                    <Ionicons name="wallet" size={14} color="rgba(255,255,255,0.8)" />
                    <Text style={styles.cardMetaText}>
                      {formatCurrency(trip.budget, trip.currency)}
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))
        )}
        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  hi: { fontSize: fontSizes.sm, color: colors.muted, marginBottom: 2 },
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
  headerCtaText: {
    color: colors.onBrandPrimary,
    fontWeight: '700',
    fontSize: fontSizes.base,
  },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  emptyBox: {
    marginTop: spacing.xxxl,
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
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    fontSize: fontSizes.base,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 20,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.pill,
  },
  primaryBtnText: {
    color: colors.onBrandPrimary,
    fontWeight: '700',
    fontSize: fontSizes.lg,
  },
  card: {
    height: 220,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    backgroundColor: colors.surfaceTertiary,
  },
  cover: { ...StyleSheet.absoluteFillObject },
  scrim: { ...StyleSheet.absoluteFillObject },
  cardBody: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'flex-end',
  },
  destBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFFEE',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.sm,
  },
  destBadgeText: {
    color: colors.onSurface,
    fontSize: fontSizes.sm,
    fontWeight: '600',
  },
  cardTitle: {
    color: '#fff',
    fontSize: fontSizes.xxl,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: spacing.sm,
  },
  cardMetaRow: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cardMetaText: {
    color: '#fff',
    fontSize: fontSizes.base,
    fontWeight: '500',
  },
});
