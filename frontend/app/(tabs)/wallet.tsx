import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, Trip, Settlement } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency } from '@/src/theme';

type Row = { trip: Trip; settle: Settlement };

export default function WalletScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const trips = await api.listTrips();
      const settles = await Promise.all(trips.map((t) => api.settlement(t.id)));
      setRows(trips.map((trip, i) => ({ trip, settle: settles[i] })));
    } catch (e) {
      console.log('wallet load err', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const totalSpent = rows.reduce((a, r) => a + r.settle.total_spent, 0);
  const totalBudget = rows.reduce((a, r) => a + r.settle.budget, 0);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Wallet</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summary} testID="wallet-summary-card">
            <Text style={styles.summaryLabel}>Total spent across trips</Text>
            <Text style={styles.summaryValue}>{formatCurrency(totalSpent)}</Text>
            <View style={styles.summaryRow}>
              <View style={styles.summaryPill}>
                <Text style={styles.pillLabel}>Budget</Text>
                <Text style={styles.pillValue}>{formatCurrency(totalBudget)}</Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.pillLabel}>Trips</Text>
                <Text style={styles.pillValue}>{rows.length}</Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionTitle}>By Trip</Text>
          {rows.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No trips yet. Create your first trip to start tracking expenses.
              </Text>
            </View>
          ) : (
            rows.map(({ trip, settle }) => {
              const pct =
                settle.budget > 0
                  ? Math.min(1, settle.total_spent / settle.budget)
                  : 0;
              return (
                <Pressable
                  key={trip.id}
                  testID={`wallet-trip-${trip.id}`}
                  style={styles.tripRow}
                  onPress={() => router.push(`/trip/${trip.id}/wallet`)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tripName} numberOfLines={1}>
                      {trip.name}
                    </Text>
                    <Text style={styles.tripDest}>
                      {trip.destination} • {trip.members.length} members
                    </Text>
                    <View style={styles.progressWrap}>
                      <View style={[styles.progressFill, { width: `${pct * 100}%` }]} />
                    </View>
                    <View style={styles.tripMeta}>
                      <Text style={styles.tripMetaText}>
                        Spent {formatCurrency(settle.total_spent, trip.currency)}
                      </Text>
                      <Text
                        style={[
                          styles.tripMetaText,
                          { color: settle.remaining < 0 ? colors.error : colors.success },
                        ]}
                      >
                        {settle.remaining >= 0 ? 'Left' : 'Over'} {formatCurrency(Math.abs(settle.remaining), trip.currency)}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                </Pressable>
              );
            })
          )}
          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.5 },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  summary: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: fontSizes.base,
    marginBottom: 4,
  },
  summaryValue: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    marginBottom: spacing.lg,
  },
  summaryRow: { flexDirection: 'row', gap: spacing.md },
  summaryPill: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  pillLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  pillValue: { color: '#fff', fontWeight: '700', fontSize: fontSizes.lg },
  sectionTitle: {
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: spacing.md,
  },
  emptyCard: {
    padding: spacing.xl,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  emptyText: { color: colors.muted, textAlign: 'center' },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tripName: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface },
  tripDest: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },
  progressWrap: {
    marginTop: spacing.md,
    height: 6,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
  },
  tripMeta: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tripMetaText: { fontSize: fontSizes.sm, color: colors.onSurfaceTertiary, fontWeight: '600' },
});
