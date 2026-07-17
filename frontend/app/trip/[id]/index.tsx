import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, Trip, Settlement, ItineraryItem } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency, categoryMeta } from '@/src/theme';
import { haptic } from '@/src/haptics';
import { CopilotCards } from '@/src/components/CopilotCards';

const DEFAULT_COVER = 'https://images.pexels.com/photos/32109154/pexels-photo-32109154.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940';

export default function TripOverview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [settle, setSettle] = useState<Settlement | null>(null);
  const [itin, setItin] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [t, s, i] = await Promise.all([
        api.getTrip(id),
        api.settlement(id),
        api.listItinerary(id),
      ]);
      setTrip(t);
      setSettle(s);
      setItin(i);
    } catch (e) {
      console.log('trip load err', e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !trip || !settle) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  const daysCount = itin.length > 0 ? Math.max(...itin.map((i) => i.day)) : 0;
  const spentPct = settle.budget > 0 ? Math.min(1, settle.total_spent / settle.budget) : 0;

  const quickActions = [
    { key: 'itinerary', label: 'Itinerary', icon: 'calendar-outline', path: `/trip/${id}/itinerary` },
    { key: 'wallet', label: 'Expenses', icon: 'wallet-outline', path: `/trip/${id}/wallet` },
    { key: 'map', label: 'Map', icon: 'map-outline', path: `/trip/${id}/map` },
  ];

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Hero */}
        <View style={styles.hero}>
          <Image source={trip.cover_url || DEFAULT_COVER} style={styles.heroImg} contentFit="cover" transition={200} />
          <LinearGradient colors={['rgba(44,43,42,0.3)', 'rgba(44,43,42,0.9)']} style={styles.heroScrim} />
          <SafeAreaView edges={['top']} style={styles.heroTop}>
            <Pressable
              testID="trip-back-btn"
              style={styles.heroIconBtn}
              onPress={() => router.back()}
              hitSlop={10}
            >
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </Pressable>
            <Pressable
              testID="trip-delete-btn"
              style={styles.heroIconBtn}
              onPress={async () => {
                await api.deleteTrip(id!);
                router.replace('/(tabs)');
              }}
              hitSlop={10}
            >
              <Ionicons name="trash-outline" size={20} color="#fff" />
            </Pressable>
          </SafeAreaView>
          <View style={styles.heroInfo}>
            <View style={styles.destBadge}>
              <Ionicons name="location" size={12} color={colors.brandPrimary} />
              <Text style={styles.destBadgeText}>{trip.destination}</Text>
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>{trip.name}</Text>
            <View style={styles.heroMetaRow}>
              <View style={styles.heroMeta}>
                <Ionicons name="calendar" size={14} color="rgba(255,255,255,0.85)" />
                <Text style={styles.heroMetaText}>{daysCount} day{daysCount === 1 ? '' : 's'}</Text>
              </View>
              <View style={styles.heroMeta}>
                <Ionicons name="people" size={14} color="rgba(255,255,255,0.85)" />
                <Text style={styles.heroMetaText}>{trip.members.length} travelers</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick actions */}
        <View style={styles.section}>
          <View style={styles.actionsGrid}>
            {quickActions.map((a) => (
              <Pressable
                key={a.key}
                testID={`quick-action-${a.key}`}
                style={styles.actionBtn}
                onPress={() => router.push(a.path as any)}
              >
                <View style={styles.actionIcon}>
                  <Ionicons name={a.icon as any} size={22} color={colors.brandPrimary} />
                </View>
                <Text style={styles.actionLabel}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Budget summary */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Budget</Text>
          <View style={styles.budgetCard} testID="trip-budget-card">
            <View style={styles.budgetHeader}>
              <View>
                <Text style={styles.budgetLabel}>Spent</Text>
                <Text style={styles.budgetValue}>{formatCurrency(settle.total_spent, trip.currency)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.budgetLabel}>Budget</Text>
                <Text style={[styles.budgetValue, { color: colors.onSurfaceTertiary }]}>
                  {formatCurrency(settle.budget, trip.currency)}
                </Text>
              </View>
            </View>
            <View style={styles.progressWrap}>
              <View style={[styles.progressFill, { width: `${spentPct * 100}%` }]} />
            </View>
            <Text
              style={[
                styles.budgetRemaining,
                { color: settle.remaining < 0 ? colors.error : colors.success },
              ]}
            >
              {settle.remaining >= 0 ? '✓ ' : '⚠ '}
              {formatCurrency(Math.abs(settle.remaining), trip.currency)}{' '}
              {settle.remaining >= 0 ? 'remaining' : 'over budget'}
            </Text>
          </View>
        </View>

        {/* Upcoming today */}
        {itin.length > 0 && (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionHeading}>Day 1 Preview</Text>
              <Pressable onPress={() => router.push(`/trip/${id}/itinerary` as any)}>
                <Text style={styles.link}>See all →</Text>
              </Pressable>
            </View>
            {itin.filter((i) => i.day === 1).slice(0, 4).map((it) => {
              const meta = categoryMeta[it.category] || categoryMeta.activity;
              return (
                <View key={it.id} style={styles.itItem}>
                  <View style={[styles.itIcon, { backgroundColor: meta.bg }]}>
                    <Ionicons name={meta.icon as any} size={16} color={meta.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itTitle}>
                      {it.time ? `${it.time} · ` : ''}{it.title}
                    </Text>
                    {it.location ? <Text style={styles.itSub}>{it.location}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Copilot suggestions (proactive but capped at 3/day, dismissible) */}
        <CopilotCards
          tripId={id!}
          day={1}
          onAssistant={(prompt) =>
            router.push({ pathname: `/trip/${id}/assistant`, params: { seed: prompt } } as any)
          }
          onOpenWallet={() => router.push(`/trip/${id}/wallet` as any)}
        />

        {/* Travelers */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Travelers</Text>
          <View style={styles.membersRow}>
            {trip.members.map((m) => (
              <View key={m.id} style={styles.member}>
                <View style={[styles.memberAvatar, { backgroundColor: m.color + '22' }]}>
                  <Text style={[styles.memberInitial, { color: m.color }]}>
                    {m.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.memberName} numberOfLines={1}>{m.name}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Context-aware AI FAB */}
      <Pressable
        testID="ai-fab"
        style={styles.aiFab}
        onPress={() => { haptic.light(); router.push(`/trip/${id}/assistant` as any); }}
      >
        <Ionicons name="sparkles" size={20} color={colors.onBrandPrimary} />
        <Text style={styles.aiFabText}>Ask AI</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  hero: { height: 280, backgroundColor: colors.surfaceTertiary },
  heroImg: { ...StyleSheet.absoluteFillObject },
  heroScrim: { ...StyleSheet.absoluteFillObject },
  heroTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroIconBtn: {
    marginTop: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { position: 'absolute', bottom: spacing.xl, left: spacing.lg, right: spacing.lg },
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
  destBadgeText: { color: colors.onSurface, fontSize: fontSizes.sm, fontWeight: '600' },
  heroTitle: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginBottom: spacing.sm,
  },
  heroMetaRow: { flexDirection: 'row', gap: spacing.lg },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroMetaText: { color: '#fff', fontSize: fontSizes.base, fontWeight: '500' },

  section: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  sectionHeading: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface, marginBottom: spacing.md },
  actionsGrid: { flexDirection: 'row', gap: spacing.md },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actionLabel: { fontSize: fontSizes.sm, color: colors.onSurface, fontWeight: '600' },

  budgetCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  budgetHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  budgetLabel: { fontSize: 11, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  budgetValue: { fontSize: fontSizes.xxl, color: colors.onSurface, fontWeight: '800', marginTop: 2 },
  progressWrap: {
    height: 8,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: colors.brandPrimary },
  budgetRemaining: { marginTop: spacing.md, fontSize: fontSizes.base, fontWeight: '700' },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: colors.brandPrimary, fontSize: fontSizes.base, fontWeight: '600' },
  itItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  itIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  itTitle: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '600' },
  itSub: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },

  membersRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  member: { alignItems: 'center', width: 68 },
  memberAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  memberInitial: { fontSize: fontSizes.lg, fontWeight: '800' },
  memberName: { fontSize: fontSizes.sm, color: colors.onSurface, textAlign: 'center' },

  aiFab: {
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
  aiFabText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.lg },
});
