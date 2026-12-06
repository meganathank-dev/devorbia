import { useEffect, useState } from 'react';
import { read, errorMessage } from '../api/client';
import { useUI, useAuth } from '../stores/app';
export function useDebounce(value, ms = 300) {
  const [next, setNext] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setNext(value), ms);
    return () => clearTimeout(timeout);
  }, [value, ms]);
  return next;
}
export function useData(url, params = {}, pollMs = 0) {
  const [pollTick, setPollTick] = useState(0);
  const [state, setState] = useState({
    data: null,
    loading: Boolean(url),
    error: null
  });
  const revision = useUI(s => s.revision),
    refreshCycle = useUI(s => s.refreshCycle),
    userId = useAuth(s => s.user?._id),
    key = JSON.stringify(params);

  // Optional independent polling for specific data, such as notifications.
  useEffect(() => {
    if (!url || !pollMs) return;
    const timer = setInterval(() => {
      setPollTick(tick => tick + 1);
    }, pollMs);
    return () => clearInterval(timer);
  }, [url, pollMs]);

  useEffect(() => {
    if (!url) {
      setState({
        data: null,
        loading: false,
        error: null
      });
      return;
    }
    const controller = new AbortController();
    const refreshState = useUI.getState();
    const trackRefresh =
      refreshState.refreshing &&
      refreshState.refreshCycle === refreshCycle;

    if (trackRefresh) {
      refreshState.beginRefreshRequest(refreshCycle);
    }

    let requestFailed = false;

    setState(s => ({
      ...s,
      loading: !s.data,
      error: null
    }));

    read(url, JSON.parse(key), controller.signal)
      .then(data => setState({
        data,
        loading: false,
        error: null
      }))
      .catch(error => {
        if (!controller.signal.aborted) {
          requestFailed = true;
          setState(s => ({
            ...s,
            loading: false,
            error: errorMessage(error)
          }));
        }
      })
      .finally(() => {
        if (trackRefresh) {
          useUI.getState().endRefreshRequest(
            refreshCycle,
            requestFailed
          );
        }
      });
    return () => controller.abort();
  }, [url, key, revision, userId, pollTick]);
  return state;
}
export function useCollection(resource, initial = {}) {
  const [query, setQuery] = useState({
    q: '',
    page: 1,
    limit: 20,
    sort: 'createdAt',
    order: 'desc',
    ...initial
  });
  const deferred = useDebounce(query.q),
    result = useData(`/${resource}`, {
      ...query,
      q: deferred
    });
  return {
    ...result,
    query,
    setQuery,
    filter: (key, value) => setQuery(q => ({
      ...q,
      [key]: value || undefined,
      page: 1
    })),
    search: value => setQuery(q => ({
      ...q,
      q: value,
      page: 1
    }))
  };
}
