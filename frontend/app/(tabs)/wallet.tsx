import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, Trip, Settlement } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency, shadow } from '@/src/theme';
import { haptic } from '@/src/haptics';

type Row = { trip: Trip; settle: Settlement };

export default function WalletScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = useCallback(async () => {
    try {
      const trips = await api.listTrips();
      const settles = await Promise.all(trips.map((t) => api.settlement(t.id)));
      setRows(trips.map((trip, i) => ({ trip, settle: settles[i] })));
    } catch (e) {
      console.log('wallet load err', e);
      setRows([]);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const loading = rows === null;
  const data = rows || [];
  const totalSpent = data.reduce((a, r) => a + r.settle.total_spent, 0);
  const totalBudget = data.reduce((a, r) => a + r.settle.budget, 0);
  const totalRemaining = Math.max(0, totalBudget - totalSpent);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Wallet</Text>
        <Text style={styles.title}>Total spent</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <WalletSkeleton />
        ) : (
          <>
            {/* Light hero — ₹ is the star */}
            <View style={styles.heroCard} testID="wallet-hero">
              <Text style={styles.heroAmount}>
                {formatCurrency(totalSpent)}
              </Text>
              <View style={styles.heroStats}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Budget</Text>
                  <Text style={styles.heroStatValue}>{formatCurrency(totalBudget)}</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Remaining</Text>
                  <Text style={styles.heroStatValue}>{formatCurrency(totalRemaining)}</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Trips</Text>
                  <Text style={styles.heroStatValue}>{data.length}</Text>
                </View>
              </View>
            </View>

            {/* By trip */}
            {data.length === 0 ? (
              <View style={styles.emptyCard} testID="wallet-empty">
                <View style={styles.emptyIcon}>
                  <Ionicons name="wallet-outline" size={26} color={colors.brandPrimary} />
                </View>
                <Text style={styles.emptyTitle}>No expenses yet</Text>
                <Text style={styles.emptySub}>
                  Create a trip and add expenses to see splits and settlement here.
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.sectionTitle}>By trip</Text>
                {data.map(({ trip, settle }) => {
                  const pct =
                    settle.budget > 0
                      ? Math.min(1, settle.total_spent / settle.budget)
                      : 0;
                  const over = settle.remaining < 0;
                  return (
                    <Pressable
                      key={trip.id}
                      testID={`wallet-trip-${trip.id}`}
                      style={styles.tripRow}
                      onPress={() => { haptic.tap(); router.push(`/trip/${trip.id}/wallet`); }}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.tripRowTop}>
                          <Text style={styles.tripName} numberOfLines={1}>{trip.name}</Text>
                          <Text
                            style={[
                              styles.tripRemaining,
                              { color: over ? colors.error : colors.success },
                            ]}
                          >
                            {over ? 'Over' : 'Left'}{' '}
                            {formatCurrency(Math.abs(settle.remaining), trip.currency)}
                          </Text>
                        </View>
                        <Text style={styles.tripDest} numberOfLines={1}>
                          {trip.destination} · {trip.members.length}{' '}
                          {trip.members.length === 1 ? 'member' : 'members'}
                        </Text>
                        <View style={styles.progressWrap}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${pct * 100}%`,
                                backgroundColor: over ? colors.error : colors.brandPrimary,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.tripSpent}>
                          {formatCurrency(settle.total_spent, trip.currency)}
                          <Text style={{ color: colors.muted }}>
                            {' '}of {formatCurrency(settle.budget, trip.currency)}
                          </Text>
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )}
          </>
        )}
        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function WalletSkeleton() {
  return (
    <View testID="wallet-skeleton">
      <View style={[styles.heroCard, { minHeight: 160, backgroundColor: colors.surfaceTertiary }]} />
      {[0, 1].map((i) => (
        <View
          key={i}
          style={[styles.tripRow, { backgroundColor: colors.surfaceTertiary, minHeight: 100 }]}
        />
      ))}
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
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },

  // Light hero
  heroCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    marginBottom: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadow.soft,
  },
  heroAmount: {
    fontSize: fontSizes.numericHero,
    fontWeight: '600',
    color: colors.onSurface,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    marginBottom: spacing.xxl,
    lineHeight: 44,
  },
  heroStats: { flexDirection: 'row', alignItems: 'center' },
  heroStat: { flex: 1 },
  heroStatLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  heroStatValue: {
    fontSize: fontSizes.body,
    color: colors.onSurface,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroStatDivider: {
    width: 1,
    height: 32,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
  },

  sectionTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },

  emptyCard: {
    padding: spacing.xxl,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.onSurface,
  },
  emptySub: {
    fontSize: fontSizes.subhead,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 20,
  },

  tripRow: {
    padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    minHeight: 44,
  },
  tripRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tripName: { flex: 1, fontSize: fontSizes.body, fontWeight: '600', color: colors.onSurface },
  tripRemaining: {
    fontSize: fontSizes.caption,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tripDest: { fontSize: fontSizes.caption, color: colors.muted, marginTop: 2 },
  progressWrap: {
    marginTop: spacing.md,
    height: 6,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: radius.pill },
  tripSpent: {
    fontSize: fontSizes.caption,
    color: colors.onSurface,
    fontWeight: '600',
    marginTop: spacing.sm,
    fontVariant: ['tabular-nums'],
  },
});
