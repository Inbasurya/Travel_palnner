import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { DiscoverPlace } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency, shadow } from '@/src/theme';
import { haptic } from '@/src/haptics';

const CARD_W = 220;
const CARD_H = 260;

// Compact horizontal-scroll template card used on:
// - Profile (You) tab under "Plans"
// - Create-trip screen under "Start from a template"
export function TemplateCard({
  plan,
  onPress,
}: {
  plan: DiscoverPlace;
  onPress: () => void;
}) {
  const vibe = (plan.vibes && plan.vibes[0]) || (plan.tags && plan.tags[0]) || 'Plan';
  return (
    <Pressable
      testID={`template-card-${plan.id}`}
      style={styles.card}
      onPress={() => { haptic.tap(); onPress(); }}
    >
      <Image
        source={plan.image}
        style={styles.img}
        contentFit="cover"
        transition={200}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']}
        style={styles.scrim}
      />
      {plan.duration_days ? (
        <View style={styles.durationBadge}>
          <Ionicons name="time" size={11} color={colors.brandPrimary} />
          <Text style={styles.durationText}>
            {plan.duration_days} {plan.duration_days === 1 ? 'day' : 'days'}
          </Text>
        </View>
      ) : null}
      <View style={styles.body}>
        <Text style={styles.vibe}>{vibe.toUpperCase()}</Text>
        <Text style={styles.title} numberOfLines={2}>{plan.name}</Text>
        {plan.est_cost_inr ? (
          <Text style={styles.cost}>~{formatCurrency(plan.est_cost_inr)} pp</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// Horizontal scroll rail of template cards with skeleton + error states.
export function TemplateRail({
  plans,
  loading,
  error,
  onSelect,
  onRetry,
}: {
  plans: DiscoverPlace[];
  loading: boolean;
  error: boolean;
  onSelect: (plan: DiscoverPlace) => void;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railContent}
      >
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.card, styles.skeletonCard]}>
            <ActivityIndicator color={colors.muted} />
          </View>
        ))}
      </ScrollView>
    );
  }
  if (error) {
    return (
      <View style={styles.errorBox} testID="templates-error">
        <Ionicons name="cloud-offline-outline" size={22} color={colors.muted} />
        <Text style={styles.errorText}>Couldn't load templates.</Text>
        {onRetry ? (
          <Pressable style={styles.retryBtn} onPress={onRetry} testID="templates-retry">
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.railContent}
    >
      {plans.map((p) => (
        <TemplateCard key={p.id} plan={p} onPress={() => onSelect(p)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  railContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceTertiary,
    ...shadow.soft,
  },
  skeletonCard: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  img: { ...StyleSheet.absoluteFillObject },
  scrim: { ...StyleSheet.absoluteFillObject },
  durationBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFFF0',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  durationText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.onSurface,
  },
  body: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md },
  vibe: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  title: { color: '#fff', fontSize: fontSizes.body, fontWeight: '700', letterSpacing: -0.2, lineHeight: 20 },
  cost: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: fontSizes.caption,
    marginTop: 4,
    fontWeight: '600',
  },

  errorBox: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: { color: colors.muted, fontSize: fontSizes.subhead },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    minHeight: 36,
    justifyContent: 'center',
  },
  retryText: { color: colors.brandPrimary, fontWeight: '700', fontSize: fontSizes.subhead },
});
