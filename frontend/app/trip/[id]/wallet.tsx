import { useCallback, useMemo, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { api, Trip, Expense, Settlement } from '@/src/api';
import {
  colors,
  spacing,
  radius,
  fontSizes,
  formatCurrency,
  expenseCategoryMeta,
} from '@/src/theme';
import { haptic } from '@/src/haptics';

export default function WalletScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settle, setSettle] = useState<Settlement | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<'all' | 'settled' | 'yours'>('all');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [t, e, s] = await Promise.all([
        api.getTrip(id),
        api.listExpenses(id),
        api.settlement(id),
      ]);
      setTrip(t);
      setExpenses(e);
      setSettle(s);
    } catch (err) {
      console.log('wallet trip load err', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const memberById = useMemo(() => {
    const m: Record<string, { name: string; color: string }> = {};
    (trip?.members || []).forEach((mm) => { m[mm.id] = { name: mm.name, color: mm.color }; });
    return m;
  }, [trip]);

  const youId = trip?.members?.[0]?.id;

  if (loading || !trip || !settle) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  const yourNet = youId ? settle.net_by_member[youId] ?? 0 : 0;
  const filteredExp = expenses.filter((e) => filter === 'yours' ? e.payer_id === youId : true);
  const isAllSettled =
    expenses.length > 0 &&
    Object.values(settle.net_by_member).every((v) => Math.abs(v) < 0.5);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          testID="wallet-back-btn"
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={styles.headerLabel}>EXPENSES</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{trip.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* All-settled celebration */}
        {isAllSettled && (
          <View style={styles.settledHero} testID="all-settled-hero">
            <View style={styles.settledCheck}>
              <Ionicons name="checkmark" size={40} color={colors.onBrandSecondary} />
            </View>
            <Text style={styles.settledTitle}>All settled up.</Text>
            <Text style={styles.settledSub}>Nothing to pay, nothing to collect.</Text>
          </View>
        )}

        {/* Net balance card (hidden when all settled to avoid competing UI) */}
        {!isAllSettled && (
          <View style={styles.netCard} testID="net-balance-card">
            <Text style={styles.netLabel}>Your net balance</Text>
            <Text
              style={[
                styles.netAmount,
                { color: yourNet >= 0 ? colors.success : colors.error },
              ]}
            >
              {yourNet >= 0 ? '+' : ''}{formatCurrency(yourNet, trip.currency)}
            </Text>
            <Text style={styles.netSub}>
              {yourNet > 0.5
                ? 'You are owed money'
                : yourNet < -0.5
                ? 'You owe money'
                : 'All even'}
            </Text>
            <View style={styles.netStats}>
              <View style={styles.netStat}>
                <Text style={styles.netStatLabel}>Total spent</Text>
                <Text style={styles.netStatValue}>{formatCurrency(settle.total_spent, trip.currency)}</Text>
              </View>
              <View style={styles.netStat}>
                <Text style={styles.netStatLabel}>Members</Text>
                <Text style={styles.netStatValue}>{trip.members.length}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Settlement */}
        {settle.transactions.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Simplified settlement</Text>
            <View style={styles.settleCard} testID="settlement-card">
              {settle.transactions.map((tx, idx) => {
                const from = memberById[tx.from_member]?.name || 'Someone';
                const to = memberById[tx.to_member]?.name || 'Someone';
                async function payUpi() {
                  haptic.light();
                  try {
                    const link = await api.upiLink(trip!.id, tx.from_member, tx.to_member, tx.amount);
                    const ok = await Linking.canOpenURL(link.url);
                    if (ok) {
                      Linking.openURL(link.url);
                    } else {
                      // Fallback — device has no UPI app; open a webcal-style intent picker anyway.
                      Linking.openURL(link.url).catch(() => {});
                    }
                  } catch (e) {
                    haptic.warning();
                  }
                }
                return (
                  <View key={idx} style={styles.settleRow}>
                    <View style={styles.settleAvatar}>
                      <Text style={styles.settleAvatarText}>{from.charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.settleText}>
                        <Text style={{ fontWeight: '700' }}>{from}</Text> pays{' '}
                        <Text style={{ fontWeight: '700' }}>{to}</Text>
                      </Text>
                      <Text style={styles.settleAmt}>{formatCurrency(tx.amount, trip.currency)}</Text>
                    </View>
                    <Pressable
                      testID={`upi-pay-${idx}`}
                      style={styles.upiBtn}
                      onPress={payUpi}
                      hitSlop={6}
                    >
                      <Ionicons name="phone-portrait" size={14} color={colors.onBrandPrimary} />
                      <Text style={styles.upiText}>Pay</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* Filter row */}
        <View style={styles.filterRow}>
          {(['all', 'yours', 'settled'] as const).map((f) => (
            <Pressable
              key={f}
              testID={`filter-${f}`}
              style={[styles.filterChip, filter === f && styles.filterChipActive]}
              onPress={() => setFilter(f)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filter === f && styles.filterChipTextActive,
                ]}
              >
                {f === 'all' ? 'All' : f === 'yours' ? 'Paid by you' : 'Settled'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Expense list */}
        {filteredExp.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={40} color={colors.muted} />
            <Text style={styles.emptyText}>No expenses yet</Text>
            <Text style={styles.emptySub}>Tap + to add your first group expense</Text>
          </View>
        ) : (
          filteredExp.map((e) => {
            const meta = expenseCategoryMeta[e.category] || expenseCategoryMeta.other;
            const payer = memberById[e.payer_id];
            return (
              <View key={e.id} style={styles.expenseRow} testID={`expense-${e.id}`}>
                <View style={[styles.expIcon, { backgroundColor: meta.bg }]}>
                  <Ionicons name={meta.icon as any} size={20} color={meta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expTitle}>{e.description}</Text>
                  <Text style={styles.expSub}>
                    Paid by {payer?.name || 'Someone'} · split {e.split_type}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.expAmt}>{formatCurrency(e.amount, e.currency)}</Text>
                  <Pressable
                    testID={`del-exp-${e.id}`}
                    onPress={async () => { await api.deleteExpense(e.id); load(); }}
                    hitSlop={10}
                  >
                    <Text style={styles.expDel}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
        <View style={{ height: 120 }} />
      </ScrollView>

      <Pressable
        testID="add-expense-fab"
        style={styles.fab}
        onPress={() => { haptic.light(); setShowAdd(true); }}
      >
        <Ionicons name="add" size={26} color={colors.onBrandPrimary} />
        <Text style={styles.fabText}>Add Expense</Text>
      </Pressable>

      <AddExpenseModal
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        trip={trip}
        onSaved={() => { setShowAdd(false); load(); }}
      />
    </SafeAreaView>
  );
}

function AddExpenseModal({
  visible,
  onClose,
  trip,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  trip: Trip;
  onSaved: () => void;
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<'food' | 'transport' | 'hotel' | 'shopping' | 'activity' | 'other'>('food');
  const [payerId, setPayerId] = useState(trip.members[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  async function scanReceipt() {
    setErr(null);
    setScanNote(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setScanNote('Photo access is off — enter the expense manually below.');
        return;
      }
      const pick = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        base64: true,
        quality: 0.6,
        allowsEditing: false,
      });
      if (pick.canceled) return;
      const b64 = pick.assets?.[0]?.base64;
      if (!b64) {
        setScanNote('Could not read that photo. Try another one or enter manually.');
        return;
      }
      setScanning(true);
      const res = await api.receiptScan(b64);
      setScanning(false);
      if (!res.ok || !res.amount || (res.confidence ?? 0) < 0.4) {
        haptic.warning();
        setScanNote("Couldn't confidently read that receipt — please enter it manually below.");
        return;
      }
      haptic.success();
      if (res.merchant) setDescription(res.merchant);
      if (res.amount) setAmount(String(res.amount));
      const c = res.category as any;
      if (c && ['food', 'transport', 'hotel', 'shopping', 'activity', 'other'].includes(c)) {
        setCategory(c);
      }
      setScanNote('Prefilled from receipt — please review before saving.');
    } catch (e) {
      setScanning(false);
      setScanNote('Receipt scan failed — please enter the expense manually.');
    }
  }

  async function save() {
    const amt = parseFloat(amount);
    if (!description.trim() || isNaN(amt) || amt <= 0) {
      setErr('Enter description and a positive amount');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await api.addExpense(trip.id, {
        description: description.trim(),
        amount: amt,
        currency: trip.currency || 'INR',
        category,
        payer_id: payerId,
        split_type: 'equal',
        splits: [],
      });
      haptic.success();
      setDescription('');
      setAmount('');
      setCategory('food');
      onSaved();
    } catch (e: any) {
      haptic.warning();
      setErr('Failed to save expense');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Add expense</Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: spacing.md }}
          >
          <Pressable
            testID="scan-receipt-btn"
            style={styles.scanBtn}
            onPress={scanReceipt}
            disabled={scanning}
          >
            {scanning ? (
              <ActivityIndicator color={colors.brandPrimary} />
            ) : (
              <>
                <Ionicons name="scan-outline" size={16} color={colors.brandPrimary} />
                <Text style={styles.scanText}>Scan receipt (AI prefill)</Text>
              </>
            )}
          </Pressable>
          {scanNote ? <Text style={styles.scanNote}>{scanNote}</Text> : null}
          <Text style={styles.fieldLabel}>Description</Text>
          <TextInput
            testID="expense-description"
            placeholder="Dinner at beach shack"
            placeholderTextColor={colors.muted}
            value={description}
            onChangeText={setDescription}
            style={styles.field}
          />

          <Text style={styles.fieldLabel}>Amount ({trip.currency})</Text>
          <TextInput
            testID="expense-amount"
            placeholder="0"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            style={styles.field}
          />

          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
            {(Object.keys(expenseCategoryMeta) as (keyof typeof expenseCategoryMeta)[]).map((c) => {
              const m = expenseCategoryMeta[c];
              const active = category === c;
              return (
                <Pressable
                  key={c}
                  testID={`cat-${c}`}
                  style={[
                    styles.catChip,
                    active && { backgroundColor: m.bg, borderColor: m.color },
                  ]}
                  onPress={() => setCategory(c as any)}
                >
                  <Ionicons name={m.icon as any} size={14} color={active ? m.color : colors.muted} />
                  <Text style={[styles.catChipText, active && { color: m.color, fontWeight: '700' }]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={styles.fieldLabel}>Paid by</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
            {trip.members.map((m) => {
              const active = payerId === m.id;
              return (
                <Pressable
                  key={m.id}
                  testID={`payer-${m.id}`}
                  style={[styles.catChip, active && { backgroundColor: colors.brandTertiary, borderColor: colors.brandPrimary }]}
                  onPress={() => setPayerId(m.id)}
                >
                  <View style={[styles.miniAvatar, { backgroundColor: m.color + '22' }]}>
                    <Text style={[styles.miniAvatarText, { color: m.color }]}>{m.name.charAt(0)}</Text>
                  </View>
                  <Text style={[styles.catChipText, active && { color: colors.brandPrimary, fontWeight: '700' }]}>
                    {m.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.splitNote}>
            <Ionicons name="git-branch-outline" size={14} color={colors.muted} />
            <Text style={styles.splitNoteText}>Equal split across {trip.members.length} members</Text>
          </View>

          {err && <Text style={styles.errText}>{err}</Text>}

          <Pressable
            testID="save-expense-btn"
            style={[styles.saveBtn, saving && { opacity: 0.5 }]}
            disabled={saving}
            onPress={save}
          >
            {saving ? (
              <ActivityIndicator color={colors.onBrandPrimary} />
            ) : (
              <Text style={styles.saveBtnText}>Save expense</Text>
            )}
          </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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

  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  settledHero: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    marginBottom: spacing.md,
  },
  settledCheck: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.brandSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    shadowColor: colors.brandSecondary,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  settledTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.onSurface,
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  settledSub: { fontSize: fontSizes.lg, color: colors.muted },
  netCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  netLabel: { color: 'rgba(255,255,255,0.7)', fontSize: fontSizes.base, marginBottom: 4 },
  netAmount: { fontSize: 40, fontWeight: '800', letterSpacing: -1, marginBottom: 4 },
  netSub: { color: 'rgba(255,255,255,0.8)', fontSize: fontSizes.base, marginBottom: spacing.lg },
  netStats: { flexDirection: 'row', gap: spacing.md },
  netStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: spacing.md,
    borderRadius: radius.md,
  },
  netStatLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  netStatValue: { color: '#fff', fontSize: fontSizes.lg, fontWeight: '700', marginTop: 2 },

  sectionTitle: {
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.onSurface,
    marginBottom: spacing.md,
  },
  settleCard: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  settleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  settleAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settleAvatarText: { color: colors.brandPrimary, fontWeight: '800' },
  settleText: { fontSize: fontSizes.base, color: colors.onSurface },
  settleAmt: { fontSize: fontSizes.base, color: colors.brandPrimary, fontWeight: '800', marginTop: 2 },

  upiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    minHeight: 36,
  },
  upiText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.subhead },

  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  filterChip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    justifyContent: 'center',
    flexShrink: 0,
  },
  filterChipActive: { backgroundColor: colors.onSurface, borderColor: colors.onSurface },
  filterChipText: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '600' },
  filterChipTextActive: { color: colors.onSurfaceInverse },

  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  expIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expTitle: { fontSize: fontSizes.base, color: colors.onSurface, fontWeight: '700' },
  expSub: { fontSize: fontSizes.sm, color: colors.muted, marginTop: 2 },
  expAmt: { fontSize: fontSizes.lg, color: colors.onSurface, fontWeight: '800' },
  expDel: { color: colors.error, fontSize: 11, marginTop: 2 },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  emptyText: { fontSize: fontSizes.lg, color: colors.onSurface, fontWeight: '700' },
  emptySub: { fontSize: fontSizes.base, color: colors.muted },

  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: fontSizes.base },

  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: '90%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    backgroundColor: colors.borderStrong,
    borderRadius: 2,
    marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: fontSizes.xl,
    fontWeight: '800',
    color: colors.onSurface,
    marginBottom: spacing.lg,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    marginBottom: spacing.sm,
    minHeight: 40,
  },
  scanText: { color: colors.brandPrimary, fontWeight: '700', fontSize: fontSizes.subhead },
  scanNote: { fontSize: fontSizes.caption, color: colors.muted, marginBottom: spacing.md, textAlign: 'center' },
  fieldLabel: { fontSize: 11, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, fontWeight: '700' },
  field: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: fontSizes.lg,
    color: colors.onSurface,
    marginBottom: spacing.md,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  catChipText: { fontSize: fontSizes.base, color: colors.onSurface },
  miniAvatar: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  miniAvatarText: { fontSize: 11, fontWeight: '800' },

  splitNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.md,
  },
  splitNoteText: { fontSize: fontSizes.sm, color: colors.muted },
  errText: { color: colors.error, fontSize: fontSizes.base, marginBottom: spacing.sm },
  saveBtn: {
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  saveBtnText: { color: colors.onBrandPrimary, fontWeight: '800', fontSize: fontSizes.lg },
});
