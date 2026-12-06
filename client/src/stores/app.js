import { create } from 'zustand';
import { read, send, onUnauthorized } from '../api/client';
export const useAuth = create(set => ({
  user: null,
  employee: null,
  loading: true,
  async initialize() {
    try {
      const data = await read('/auth/me');
      set({
        ...data,
        loading: false
      });
    } catch {
      set({
        user: null,
        employee: null,
        loading: false
      });
    }
  },
  async login(values) {
    const data = await send('post', '/auth/login', values);
    set({
      user: data.user,
      loading: false
    });
    const profile = await read('/auth/me');
    set(profile);
  },
  async logout() {
    await send('post', '/auth/logout');
    set({
      user: null,
      employee: null
    });
  }
}));
onUnauthorized(() => useAuth.setState({
  user: null,
  employee: null,
  loading: false
}));
export const useUI = create((set, get) => ({
  revision: 0,
  toasts: [],
  refreshing: false,
  refreshPending: 0,
  refreshCycle: 0,
  refreshCompletedAt: 0,
  refreshFailed: false,

  refresh: () => {
    const cycle = get().refreshCycle + 1;

    set(s => ({
      revision: s.revision + 1,
      refreshing: true,
      refreshPending: 0,
      refreshCycle: cycle,
      refreshCompletedAt: 0,
      refreshFailed: false
    }));

    // Fallback if no data requests are registered.
    setTimeout(() => {
      const current = get();

      if (
        current.refreshing &&
        current.refreshCycle === cycle &&
        current.refreshPending === 0
      ) {
        set({
          refreshing: false,
          refreshCompletedAt: Date.now()
        });
      }
    }, 1200);
  },

  beginRefreshRequest: cycle => {
    set(s =>
      s.refreshing && s.refreshCycle === cycle
        ? { refreshPending: s.refreshPending + 1 }
        : s
    );
  },

  endRefreshRequest: (cycle, failed = false) => {
    const current = get();

    if (!current.refreshing || current.refreshCycle !== cycle) return;

    const pending = Math.max(0, current.refreshPending - 1);

    set({
      refreshPending: pending,
      refreshFailed: current.refreshFailed || failed
    });

    if (pending === 0) {
      setTimeout(() => {
        const latest = get();

        if (
          latest.refreshing &&
          latest.refreshCycle === cycle &&
          latest.refreshPending === 0
        ) {
          set({
            refreshing: false,
            refreshCompletedAt: Date.now()
          });
        }
      }, 500);
    }
  },

  toast: (message, type = 'success') => {
    const id = crypto.randomUUID();

    set(s => ({
      toasts: [...s.toasts, { id, message, type }]
    }));

    setTimeout(() => set(s => ({
      toasts: s.toasts.filter(t => t.id !== id)
    })), 6000);
  },

  dismiss: id => set(s => ({
    toasts: s.toasts.filter(t => t.id !== id)
  }))
}));