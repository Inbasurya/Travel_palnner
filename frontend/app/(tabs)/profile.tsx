import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, DiscoverPlace } from '@/src/api';
import { colors, spacing, radius, fontSizes } from '@/src/theme';
import { haptic } from '@/src/haptics';
import { TemplateRail } from '@/src/components/TemplateCard';

const settingsItems: { icon: any; label: string }[] = [
  { icon: 'notifications-outline', label: 'Notifications' },
  { icon: 'shield-checkmark-outline', label: 'Privacy & Data' },
  { icon: 'card-outline', label: 'Payment methods' },
  { icon: 'language-outline', label: 'Language & Currency' },
  { icon: 'help-circle-outline', label: 'Help & Support' },
  { icon: 'information-circle-outline', label: 'About' },
];

type Filter = 'all' | 'by-duration' | 'by-vibe';

export default function ProfileScreen() {
  const router = useRouter();
  const [plans, setPlans] = useState<DiscoverPlace[]>([]);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [group, setGroup] = useState<Filter>('all');

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await api.listDiscover('plans');
      setPlans(res.items);
      setStatus('ok');
    } catch (e) {
      setStatus('error');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function usePlan(plan: DiscoverPlace) {
    try {
      const res = await api.saveDiscover(plan.id, null);
      haptic.success();
      // Navigate straight to the draft trip so the user can edit / reorder / save.
      router.push(`/trip/${res.trip_id}` as any);
    } catch (e) {
      haptic.warning();
    }
  }

  const byDuration = plans.filter((p) => p.duration_days).sort(
    (a, b) => (a.duration_days || 0) - (b.duration_days || 0)
  );
  const byVibe = plans.filter((p) => (p.vibes || []).length > 0);

  const visible =
    group === 'by-duration' ? byDuration : group === 'by-vibe' ? byVibe : plans;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>You</Text>
        <Text style={styles.title}>Profile</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile summary card */}
        <View style={styles.section}>
          <View style={styles.profileCard} testID="profile-card">
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>Y</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>You</Text>
              <Text style={styles.emailText}>Guest device account</Text>
            </View>
          </View>
        </View>

        {/* Plans library */}
        <View style={styles.plansHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Plans</Text>
            <Text style={styles.sectionSub}>
              Ready-made trips you can edit and save as your own.
            </Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.groupChips}
        >
          {(['all', 'by-duration', 'by-vibe'] as const).map((g) => {
            const active = group === g;
            return (
              <Pressable
                key={g}
                testID={`plan-group-${g}`}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => { haptic.tap(); setGroup(g); }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {g === 'all' ? 'All' : g === 'by-duration' ? 'By duration' : 'By vibe'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <TemplateRail
          plans={visible}
          loading={status === 'loading'}
          error={status === 'error'}
          onSelect={usePlan}
          onRetry={load}
        />

        {/* Settings list */}
        <Text style={[styles.sectionTitle, { paddingHorizontal: spacing.lg, marginTop: spacing.xl }]}>
          Settings
        </Text>
        <View style={[styles.list, { marginHorizontal: spacing.lg }]}>
          {settingsItems.map((it, idx) => (
            <View
              key={it.label}
              style={[
                styles.row,
                idx === settingsItems.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.rowIcon}>
                <Ionicons name={it.icon} size={20} color={colors.brandPrimary} />
              </View>
              <Text style={styles.rowLabel}>{it.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
          ))}
        </View>

        <Text style={styles.footnote}>
          AI Trip Planner v1.0 · Estimates from AI may be approximate. Verify before relying.
        </Text>
      </ScrollView>
    </SafeAreaView>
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

  section: { paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.xl,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: fontSizes.title,
    fontWeight: '700',
    color: colors.brandPrimary,
  },
  name: { fontSize: fontSizes.heading, fontWeight: '700', color: colors.onSurface },
  emailText: { fontSize: fontSizes.subhead, color: colors.muted, marginTop: 2 },

  plansHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: 4,
  },
  sectionSub: { fontSize: fontSizes.subhead, color: colors.muted },
  groupChips: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingVertical: spacing.md,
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

  list: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    minHeight: 48,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: fontSizes.body, color: colors.onSurface, fontWeight: '500' },

  footnote: {
    fontSize: fontSizes.caption,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.lg,
    lineHeight: 18,
    paddingHorizontal: spacing.lg,
  },
});
