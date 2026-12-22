import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGameState } from '../hooks/useGameState.js';
import { createAudioMeter } from '../utils/audioMeter.js';

export default function HostPanel() {
  const [params] = useSearchParams();
  const sessionId = params.get('session');
  const { state, updateState, initSession } = useGameState(sessionId);

  const [isMeasuring, setIsMeasuring] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [liveLevel, setLiveLevel] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);

  const meterRef = useRef(null);
  const intervalRef = useRef(null);
  const peakRef = useRef(0);

  useEffect(() => {
    if (sessionId && state === null) {
      initSession({
        phase: 'idle',
        participants: [
          { id: 0, name: 'Участник №1', score: 0 },
          { id: 1, name: 'Участник №2', score: 0 },
          { id: 2, name: 'Участник №3', score: 0 },
        ],
        activeParticipantId: 0,
        durationSec: 10,
        liveLevel: 0,
      });
    }
  }, [sessionId, state, initSession]);

  if (!sessionId) return <Center>Откройте через главную страницу</Center>;
  if (!state) return <Center>Загрузка…</Center>;

  async function startMeasurement() {
    try {
      const meter = await createAudioMeter();
      meterRef.current = meter;
      peakRef.current = 0;
      setPeakLevel(0);
      setIsMeasuring(true);
      setTimeLeft(state.durationSec);

      await updateState({ phase: 'measuring', liveLevel: 0 });

      const startTime = Date.now();
      let ticks = 0;

      intervalRef.current = setInterval(async () => {
        if (!meterRef.current) return;
        const level = meterRef.current.getLevel();
        if (level > peakRef.current) peakRef.current = level;
        setLiveLevel(level);
        setPeakLevel(peakRef.current);

        ticks++;
        if (ticks % 3 === 0) updateState({ liveLevel: level });

        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, state.durationSec - Math.floor(elapsed / 1000));
        setTimeLeft(remaining);

        if (elapsed >= state.durationSec * 1000) stopMeasurement();
      }, 100);
    } catch (err) {
      alert('Не удалось получить доступ к микрофону.\nУбедитесь, что сайт открыт по HTTPS и разрешение на микрофон дано.');
      console.error(err);
    }
  }

  async function stopMeasurement() {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    if (meterRef.current) { meterRef.current.stop(); meterRef.current = null; }
    setIsMeasuring(false);

    const finalScore = peakRef.current;
    const updated = state.participants.map((p) =>
      p.id === state.activeParticipantId ? { ...p, score: finalScore } : p
    );
    await updateState({
      phase: 'result',
      participants: updated,
      liveLevel: 0,
      lastResult: { participantId: state.activeParticipantId, score: finalScore },
    });
  }

  function selectParticipant(id) {
    if (isMeasuring) return;
    updateState({ activeParticipantId: id, phase: 'idle' });
  }

  return (
    <div style={{ padding: '1rem', maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.4rem', marginBottom: '0.25rem' }}>Пульт ведущего</h1>
      <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '1rem' }}>
        Сессия: <b style={{ color: '#a5b4fc' }}>{sessionId}</b>
      </p>

      <div style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginBottom: '0.5rem', fontSize: '1rem' }}>Участники</h3>
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {state.participants.map((p) => (
            <button
              key={p.id}
              disabled={isMeasuring}
              onClick={() => selectParticipant(p.id)}
              style={{
                padding: '1rem',
                fontSize: '1rem',
                border: p.id === state.activeParticipantId ? '2px solid #6366f1' : '2px solid #334155',
                background: p.id === state.activeParticipantId ? '#312e81' : '#1e293b',
                color: 'white',
                borderRadius: '0.75rem',
                cursor: isMeasuring ? 'not-allowed' : 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{p.name}</span>
              <span style={{ fontWeight: 'bold', color: '#a5b4fc' }}>{p.score > 0 ? `${p.score}%` : '—'}</span>
            </button>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginBottom: '0.5rem', fontSize: '1rem' }}>Длительность</h3>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {[5, 10, 15].map((d) => (
            <button
              key={d}
              disabled={isMeasuring}
              onClick={() => updateState({ durationSec: d })}
              style={{
                flex: 1,
                padding: '0.75rem',
                fontSize: '1rem',
                border: state.durationSec === d ? '2px solid #6366f1' : '2px solid #334155',
                background: state.durationSec === d ? '#312e81' : '#1e293b',
                color: 'white',
                borderRadius: '0.75rem',
                cursor: isMeasuring ? 'not-allowed' : 'pointer',
              }}
            >
              {d} сек
            </button>
          ))}
        </div>
      </div>

      {!isMeasuring ? (
        <button onClick={startMeasurement} disabled={state.phase === 'final'} style={startBtn}>
          🎤 Старт замера
        </button>
      ) : (
        <button onClick={stopMeasurement} style={stopBtn}>
          ⏹ Стоп ({timeLeft}с)
        </button>
      )}

      {isMeasuring && (
        <div style={{ marginTop: '1rem' }}>
          <div style={{ height: '24px', background: '#334155', borderRadius: '999px', overflow: 'hidden', marginBottom: '0.5rem' }}>
            <div style={{ height: '100%', width: `${liveLevel}%`, background: 'linear-gradient(90deg, #10b981, #f59e0b, #ef4444)', transition: 'width 0.1s' }} />
          </div>
          <div style={{ fontSize: '0.9rem', color: '#94a3b8' }}>Пик: {peakLevel}%</div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
        <button onClick={() => updateState({ phase: 'idle' })} style={secondaryBtn}>
          В ожидание
        </button>
        <button onClick={() => updateState({ phase: 'final' })} style={primaryBtn}>
          🏆 Финал
        </button>
      </div>
    </div>
  );
}

function Center({ children }) {
  return <div style={{ padding: '2rem', textAlign: 'center' }}>{children}</div>;
}

const startBtn = { width: '100%', padding: '1.25rem', fontSize: '1.2rem', background: '#10b981', color: 'white', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: 'bold' };
const stopBtn  = { width: '100%', padding: '1.25rem', fontSize: '1.2rem', background: '#ef4444', color: 'white', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: 'bold' };
const primaryBtn   = { flex: 1, padding: '0.75rem', background: '#8b5cf6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' };
const secondaryBtn = { flex: 1, padding: '0.75rem', background: '#334155', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' };
