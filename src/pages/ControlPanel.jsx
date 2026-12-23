import { Fragment, useState, useEffect, useRef } from 'react';
import { useGameState } from '../hooks/useGameState.js';
import { createAudioMeter } from '../utils/audioMeter.js';

// === ВРЕМЕННАЯ ЭМУЛЯЦИЯ МИКРОФОНА (выключена) ===
const USE_FAKE_MIC = false;

function createFakeAudioMeter(sensitivity = 1) {
  const startTime = Date.now();
  const duration = 15000;
  return {
    getLevel() {
      const t = Date.now() - startTime;
      const progress = Math.min(1, t / duration);
      const envelope = Math.sin(Math.PI * progress);
      const noise = (Math.random() - 0.5) * 50;
      const raw = Math.max(0, Math.min(100, Math.round(envelope * 90 + noise)));
      return Math.max(0, Math.min(100, Math.round(raw * sensitivity)));
    },
    stop() {},
  };
}
// === КОНЕЦ ВРЕМЕННОЙ ЭМУЛЯЦИИ ===

// Веса гибридной метрики: 0.5*пик + 0.5*среднее
const PEAK_WEIGHT = 0.5;
const AVG_WEIGHT = 0.5;

const formatDb = (value) => `${Math.round(value || 0)} дБ`;

export default function ControlPanel({ showProjectorButton = false }) {
  const { state, loaded, connected, updateState, initSession } = useGameState();

  const [isMeasuring, setIsMeasuring] = useState(false);
  const [isCountingDown, setIsCountingDown] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [liveLevel, setLiveLevel] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);
  const [newName, setNewName] = useState('');
  const [roomReady, setRoomReady] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const meterRef = useRef(null);
  const intervalRef = useRef(null);
  const countdownRef = useRef(null);
  const peakRef = useRef(0);
  const sumRef = useRef(0);
  const countRef = useRef(0);
  const startingRef = useRef(false);
  const initOnceRef = useRef(false);
  const lastSentRef = useRef({ level: 0, ts: 0 });

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (initOnceRef.current) return;
    initOnceRef.current = true;

    if (state === null) {
      initSession({
        phase: 'idle',
        participants: [],
        activeParticipantId: null,
        durationSec: 10,
        liveLevel: 0,
        sensitivity: 1,
      });
    }
    setRoomReady(true);
  }, [loaded, state, initSession]);

  // Остановить микрофон при размонтировании
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (meterRef.current) meterRef.current.stop();
    };
  }, []);

  if (!loaded || !roomReady) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Загрузка…</div>;
  }

  if (state === null) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Инициализация комнаты…</div>;
  }

  const sensitivity = state.sensitivity ?? 1;

  async function startMeasurement() {
    if (!state.participants?.length) {
      alert('Сначала добавьте хотя бы одного участника');
      return;
    }
    if (isMeasuring || isCountingDown || startingRef.current) return;

    startingRef.current = true;

    // 1) Запрашиваем микрофон сразу по нажатию кнопки
    let meter;
    try {
      meter = USE_FAKE_MIC
        ? createFakeAudioMeter(sensitivity)
        : await createAudioMeter();
    } catch (err) {
      startingRef.current = false;
      alert(
        'Не удалось получить доступ к микрофону.\nУбедитесь, что сайт открыт по HTTPS и разрешение на микрофон дано.'
      );
      console.error(err);
      return;
    }
    startingRef.current = false;

    meterRef.current = meter;
    peakRef.current = 0;
    sumRef.current = 0;
    countRef.current = 0;
    setPeakLevel(0);
    setLiveLevel(0);

    // 2) Запускаем обратный отсчёт 3-2-1
    setIsCountingDown(true);
    setCountdown(3);
    await updateState({ phase: 'countdown', liveLevel: 0 });

    let c = 3;
    countdownRef.current = setInterval(async () => {
      c -= 1;
      if (c > 0) {
        setCountdown(c);
      } else {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
        setIsCountingDown(false);
        setCountdown(0);
        await actuallyStart();
      }
    }, 1000);
  }

  async function actuallyStart() {
    try {
      // Микрофон уже открыт в startMeasurement; на всякий случай fallback
      if (!meterRef.current) {
        meterRef.current = USE_FAKE_MIC
          ? createFakeAudioMeter(sensitivity)
          : await createAudioMeter();
      }

      peakRef.current = 0;
      sumRef.current = 0;
      countRef.current = 0;
      setPeakLevel(0);
      setLiveLevel(0);
      setIsMeasuring(true);
      setTimeLeft(state.durationSec);

      lastSentRef.current = { level: 0, ts: 0 };
      await updateState({
        phase: 'measuring',
        liveLevel: 0,
        startedAt: Date.now(),
      });

      const startTime = Date.now();
      intervalRef.current = setInterval(async () => {
        if (!meterRef.current) return;
        const level = meterRef.current.getLevel();

        // Гибрид: накапливаем сумму и количество для среднего
        sumRef.current += level;
        countRef.current += 1;
        if (level > peakRef.current) peakRef.current = level;

        setLiveLevel(level);
        setPeakLevel(peakRef.current);

        const now = Date.now();
        const last = lastSentRef.current;
        if (now - last.ts > 500 && Math.abs(level - last.level) > 3) {
          lastSentRef.current = { level, ts: now };
          updateState({ liveLevel: level });
        }

        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, state.durationSec - Math.floor(elapsed / 1000));
        setTimeLeft(remaining);

        if (elapsed >= state.durationSec * 1000) stopMeasurement();
      }, 100);
    } catch (err) {
      alert(
        'Не удалось получить доступ к микрофону.\nУбедитесь, что сайт открыт по HTTPS и разрешение на микрофон дано.'
      );
      console.error(err);
    }
  }

  async function stopMeasurement() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (meterRef.current) {
      meterRef.current.stop();
      meterRef.current = null;
    }
    setIsMeasuring(false);
    setIsCountingDown(false);

    // Гибридная метрика: пик + среднее
    const peak = peakRef.current;
    const avg = countRef.current > 0 ? sumRef.current / countRef.current : 0;
    const finalScore = Math.max(
      0,
      Math.min(100, Math.round(peak * PEAK_WEIGHT + avg * AVG_WEIGHT))
    );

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

  async function testMic() {
    try {
      const meter = USE_FAKE_MIC
        ? createFakeAudioMeter(sensitivity)
        : await createAudioMeter();
      let peak = 0;
      const start = Date.now();
      await new Promise((resolve) => {
        const iv = setInterval(() => {
          const lvl = meter.getLevel();
          if (lvl > peak) peak = lvl;
          setLiveLevel(lvl);
          setPeakLevel(peak);
          if (Date.now() - start > 4000) {
            clearInterval(iv);
            meter.stop();
            resolve();
          }
        }, 100);
      });
      setLiveLevel(0);
      setPeakLevel(0);
      alert(`Тест микрофона завершён. Пик: ${formatDb(peak)}`);
    } catch (err) {
      alert('Не удалось получить доступ к микрофону.');
    }
  }

  function selectParticipant(id) {
    if (isMeasuring || isCountingDown) return;
    updateState({ activeParticipantId: id, phase: 'idle' });
  }

  function addParticipant() {
    const name = newName.trim();
    if (!name) return;
    const nextId = state.participants?.length
      ? Math.max(...state.participants.map((p) => p.id)) + 1
      : 0;
    const updated = [...(state.participants || []), { id: nextId, name, score: 0 }];
    updateState({
      participants: updated,
      activeParticipantId: state.activeParticipantId ?? nextId,
    });
    setNewName('');
  }

  function removeParticipant(id) {
    if (isMeasuring || isCountingDown) return;
    const updated = state.participants.filter((p) => p.id !== id);
    const activeId =
      state.activeParticipantId === id
        ? updated[0]?.id ?? null
        : state.activeParticipantId;
    updateState({ participants: updated, activeParticipantId: activeId });
  }

  function resetScores() {
    if (isMeasuring || isCountingDown) return;
    const updated = (state.participants || []).map((p) => ({ ...p, score: 0 }));
    updateState({ participants: updated, phase: 'idle', lastResult: null });
  }

  function resetAll() {
    if (isMeasuring || isCountingDown) return;
    if (!confirm('Удалить всех участников и сбросить результаты?')) return;
    initSession({
      phase: 'idle',
      participants: [],
      activeParticipantId: null,
      durationSec: state.durationSec || 10,
      liveLevel: 0,
      sensitivity: state.sensitivity ?? 1,
    });
  }

  function openProjector() {
    const w = window.open('/projector', 'projector', 'width=1920,height=1080');
    if (w) w.focus();
  }

  const sorted = [...(state.participants || [])].sort((a, b) => b.score - a.score);
  const isResultsShown = state.phase === 'final' || state.phase === 'result';
  const displayParticipants = isResultsShown ? sorted : (state.participants || []);

  return (
    <div style={page}>
      <div style={header}>
        <h1 style={{ fontSize: '1.4rem' }}>Панель управления</h1>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ ...badge, color: isOnline ? '#4ade80' : '#f87171' }}>
            ● {isOnline ? 'online' : 'offline'}
          </span>
          <span style={badge}>{USE_FAKE_MIC ? '🎭 эмуляция' : '🎤 микрофон'}</span>
        </div>
      </div>

      {!connected && (
        <div style={offlineBanner}>Нет связи с Firebase. Проверьте интернет.</div>
      )}

      {showProjectorButton && (
        <button onClick={openProjector} style={projectorBtn}>
          🖥 Открыть Проектор
        </button>
      )}

      {/* ===== Блок замера ===== */}
      <div style={measureBox}>
        {isCountingDown ? (
          <>
            <div style={{ fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>
              Приготовьтесь…
            </div>
            <div style={{ fontSize: '5rem', fontWeight: 900, color: '#fbbf24', lineHeight: 1 }}>
              {countdown}
            </div>
          </>
        ) : !isMeasuring ? (
          <button
            onClick={startMeasurement}
            disabled={state.phase === 'final' || !state.participants?.length}
            style={{
              ...startBtn,
              opacity: state.phase === 'final' || !state.participants?.length ? 0.5 : 1,
              cursor:
                state.phase === 'final' || !state.participants?.length
                  ? 'not-allowed'
                  : 'pointer',
            }}
          >
            🎤 Старт замера ({state.durationSec} сек)
          </button>
        ) : (
          <>
            <div style={{ fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>
              Уровень сигнала
            </div>
            <div
              style={{
                height: '32px',
                background: '#0f172a',
                borderRadius: '999px',
                overflow: 'hidden',
                marginBottom: '0.5rem',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.max(0, Math.min(100, liveLevel))}%`,
                  background: 'linear-gradient(90deg, #16a34a, #facc15, #ef4444)',
                  transition: 'width 0.15s ease-out',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#94a3b8' }}>
              <span>
                Уровень: <b style={{ color: '#fbbf24' }}>{formatDb(liveLevel)}</b>
              </span>
              <span>
                Пик: <b style={{ color: '#a5b4fc' }}>{formatDb(peakLevel)}</b>
              </span>
            </div>

            <button onClick={stopMeasurement} style={stopBtn}>
              ⏹ Стоп
            </button>
          </>
        )}
      </div>

      {/* ===== Участники ===== */}
      <div style={{ marginBottom: '1rem' }}>
        <div style={label}>Участники</div>

        {displayParticipants.length ? (
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            {displayParticipants.map((p, idx) => {
              const isActive = p.id === state.activeParticipantId;
              const isVoted = (p.score || 0) > 0;
              const showDivider = idx === 10 && displayParticipants.length > 10;

              return (
                <Fragment key={p.id}>
                  {showDivider && (
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        margin: '0.25rem 0',
                        color: '#64748b',
                        fontSize: '0.75rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                      }}
                    >
                      <div style={{ flex: 1, height: '1px', background: 'rgba(148,163,184,0.35)' }} />
                      <span>Топ-10</span>
                      <div style={{ flex: 1, height: '1px', background: 'rgba(148,163,184,0.35)' }} />
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      disabled={isMeasuring || isCountingDown}
                      onClick={() => selectParticipant(p.id)}
                      style={{
                        flex: 1,
                        padding: '0.9rem 1rem',
                        border: isActive ? '2px solid #6366f1' : '2px solid #334155',
                        background: isActive ? '#312e81' : '#1e293b',
                        color: 'white',
                        borderRadius: '0.75rem',
                        cursor: isMeasuring || isCountingDown ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        {isResultsShown ? `#${idx + 1} ` : isActive && '▶ '}
                        {p.name}
                        {isVoted && (
                          <span
                            title="Уже проголосовали"
                            style={{
                              color: '#22c55e',
                              fontWeight: 900,
                              fontSize: '1.1em',
                              lineHeight: 1,
                              textShadow: '0 0 8px rgba(34,197,94,0.6)',
                            }}
                          >
                            ✓
                          </span>
                        )}
                      </span>
                      <span
                        style={{
                          fontWeight: 'bold',
                          color: isVoted ? '#22c55e' : '#a5b4fc',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isVoted ? formatDb(p.score) : '—'}
                      </span>
                    </button>
                    <button
                      disabled={isMeasuring || isCountingDown}
                      onClick={() => removeParticipant(p.id)}
                      style={removeBtn}
                      title="Удалить"
                    >
                      ✕
                    </button>
                  </div>
                </Fragment>
              );
            })}
          </div>
        ) : (
          <p style={{ color: '#64748b', fontSize: '0.9rem' }}>Пока никого нет.</p>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
          <input
            placeholder="Имя нового участника"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addParticipant()}
            style={inputStyle}
          />
          <button onClick={addParticipant} style={addBtn}>+ Добавить</button>
        </div>
      </div>

      {/* ===== Текущий рейтинг ===== */}
      {sorted.length > 0 && (
        <div style={{ marginBottom: '1rem' }}>
          <div style={label}>Текущий рейтинг</div>
          <div style={{ display: 'grid', gap: '0.4rem' }}>
            {sorted.map((p, idx) => (
              <Fragment key={p.id}>
                {idx === 10 && sorted.length > 10 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      margin: '0.2rem 0',
                      color: '#64748b',
                      fontSize: '0.7rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                    }}
                  >
                    <div style={{ flex: 1, height: '1px', background: 'rgba(148,163,184,0.3)' }} />
                    <span>Топ-10</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(148,163,184,0.3)' }} />
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                  <span style={{ width: '1.5rem', color: '#64748b' }}>#{idx + 1}</span>
                  <span style={{ width: '7rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  <div style={{ flex: 1, height: '8px', background: '#1e293b', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(0, Math.min(100, p.score || 0))}%`,
                        background: 'linear-gradient(90deg, #16a34a, #facc15, #ef4444)',
                      }}
                    />
                  </div>
                  <span
                    style={{
                      width: '4.2rem',
                      textAlign: 'right',
                      color: '#a5b4fc',
                      fontWeight: 'bold',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatDb(p.score)}
                  </span>
                </div>
              </Fragment>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button onClick={() => updateState({ phase: 'idle' })} style={secondaryBtn}>В ожидание</button>
        <button onClick={resetScores} style={secondaryBtn}>Сбросить результаты</button>
        <button onClick={resetAll} style={dangerBtn}>Очистить всё</button>
        <button onClick={() => updateState({ phase: 'final' })} style={primaryBtn}>🏆 Финал</button>
      </div>

      {/* ===== Нижний блок: длительность над чувствительностью ===== */}
      <div
        style={{
          marginTop: '2rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div style={label}>Длительность</div>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          {[5, 10, 15].map((d) => (
            <button
              key={d}
              disabled={isMeasuring || isCountingDown}
              onClick={() => updateState({ durationSec: d })}
              style={{
                flex: 1,
                padding: '0.7rem',
                border: state.durationSec === d ? '2px solid #6366f1' : '2px solid #334155',
                background: state.durationSec === d ? '#312e81' : '#1e293b',
                color: 'white',
                borderRadius: '0.5rem',
                cursor: isMeasuring || isCountingDown ? 'not-allowed' : 'pointer',
                fontWeight: state.durationSec === d ? 'bold' : 'normal',
              }}
            >
              {d} сек
            </button>
          ))}
        </div>

        <div style={label}>
          Чувствительность микрофона: <b style={{ color: '#a5b4fc' }}>{sensitivity.toFixed(1)}</b>
        </div>
        <input
          type="range"
          min="0.5"
          max="3"
          step="0.1"
          value={sensitivity}
          disabled={isMeasuring || isCountingDown}
          onChange={(e) => updateState({ sensitivity: parseFloat(e.target.value) })}
          style={{ width: '100%' }}
        />
        <button
          onClick={testMic}
          disabled={isMeasuring || isCountingDown}
          style={{ ...secondaryBtn, width: '100%', marginTop: '0.5rem' }}
        >
          🎧 Тест микрофона (4 сек)
        </button>
      </div>
    </div>
  );
}

/* ============ СТИЛИ ============ */

const page = { padding: '1rem', maxWidth: '720px', margin: '0 auto', minHeight: '100vh' };
const header = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' };
const badge = { fontSize: '0.75rem', padding: '0.25rem 0.6rem', borderRadius: '999px', background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' };
const offlineBanner = { padding: '0.6rem 1rem', background: '#7f1d1d', color: 'white', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.9rem' };
const label = { fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '0.5rem' };
const measureBox = { padding: '1rem', background: '#1e293b', borderRadius: '0.75rem', border: '1px solid #334155', marginBottom: '1rem' };
const timerDisplay = { fontSize: '3rem', fontWeight: 900, textAlign: 'center', color: '#fbbf24', lineHeight: 1, marginBottom: '0.5rem' };
const progressBarOuter = { height: '12px', background: '#0f172a', borderRadius: '999px', overflow: 'hidden' };
const progressBarInner = { height: '100%', transition: 'width 0.25s linear' };

const inputStyle = {
  flex: 1,
  padding: '0.75rem',
  fontSize: '1rem',
  border: '2px solid #facc15',
  background: '#1e293b',
  color: 'white',
  borderRadius: '0.5rem',
  outline: 'none',
};

const addBtn = { padding: '0.75rem 1rem', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' };
const removeBtn = { padding: '0 0.75rem', background: '#7f1d1d', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' };
const projectorBtn = { width: '100%', padding: '0.9rem', fontSize: '1rem', background: '#0ea5e9', color: 'white', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: 'bold', marginBottom: '1rem' };
const startBtn = { width: '100%', padding: '1.25rem', fontSize: '1.2rem', background: '#10b981', color: 'white', border: 'none', borderRadius: '0.75rem', fontWeight: 'bold' };
const stopBtn = { width: '100%', padding: '1rem', marginTop: '0.75rem', fontSize: '1.1rem', background: '#ef4444', color: 'white', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: 'bold' };
const primaryBtn = { flex: 1, padding: '0.75rem', background: '#8b5cf6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', minWidth: '120px' };
const secondaryBtn = { flex: 1, padding: '0.75rem', background: '#334155', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', minWidth: '120px' };
const dangerBtn = { flex: 1, padding: '0.75rem', background: '#b91c1c', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', minWidth: '120px' };
