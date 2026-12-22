import { useEffect, useState, useCallback } from 'react';
import { ref, onValue, update, set } from 'firebase/database';
import { db } from '../firebase.js';

export function useGameState(sessionId) {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    const r = ref(db, `sessions/${sessionId}`);
    const unsub = onValue(r, (snap) => {
      setState(snap.val());
      setConnected(true);
    });
    return () => unsub();
  }, [sessionId]);

  const updateState = useCallback((partial) => {
    if (!sessionId) return Promise.resolve();
    return update(ref(db, `sessions/${sessionId}`), partial);
  }, [sessionId]);

  const initSession = useCallback((initial) => {
    if (!sessionId) return Promise.resolve();
    return set(ref(db, `sessions/${sessionId}`), initial);
  }, [sessionId]);

  return { state, connected, updateState, initSession };
}
