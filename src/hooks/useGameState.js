import { useEffect, useState, useCallback } from 'react';
import { ref, onValue, update, set } from 'firebase/database';
import { db } from '../firebase.js';

const ROOM = 'default';

export function useGameState() {
  const [state, setState] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const r = ref(db, `sessions/${ROOM}`);
    const unsub = onValue(r, (snap) => {
      setState(snap.val());
      setLoaded(true);
      setConnected(true);
    });
    return () => unsub();
  }, []);

  const updateState = useCallback((partial) => {
    return update(ref(db, `sessions/${ROOM}`), partial);
  }, []);

  const initSession = useCallback((initial) => {
    return set(ref(db, `sessions/${ROOM}`), initial);
  }, []);

  return { state, loaded, connected, updateState, initSession };
}