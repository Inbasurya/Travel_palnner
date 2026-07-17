import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, DiscoverPlace } from '@/src/api';
import { colors, spacing, radius, fontSizes, formatCurrency, categoryMeta } from '@/src/theme';
import { haptic } from '@/src/haptics';
import { TemplateRail } from '@/src/components/TemplateCard';

const SUGGESTIONS = [
  '4 friends, Goa, 5 days, ₹30,000 total, from Chennai',
  'Couple honeymoon in Manali, 6 days, ₹80,000',
  'Solo backpacker to Rishikesh, 4 days, ₹15,000',
  'Family of 4 to Jaipur, 3 days, ₹50,000',
];

const COVERS = [
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=940&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=940&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=940&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=940&auto=format&fit=crop',
];

export default function CreateTripScreen() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<DiscoverPlace[]>([]);
  const [tplStatus, setTplStatus] = useState<'loading' | 'ok' | 'error'>('loading');

  async function loadTemplates() {
    setTplStatus('loading');
    try {
      const res = await api.listDiscover('plans');
      setTemplates(res.items);
      setTplStatus('ok');
    } catch (e) {
      setTplStatus('error');
    }
  }

  useEffect(() => { loadTemplates(); }, []);

  async function useTemplate(tpl: DiscoverPlace) {
    setSaving(true);
    try {
      const res = await api.saveDiscover(tpl.id, null);
      haptic.success();
      // Opens draft trip; itinerary is editable + reorderable there.
      router.replace(`/trip/${res.trip_id}` as any);
    } catch (e) {
      haptic.warning();
      setError('Could not create draft from template.');
    } finally {
      setSaving(false);
    }
  }

  async function generate() {
    if (!prompt.trim()) return;
    haptic.light();
    setLoading(true);
    setError(null);
    setPlan(null);
    try {
      const p = await api.aiPlan(prompt.trim());
      haptic.success();
      setPlan(p);
    } catch (e: any) {
      haptic.warning();
      setError('AI planning failed. Try rephrasing your request.');
      console.log('plan err', e);
    } finally {
      setLoading(false);
    }
  }

  async function commit() {
    if (!plan) return;
    haptic.light();
    setSaving(true);
    try {
      const cover = COVERS[Math.floor(Math.random() * COVERS.length)];
      const partySize = Number(plan?.trip?.party_size || 1);
      const members = Array.from({ length: Math.max(1, partySize) }).map((_, i) => ({
        id: `m-${i}-${Math.random().toString(36).slice(2, 8)}`,
        name: i === 0 ? 'You' : `Friend ${i}`,
        color: i === 0 ? '#D47A6A' : '#7C9082',
      }));
      const trip = await api.aiCommit(plan, cover, members);
      haptic.success();
      router.replace(`/trip/${trip.id}`);
    } catch (e: any) {
      haptic.warning();
      setError('Failed to save trip. Try again.');
      console.log('commit err', e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          testID="back-btn"
          hitSlop={10}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Plan with AI</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={20}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.promptCard}>
            <Text style={styles.label}>Describe your trip</Text>
            <TextInput
              testID="ai-prompt-input"
              placeholder="4 friends, Goa, 5 days, ₹30,000 total, from Chennai"
              placeholderTextColor={colors.muted}
              multiline
              value={prompt}
              onChangeText={setPrompt}
              style={styles.input}
            />
            <Pressable
              testID="ai-generate-btn"
              style={[styles.primaryBtn, (!prompt.trim() || loading) && styles.btnDisabled]}
              disabled={!prompt.trim() || loading}
              onPress={generate}
            >
              {loading ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <>
                  <Ionicons name="sparkles" size={16} color={colors.onBrandPrimary} />
                  <Text style={styles.primaryBtnText}>Generate itinerary</Text>
                </>
              )}
            </Pressable>
          </View>

          {!plan && !loading && (
            <>
              <Text style={[styles.sectionTitle, styles.templateSectionTitle]}>
                Start from a template
              </Text>
              <Text style={styles.templateSub}>
                Ready-made itineraries you can edit and save as your own.
              </Text>
              <View style={styles.templateWrap}>
                <TemplateRail
                  plans={templates}
                  loading={tplStatus === 'loading'}
                  error={tplStatus === 'error'}
                  onSelect={useTemplate}
                  onRetry={loadTemplates}
                />
              </View>

              <Text style={styles.sectionTitle}>Try a suggestion</Text>
              {SUGGESTIONS.map((s) => (
                <Pressable
                  key={s}
                  style={styles.suggestion}
                  onPress={() => setPrompt(s)}
                  testID={`suggestion-${s.slice(0, 10)}`}
                >
                  <Ionicons name="bulb-outline" size={16} color={colors.brandPrimary} />
                  <Text style={styles.suggestionText}>{s}</Text>
                </Pressable>
              ))}
            </>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {plan && <PlanPreview plan={plan} />}

          {plan && (
            <Pressable
              testID="save-trip-btn"
              style={[styles.primaryBtn, { marginTop: spacing.lg }, saving && styles.btnDisabled]}
              disabled={saving}
              onPress={commit}
            >
              {saving ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={16} color={colors.onBrandPrimary} />
                  <Text style={styles.primaryBtnText}>Save this trip</Text>
                </>
              )}
            </Pressable>
          )}
          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PlanPreview({ plan }: { plan: any }) {
  const trip = plan?.trip || {};
  const budgetBreakdown = plan?.budget_breakdown || {};
  const itinerary = plan?.itinerary || [];
  const currency = trip.currency || 'INR';

  return (
    <View style={styles.previewWrap} testID="plan-preview">
      <Text style={styles.previewTitle}>{trip.name || 'Your Trip'}</Text>
      <Text style={styles.previewDest}>
        {trip.destination} · {trip.duration_days || itinerary.length} days ·{' '}
        {formatCurrency(Number(trip.budget || 0), currency)}
      </Text>
      {plan?.summary ? <Text style={styles.previewSummary}>{plan.summary}</Text> : null}

      {Object.keys(budgetBreakdown).length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Budget breakdown</Text>
          <View style={styles.budgetGrid}>
            {Object.entries(budgetBreakdown).map(([k, v]) => (
              <View key={k} style={styles.budgetChip}>
                <Text style={styles.budgetChipK}>{k}</Text>
                <Text style={styles.budgetChipV}>
                  {formatCurrency(Number(v as number), currency)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      <Text style={styles.sectionTitle}>Day-by-day</Text>
      {itinerary.map((day: any) => (
        <View key={day.day} style={styles.dayCard}>
          <View style={styles.dayHeader}>
            <View style={styles.dayBadge}>
              <Text style={styles.dayBadgeText}>Day {day.day}</Text>
            </View>
            <Text style={styles.dayTitle} numberOfLines={1}>
              {day.title}
            </Text>
          </View>
          {(day.items || []).map((it: any, idx: number) => {
            const meta = categoryMeta[it.category] || categoryMeta.activity;
            return (
              <View key={idx} style={styles.itemRow}>
                <View style={[styles.itemIcon, { backgroundColor: meta.bg }]}>
                  <Ionicons name={meta.icon as any} size={16} color={meta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {it.time ? `${it.time} · ` : ''}
                    {it.title}
                  </Text>
                  {it.location ? (
                    <Text style={styles.itemSub}>{it.location}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  headerTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.onSurface },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  promptCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.xl,
  },
  label: {
    fontSize: fontSizes.sm,
    color: colors.muted,
    marginBottom: spacing.sm,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    minHeight: 100,
    fontSize: fontSizes.lg,
    color: colors.onSurface,
    textAlignVertical: 'top',
    marginBottom: spacing.lg,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.pill,
  },
  primaryBtnText: {
    color: colors.onBrandPrimary,
    fontWeight: '700',
    fontSize: fontSizes.lg,
  },
  btnDisabled: { opacity: 0.5 },
  sectionTitle: {
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },
  templateSectionTitle: { marginTop: 0, marginBottom: 4 },
  templateSub: { fontSize: fontSizes.subhead, color: colors.muted, marginBottom: spacing.sm },
  templateWrap: { marginHorizontal: -spacing.lg, marginBottom: spacing.md },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  suggestionText: { flex: 1, fontSize: fontSizes.base, color: colors.onSurface },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: '#F9E1E0',
    borderRadius: radius.md,
    marginTop: spacing.md,
  },
  errorText: { color: colors.error, flex: 1, fontSize: fontSizes.base },

  previewWrap: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  previewTitle: {
    fontSize: fontSizes.xxl,
    fontWeight: '800',
    color: colors.onSurface,
    letterSpacing: -0.4,
  },
  previewDest: { fontSize: fontSizes.base, color: colors.muted, marginTop: 4 },
  previewSummary: {
    fontSize: fontSizes.base,
    color: colors.onSurfaceTertiary,
    marginTop: spacing.md,
    lineHeight: 20,
  },
  budgetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  budgetChip: {
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    minWidth: '30%',
  },
  budgetChipK: {
    fontSize: 11,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  budgetChipV: { fontSize: fontSizes.lg, color: colors.onSurface, fontWeight: '700' },

  dayCard: { marginBottom: spacing.lg },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  dayBadge: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  dayBadgeText: {
    color: colors.onBrandPrimary,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  dayTitle: {
    flex: 1,
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.onSurface,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  itemIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '600' },
  itemSub: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },
});
