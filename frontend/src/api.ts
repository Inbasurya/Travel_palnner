import Constants from 'expo-constants';

const BASE =
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  (Constants.expoConfig?.extra as any)?.EXPO_PUBLIC_BACKEND_URL ||
  '';

export const API_BASE = `${BASE}/api`;

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json();
}

export type Member = { id: string; name: string; color: string };

export type Trip = {
  id: string;
  name: string;
  destination: string;
  start_date?: string;
  end_date?: string;
  budget: number;
  currency: string;
  cover_url?: string;
  members: Member[];
  created_at: string;
};

export type ItineraryItem = {
  id: string;
  trip_id: string;
  day: number;
  time: string;
  title: string;
  category: string;
  location?: string;
  duration_min: number;
  notes?: string;
  order: number;
};

export type Expense = {
  id: string;
  trip_id: string;
  description: string;
  amount: number;
  currency: string;
  category: string;
  payer_id: string;
  split_type: 'equal' | 'custom' | 'percentage';
  splits: { member_id: string; share: number }[];
  disputed?: boolean;
  created_at: string;
};

export type Settlement = {
  trip_id: string;
  total_spent: number;
  budget: number;
  remaining: number;
  net_by_member: Record<string, number>;
  transactions: { from_member: string; to_member: string; amount: number }[];
  members: Member[];
};

export type CopilotSuggestion = {
  key: string;
  signal: 'budget' | 'meal_gap';
  priority: number;
  title: string;
  body: string;
  accept_label: string;
  accept_action:
    | { type: 'open_wallet' }
    | { type: 'ask_assistant'; prompt: string };
};

export type DiscoverPlace = {
  id: string;
  kind: 'place' | 'plan';
  category: 'famous' | 'hidden' | 'nearby' | 'plans';
  name: string;
  region: string;
  hook: string;
  image: string;
  distance_km?: number;
  best_time?: string;
  entry_fee?: string;
  rating?: number;
  tags?: string[];
  itinerary?: any[];
  hidden_gem_score?: number;
  crowd_best?: 'morning' | 'afternoon' | 'evening' | 'night';
  duration_days?: number;
  vibes?: string[];
  est_cost_inr?: number;
};

export const api = {
  listTrips: () => req<Trip[]>('/trips'),
  getTrip: (id: string) => req<Trip>(`/trips/${id}`),
  createTrip: (data: Partial<Trip>) =>
    req<Trip>('/trips', { method: 'POST', body: JSON.stringify(data) }),
  deleteTrip: (id: string) =>
    req<{ ok: true }>(`/trips/${id}`, { method: 'DELETE' }),
  updateTrip: (id: string, patch: Partial<Trip>) =>
    req<Trip>(`/trips/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  addMember: (tripId: string, name: string) =>
    req<Trip>(`/trips/${tripId}/members`, {
      method: 'POST',
      body: JSON.stringify({ name, color: '#7C9082' }),
    }),
  removeMember: (tripId: string, memberId: string) =>
    req<Trip>(`/trips/${tripId}/members/${memberId}`, { method: 'DELETE' }),

  listItinerary: (tripId: string) =>
    req<ItineraryItem[]>(`/trips/${tripId}/itinerary`),
  addItinerary: (tripId: string, item: Partial<ItineraryItem>) =>
    req<ItineraryItem>(`/trips/${tripId}/itinerary`, {
      method: 'POST',
      body: JSON.stringify({ ...item, trip_id: tripId }),
    }),
  updateItinerary: (id: string, patch: Partial<ItineraryItem>) =>
    req<ItineraryItem>(`/itinerary/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteItinerary: (id: string) =>
    req<{ ok: true }>(`/itinerary/${id}`, { method: 'DELETE' }),

  listExpenses: (tripId: string) => req<Expense[]>(`/trips/${tripId}/expenses`),
  addExpense: (tripId: string, data: Partial<Expense>) =>
    req<Expense>(`/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify({ ...data, trip_id: tripId }),
    }),
  deleteExpense: (id: string) =>
    req<{ ok: true }>(`/expenses/${id}`, { method: 'DELETE' }),
  settlement: (tripId: string) =>
    req<Settlement>(`/trips/${tripId}/settlement`),

  aiPlan: (prompt: string) =>
    req<any>('/ai/plan', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),
  aiCommit: (plan: any, cover_url?: string, members?: any[]) =>
    req<Trip>('/ai/commit', {
      method: 'POST',
      body: JSON.stringify({ plan, cover_url, members }),
    }),
  aiAssistant: (trip_id: string, message: string, history: any[] = []) =>
    req<{ reply: string }>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ trip_id, message, history }),
    }),

  copilotSuggestions: (trip_id: string, day: number = 1, now_hhmm?: string) => {
    const qs = new URLSearchParams({ day: String(day) });
    if (now_hhmm) qs.set('now_hhmm', now_hhmm);
    return req<{ trip_id: string; day: number; suggestions: CopilotSuggestion[] }>(
      `/trips/${trip_id}/copilot/suggestions?${qs.toString()}`
    );
  },
  copilotDismiss: (trip_id: string, key: string) =>
    req<{ ok: true }>(`/trips/${trip_id}/copilot/dismiss`, {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  upiLink: (trip_id: string, from_member: string, to_member: string, amount: number) =>
    req<{ url: string; amount: number; payee_name: string; payee_vpa: string }>(
      '/upi/link',
      {
        method: 'POST',
        body: JSON.stringify({ trip_id, from_member, to_member, amount }),
      }
    ),

  receiptScan: (image_b64: string) =>
    req<{
      ok: boolean;
      merchant?: string;
      amount?: number | null;
      currency?: string;
      category?: string;
      confidence?: number;
      error?: string;
    }>('/receipts/scan', {
      method: 'POST',
      body: JSON.stringify({ image_b64 }),
    }),

  listDiscover: (category?: string) =>
    req<{ items: DiscoverPlace[]; count: number }>(
      `/discover${category && category !== 'all' ? `?category=${category}` : ''}`
    ),
  saveDiscover: (place_id: string, trip_id?: string | null, day: number = 1) =>
    req<{ trip_id: string; created: boolean; item_id?: string }>(
      '/discover/save',
      {
        method: 'POST',
        body: JSON.stringify({ place_id, trip_id, day }),
      }
    ),

  listPins: (tripId: string) => req<any[]>(`/trips/${tripId}/pins`),
  addPin: (tripId: string, pin: any) =>
    req<any>(`/trips/${tripId}/pins`, {
      method: 'POST',
      body: JSON.stringify({ ...pin, trip_id: tripId }),
    }),

  listTickets: (tripId: string) => req<any[]>(`/trips/${tripId}/tickets`),
  addTicket: (tripId: string, ticket: any) =>
    req<any>(`/trips/${tripId}/tickets`, {
      method: 'POST',
      body: JSON.stringify({ ...ticket, trip_id: tripId }),
    }),
};
