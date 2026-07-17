import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { api, CopilotSuggestion } from '@/src/api';
import { colors, spacing, radius, fontSizes, shadow } from '@/src/theme';
import { haptic } from '@/src/haptics';

type Props = {
  tripId: string;
  day?: number;
  onAssistant: (prompt: string) => void;
  onOpenWallet: () => void;
};

// Copilot cards — proactive but hard-capped: at most 3 per day, driven by
// deterministic backend signals (budget overspend, meal-gap). Dismissed
// suggestions never resurface that trip (persisted server-side).
export function CopilotCards({ tripId, day = 1, onAssistant, onOpenWallet }: Props) {
  const [items, setItems] = useState<CopilotSuggestion[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const now = new Date();
  const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const load = useCallback(async () => {
    try {
      const res = await api.copilotSuggestions(tripId, day, nowHHmm);
      setItems(res.suggestions);
    } catch (e) {
      setItems([]); // silent — no signal is a valid state
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, day]);

  useEffect(() => { load(); }, [load]);

  async function dismiss(key: string) {
    haptic.tap();
    setBusyKey(key);
    try {
      await api.copilotDismiss(tripId, key);
      setItems((cur) => (cur || []).filter((s) => s.key !== key));
    } finally {
      setBusyKey(null);
    }
  }

  async function accept(sug: CopilotSuggestion) {
    haptic.light();
    if (sug.accept_action.type === 'open_wallet') {
      onOpenWallet();
    } else if (sug.accept_action.type === 'ask_assistant') {
      onAssistant(sug.accept_action.prompt);
    }
    // Auto-dismiss on accept so the same nudge doesn't re-appear.
    dismiss(sug.key);
  }

  if (items === null) {
    return (
      <View style={styles.wrap}>
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }
  if (items.length === 0) {
    // Silent when there's no real signal. Correct behaviour, not an error.
    return null;
  }

  return (
    <View style={styles.wrap} testID="copilot-cards">
      <View style={styles.headerRow}>
        <View style={styles.headerBadge}>
          <Ionicons name="sparkles" size={12} color={colors.brandPrimary} />
          <Text style={styles.headerBadgeText}>COPILOT</Text>
        </View>
        <Text style={styles.headerHint}>{items.length}/3</Text>
      </View>
      {items.map((sug) => (
        <View key={sug.key} style={styles.card} testID={`copilot-${sug.key}`}>
          <View style={styles.cardIcon}>
            <Ionicons
              name={sug.signal === 'budget' ? 'wallet' : 'restaurant'}
              size={16}
              color={colors.brandPrimary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{sug.title}</Text>
            <Text style={styles.cardBody}>{sug.body}</Text>
            <View style={styles.actions}>
              <Pressable
                testID={`copilot-accept-${sug.key}`}
                style={styles.acceptBtn}
                disabled={busyKey === sug.key}
                onPress={() => accept(sug)}
                hitSlop={6}
              >
                <Text style={styles.acceptText}>{sug.accept_label}</Text>
              </Pressable>
              <Pressable
                testID={`copilot-dismiss-${sug.key}`}
                style={styles.dismissBtn}
                disabled={busyKey === sug.key}
                onPress={() => dismiss(sug.key)}
                hitSlop={6}
              >
                <Text style={styles.dismissText}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  headerBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brandPrimary,
    letterSpacing: 0.7,
  },
  headerHint: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    ...shadow.soft,
  },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: fontSizes.body, fontWeight: '700', color: colors.onSurface },
  cardBody: {
    fontSize: fontSizes.subhead,
    color: colors.onSurfaceSecondary,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  acceptBtn: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    minHeight: 36,
    justifyContent: 'center',
  },
  acceptText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.subhead },
  dismissBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    minHeight: 36,
    justifyContent: 'center',
  },
  dismissText: { color: colors.muted, fontWeight: '600', fontSize: fontSizes.subhead },
});
