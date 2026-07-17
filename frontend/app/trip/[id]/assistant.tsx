import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, Trip } from '@/src/api';
import { colors, spacing, radius, fontSizes } from '@/src/theme';

type Msg = { role: 'user' | 'assistant'; content: string };

const SUGGESTED = [
  'Suggest a good restaurant nearby',
  'Rearrange plans if it rains tomorrow',
  'Where can we park easily?',
  'Find ATMs close by',
];

export default function AssistantScreen() {
  const { id, seed } = useLocalSearchParams<{ id: string; seed?: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [seedFired, setSeedFired] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      api.getTrip(id).then((t) => {
        setTrip(t);
        if (msgs.length === 0) {
          setMsgs([
            {
              role: 'assistant',
              content: `Hi! I'm your travel assistant for ${t.name}. Ask me anything about ${t.destination} — restaurants, weather tips, budget hacks, or "what should we do today?"`,
            },
          ]);
        }
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])
  );

  // Auto-send seed prompt (from Copilot "Ask AI for options") on first mount.
  useEffect(() => {
    if (seed && !seedFired && trip) {
      setSeedFired(true);
      send(seed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, trip, seedFired]);

  async function send(text?: string) {
    const msg = (text ?? input).trim();
    if (!msg || sending || !id) return;
    setInput('');
    const nextMsgs: Msg[] = [...msgs, { role: 'user', content: msg }];
    setMsgs(nextMsgs);
    setSending(true);
    try {
      const res = await api.aiAssistant(id, msg, nextMsgs.slice(0, -1));
      setMsgs([...nextMsgs, { role: 'assistant', content: res.reply }]);
    } catch (e) {
      setMsgs([
        ...nextMsgs,
        { role: 'assistant', content: 'Sorry, I ran into a hiccup. Try again in a moment.' },
      ]);
    } finally {
      setSending(false);
    }
  }

  if (!trip) {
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
          testID="assistant-back-btn"
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={styles.headerLabel}>AI ASSISTANT</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{trip.name}</Text>
        </View>
        <View style={styles.brandDot}>
          <Ionicons name="sparkles" size={16} color={colors.onBrandPrimary} />
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={20}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {msgs.map((m, idx) => (
            <View
              key={idx}
              testID={`msg-${idx}`}
              style={[styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleAI]}
            >
              <Text style={m.role === 'user' ? styles.bubbleUserText : styles.bubbleAIText}>
                {m.content}
              </Text>
            </View>
          ))}
          {sending && (
            <View style={[styles.bubble, styles.bubbleAI]}>
              <ActivityIndicator color={colors.brandPrimary} />
            </View>
          )}
        </ScrollView>

        {/* Suggestions */}
        {msgs.length <= 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sugRow}
          >
            {SUGGESTED.map((s) => (
              <Pressable
                key={s}
                style={styles.sugChip}
                testID={`sug-${s.slice(0, 10)}`}
                onPress={() => send(s)}
              >
                <Ionicons name="bulb-outline" size={14} color={colors.brandPrimary} />
                <Text style={styles.sugText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View style={styles.composer}>
          <TextInput
            testID="assistant-input"
            placeholder="Ask about your trip..."
            placeholderTextColor={colors.muted}
            value={input}
            onChangeText={setInput}
            style={styles.composerInput}
            onSubmitEditing={() => send()}
            returnKeyType="send"
          />
          <Pressable
            testID="assistant-send-btn"
            style={[styles.sendBtn, (!input.trim() || sending) && { opacity: 0.5 }]}
            disabled={!input.trim() || sending}
            onPress={() => send()}
          >
            <Ionicons name="arrow-up" size={20} color={colors.onBrandPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
  brandDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  bubble: {
    maxWidth: '85%',
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.brandPrimary,
    borderBottomRightRadius: 6,
  },
  bubbleUserText: { color: colors.onBrandPrimary, fontSize: fontSizes.base, lineHeight: 20 },
  bubbleAI: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceSecondary,
    borderBottomLeftRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  bubbleAIText: { color: colors.onSurface, fontSize: fontSizes.base, lineHeight: 20 },

  sugRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  sugChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  sugText: { color: colors.brandPrimary, fontWeight: '600', fontSize: fontSizes.sm },

  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  composerInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: fontSizes.base,
    color: colors.onSurface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
