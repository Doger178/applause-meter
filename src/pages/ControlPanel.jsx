import { Fragment, useState, useEffect, useRef } from 'react';
import { useGameState } from '../hooks/useGameState.js';
import { createAudioMeter } from '../utils/audioMeter.js';

// === ВРЕМЕННАЯ ЭМУЛЯЦИЯ МИКРОФОНА (выключена) ===
const USE_FAKE_MIC = false;

function createFakeAudioMeter(sensitivity = 1) {
  const startTime = Date.now();
  const duration = 15000;
  return {
    getRawValue() {
      const t = Date.now() - startTime;
      const progress = Math.min(1, t / duration);
      const envelope = Math.sin(Math.PI * progress);
      const noise = (Math.random() - 0.5) * 50;
      return Math.max(0, Math.min(100, Math.round(envelope * 90 + noise)));
    },
    getLevel() {
      const raw = this.getRawValue();
      return Math.max(
        0,
        Math.min(100, Math.round(raw * sensitivity * 10) / 10)
      );
    },
    stop() {},
  };
}
// === КОНЕЦ ВРЕМЕННОЙ ЭМУЛЯЦИИ ===

// Веса гибридной метрики: 0.5*пик + 0.5*среднее
const PEAK_WEIGHT = 0.5;
const AVG_WEIGHT = 0.5;

// Калибровка
const CALIB_DURATION = 7;
const CALIB_TARGET = 85;
const CALIB_MIN_RAW = 2;
const SENS_MIN = 0.1;
const SENS_MAX = 50;

const formatDb = (value) => `${(Number(value) || 0).toFixed(1)} дБ`;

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

  const [calibCount, setCalibCount] = useState(0);
  const [calibTimeLeft, setCalibTimeLeft] = useState(0);
  const [calibLive, setCalibLive] = useState(0);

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
        calibDurationSec: CALIB_DURATION,
      });
    }
    setRoomReady(true);
  }, [loaded, state, initSession]);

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
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        Инициализация комнаты…
      </div>
    );
  }

  const sensitivity = state.sensitivity ?? 1;
  const phase = state.phase || 'idle';

  const isCalibCountdown = phase === 'calib_countdown';
  const isCalibMeasuring = phase === 'calib_measuring';
  const isCalibResult = phase === 'calib_result';
  const isCalibrating = isCalibCountdown || isCalibMeasuring;
  const isFinalShown = phase === 'final';
  const isCalculatingPhase = phase === 'calculating';

  const busy =
    isMeasuring || isCountingDown || isCalibrating || isCalculatingPhase;

  const calibrationDone = Boolean(state.lastCalib?.ok);

  const participants = state.participants || [];
  const allVoted =
    participants.length > 0 && participants.every((p) => (p.score || 0) > 0);

  const lockParticipants = allVoted || isFinalShown || isCalculatingPhase;

  async function showResults() {
    if (busy || isCalculatingPhase || isFinalShown) return;
    if (!allVoted) return;
    await updateState({ phase: 'calculating', liveLevel: 0, startedAt: null });
  }

  async function showFinal() {
    await updateState({ phase: 'final', liveLevel: 0, startedAt: null });
  }

  async function startMeasurement() {
    if (!calibrationDone) {
      alert('Сначала пройдите калибровку по залу');
      return;
    }
    if (!participants.length) {
      alert('Сначала добавьте хотя бы одного участника');
      return;
    }
    if (busy || startingRef.current) return;

    startingRef.current = true;

    let meter;
    try {
      meter = USE_FAKE_MIC
        ? createFakeAudioMeter(sensitivity)
        : await createAudioMeter(sensitivity);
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

    setIsCountingDown(true);
    setCountdown(3);
    await updateState({ phase: 'countdown', liveLevel: 0, startedAt: null });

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
      if (!meterRef.current) {
        meterRef.current = USE_FAKE_MIC
          ? createFakeAudioMeter(sensitivity)
          : await createAudioMeter(sensitivity);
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

        sumRef.current += level;
        countRef.current += 1;
        if (level > peakRef.current) peakRef.current = level;

        setLiveLevel(level);
        setPeakLevel(peakRef.current);

        const now = Date.now();
        const last = lastSentRef.current;
        if (now - last.ts > 500 && Math.abs(level - last.level) > 2) {
          lastSentRef.current = { level, ts: now };
          updateState({ liveLevel: level });
        }

        const elapsed = Date.now() - startTime;
        const remaining = Math.max(
          0,
          state.durationSec - Math.floor(elapsed / 1000)
        );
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

    const peak = peakRef.current;
    const avg = countRef.current > 0 ? sumRef.current / countRef.current : 0;
    const rawScore = peak * PEAK_WEIGHT + avg * AVG_WEIGHT;
    const finalScore = Math.max(
      0,
      Math.min(100, Math.round(rawScore * 10) / 10)
    );

    const updated = participants.map((p) =>
      p.id === state.activeParticipantId ? { ...p, score: finalScore } : p
    );
    await updateState({
      phase: 'result',
      participants: updated,
      liveLevel: 0,
      startedAt: null,
      lastResult: {
        participantId: state.activeParticipantId,
        score: finalScore,
      },
    });
  }

  /* ============ КАЛИБРОВКА ============ */

  async function calibrateMic() {
    if (busy || startingRef.current) return;
    startingRef.current = true;

    let meter;
    try {
      meter = USE_FAKE_MIC
        ? createFakeAudioMeter(1)
        : await createAudioMeter(1);
    } catch (err) {
      startingRef.current = false;
      alert('Не удалось получить доступ к микрофону.\n' + (err?.message || ''));
      console.error(err);
      return;
    }
    startingRef.current = false;

    meterRef.current = meter;

    setCalibLive(0);
    setCalibCount(3);
    setCalibTimeLeft(CALIB_DURATION);

    await updateState({
      phase: 'calib_countdown',
      liveLevel: 0,
      startedAt: null,
      calibDurationSec: CALIB_DURATION,
      lastCalib: null,
    });

    let c = 3;
    countdownRef.current = setInterval(async () => {
      c -= 1;
      if (c > 0) {
        setCalibCount(c);
      } else {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
        setCalibCount(0);
        await startCalibMeasuring();
      }
    }, 1000);
  }

  async function startCalibMeasuring() {
    if (!meterRef.current) return;

    const startedAt = Date.now();
    let rawPeak = 0;

    await updateState({
      phase: 'calib_measuring',
      liveLevel: 0,
      startedAt,
    });

    intervalRef.current = setInterval(async () => {
      if (!meterRef.current) return;
      const raw = meterRef.current.getRawValue();
      if (raw > rawPeak) rawPeak = raw;

      const display = Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
      setCalibLive(display);

      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(
        0,
        CALIB_DURATION - Math.floor(elapsed / 1000)
      );
      setCalibTimeLeft(remaining);

      updateState({ liveLevel: display });

      if (elapsed >= CALIB_DURATION * 1000) {
        finishCalibration(rawPeak);
      }
    }, 100);
  }

  async function finishCalibration(rawPeak) {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (meterRef.current) {
      meterRef.current.stop();
      meterRef.current = null;
    }
    setCalibLive(0);

    const ok = rawPeak >= CALIB_MIN_RAW;

    let newSens = sensitivity;
    if (ok) {
      newSens = CALIB_TARGET / rawPeak;
      newSens = Math.max(SENS_MIN, Math.min(SENS_MAX, newSens));
      newSens = Math.round(newSens * 10) / 10;
    }

    const lastCalib = {
      rawPeak: Math.round(rawPeak * 10) / 10,
      newSens: ok ? newSens : null,
      ok,
      target: CALIB_TARGET,
      ts: Date.now(),
    };

    await updateState({
      phase: 'calib_result',
      liveLevel: 0,
      startedAt: null,
      lastCalib,
      ...(ok ? { sensitivity: newSens } : {}),
    });
  }

  async function cancelCalibration() {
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
    setCalibLive(0);
    setCalibCount(0);
    await updateState({ phase: 'idle', liveLevel: 0, startedAt: null });
  }

  async function testMic() {
    try {
      const meter = USE_FAKE_MIC
        ? createFakeAudioMeter(sensitivity)
        : await createAudioMeter(sensitivity);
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
    if (busy || lockParticipants) return;
    updateState({ activeParticipantId: id, phase: 'idle' });
  }

  function addParticipant() {
    const name = newName.trim();
    if (!name) return;
    const nextId = participants.length
      ? Math.max(...participants.map((p) => p.id)) + 1
      : 0;
    const updated = [...participants, { id: nextId, name, score: 0 }];
    updateState({
      participants: updated,
      activeParticipantId: state.activeParticipantId ?? nextId,
    });
    setNewName('');
  }

  function removeParticipant(id) {
    if (busy) return;
    const updated = participants.filter((p) => p.id !== id);
    const activeId =
      state.activeParticipantId === id
        ? updated[0]?.id ?? null
        : state.activeParticipantId;
    updateState({ participants: updated, activeParticipantId: activeId });
  }

  function resetScores() {
    if (busy) return;
    if (!confirm('Сбросить результаты всех участников?')) return;
    const updated = participants.map((p) => ({ ...p, score: 0 }));
    updateState({ participants: updated, phase: 'idle', lastResult: null });
  }

  function resetAll() {
    if (busy) return;
    if (!confirm('Удалить всех участников и сбросить результаты?')) return;
    initSession({
      phase: 'idle',
      participants: [],
      activeParticipantId: null,
      durationSec: state.durationSec || 10,
      liveLevel: 0,
      sensitivity: 1,
      calibDurationSec: CALIB_DURATION,
    });
  }

  function goIdle() {
    if (busy) return;
    updateState({ phase: 'idle', liveLevel: 0, startedAt: null });
  }

  function openProjector() {
    const w = window.open('/projector', 'projector', 'width=1920,height=1080');
    if (w) w.focus();
  }

  const sorted = [...participants].sort((a, b) => b.score - a.score);
  const displayParticipants = isFinalShown ? sorted : participants;

  const calcBtnStyle = {
    ...startBtn,
    background: '#f59e0b',
    color: '#1e293b',
  };

  const showResultsBtnStyle = {
    ...startBtn,
    background: '#ef4444',
    color: '#ffffff',
  };

  return (
    <div style={page}>
      <div style={header}>
        <h1 style={{ fontSize: '1.4rem' }}>Панель управления</h1>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ ...badge, color: isOnline ? '#4ade80' : '#f87171' }}>
            ● {isOnline ? 'online' : 'offline'}
          </span>
          <span style={badge}>
            {USE_FAKE_MIC ? '🎭 эмуляция' : '🎤 микрофон'}
          </span>
        </div>
      </div>

      {!connected && (
        <div style={offlineBanner}>
          Нет связи с Firebase. Проверьте интернет.
        </div>
      )}

      {showProjectorButton && (
        <button onClick={openProjector} style={projectorBtn}>
          🖥 Открыть Проектор
        </button>
      )}

      {/* ===== ВЕРХНИЙ БЛОК: калибровка / замер / результаты ===== */}
      <div style={measureBox}>
        {isCalibCountdown ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
              Калибровка — приготовьтесь шуметь…
            </div>
            <div
              style={{
                fontSize: '5rem',
                fontWeight: 900,
                color: '#fbbf24',
                lineHeight: 1,
              }}
            >
              {calibCount}
            </div>
          </>
        ) : isCalibMeasuring ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
              Калибровка — шумите громче! ({calibTimeLeft}с)
            </div>
            <div
              style={{
                fontSize: '3rem',
                fontWeight: 900,
                color: '#fbbf24',
                lineHeight: 1,
                marginBottom: '0.5rem',
              }}
            >
              {formatDb(calibLive)}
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
                  width: `${calibLive}%`,
                  background:
                    'linear-gradient(90deg, #16a34a, #facc15, #ef4444)',
                  transition: 'width 0.1s',
                }}
              />
            </div>
            <button onClick={cancelCalibration} style={stopBtn}>
              ⏹ Отменить
            </button>
          </>
        ) : isCalibResult && state.lastCalib ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
              Результат калибровки
            </div>
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 800,
                marginBottom: '0.25rem',
              }}
            >
              Пик: {formatDb(state.lastCalib.rawPeak)}
            </div>
            {state.lastCalib.ok ? (
              <div
                style={{
                  color: '#4ade80',
                  fontWeight: 700,
                  marginBottom: '0.75rem',
                }}
              >
                ✓ Чувствительность:{' '}
                {Number(state.lastCalib.newSens).toFixed(1)}
              </div>
            ) : (
              <div
                style={{
                  color: '#f87171',
                  fontWeight: 700,
                  marginBottom: '0.75rem',
                }}
              >
                ✕ Зал слишком тихий ({formatDb(state.lastCalib.rawPeak)} &lt;{' '}
                {CALIB_MIN_RAW}). Повторите.
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button onClick={calibrateMic} style={secondaryBtn}>
                🔁 Повторить калибровку
              </button>
              <button
                onClick={() => updateState({ phase: 'idle', liveLevel: 0 })}
                style={primaryBtn}
              >
                Готово
              </button>
            </div>
          </>
        ) : isCountingDown ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
              Приготовьтесь…
            </div>
            <div
              style={{
                fontSize: '5rem',
                fontWeight: 900,
                color: '#fbbf24',
                lineHeight: 1,
              }}
            >
              {countdown}
            </div>
          </>
        ) : isMeasuring ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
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
                  background:
                    'linear-gradient(90deg, #16a34a, #facc15, #ef4444)',
                  transition: 'width 0.15s ease-out',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.9rem',
                color: '#94a3b8',
              }}
            >
              <span>
                Уровень:{' '}
                <b style={{ color: '#fbbf24' }}>{formatDb(liveLevel)}</b>
              </span>
              <span>
                Пик: <b style={{ color: '#a5b4fc' }}>{formatDb(peakLevel)}</b>
              </span>
            </div>

            <button onClick={stopMeasurement} style={stopBtn}>
              ⏹ Стоп
            </button>
          </>
        ) : !calibrationDone ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#fca5a5',
                marginBottom: '0.5rem',
              }}
            >
              Сначала пройдите калибровку по залу
            </div>
            <button
              onClick={calibrateMic}
              disabled={busy}
              style={{
                ...startBtn,
                background: 'rgba(239,68,68,0.14)',
                border: '2px solid #ef4444',
                color: '#fecaca',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.25rem',
                lineHeight: 1.2,
              }}
            >
              <span>🎚 Калибровка по залу</span>
              <span style={{ fontSize: '0.9em', opacity: 0.85 }}>
                ({CALIB_DURATION} сек) · СТАРТ
              </span>
            </button>
          </>
        ) : isCalculatingPhase ? (
          <>
            <div
              style={{
                fontSize: '0.95rem',
                color: '#a5b4fc',
                marginBottom: '0.5rem',
              }}
            >
              Подсчитываем результат…
            </div>
            <button onClick={showFinal} style={showResultsBtnStyle}>
              🏆 Показать результаты
            </button>
          </>
        ) : isFinalShown ? (
          <div
            style={{
              fontSize: '0.95rem',
              color: '#a5b4fc',
              padding: '0.75rem 0',
            }}
          >
            🏆 Результаты показаны на экране
          </div>
        ) : allVoted ? (
          <>
            <div
              style={{
                fontSize: '0.9rem',
                color: '#94a3b8',
                marginBottom: '0.5rem',
              }}
            >
              Все участники измерены
            </div>
            <button
              onClick={showResults}
              disabled={busy}
              style={calcBtnStyle}
            >
              📊 Экран подсчета
            </button>
          </>
        ) : (
          <button
            onClick={startMeasurement}
            disabled={!participants.length || busy}
            style={{
              ...startBtn,
              opacity: !participants.length ? 0.5 : 1,
              cursor: !participants.length ? 'not-allowed' : 'pointer',
            }}
          >
            🎤 Старт замера ({state.durationSec} сек)
          </button>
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
              const showDivider =
                idx === 10 && displayParticipants.length > 10;
              const participantLocked = busy || lockParticipants;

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
                      <div
                        style={{
                          flex: 1,
                          height: '1px',
                          background: 'rgba(148,163,184,0.35)',
                        }}
                      />
                      <span>Топ-10</span>
                      <div
                        style={{
                          flex: 1,
                          height: '1px',
                          background: 'rgba(148,163,184,0.35)',
                        }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      disabled={participantLocked}
                      onClick={() => selectParticipant(p.id)}
                      style={{
                        flex: 1,
                        padding: '0.9rem 1rem',
                        border: isActive
                          ? '2px solid #6366f1'
                          : '2px solid #334155',
                        background: isActive ? '#312e81' : '#1e293b',
                        color: 'white',
                        borderRadius: '0.75rem',
                        cursor: participantLocked ? 'not-allowed' : 'pointer',
                        opacity: lockParticipants ? 0.7 : 1,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                        }}
                      >
                        {isFinalShown ? `#${idx + 1} ` : isActive && '▶ '}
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
                      disabled={busy}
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
          <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
            Пока никого нет.
          </p>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
          <input
            placeholder="Имя нового участника"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addParticipant()}
            style={inputStyle}
          />
          <button onClick={addParticipant} style={addBtn}>
            + Добавить
          </button>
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
                    <div
                      style={{
                        flex: 1,
                        height: '1px',
                        background: 'rgba(148,163,184,0.3)',
                      }}
                    />
                    <span>Топ-10</span>
                    <div
                      style={{
                        flex: 1,
                        height: '1px',
                        background: 'rgba(148,163,184,0.3)',
                      }}
                    />
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.9rem',
                  }}
                >
                  <span style={{ width: '1.5rem', color: '#64748b' }}>
                    #{idx + 1}
                  </span>
                  <span
                    style={{
                      width: '7rem',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.name}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: '8px',
                      background: '#1e293b',
                      borderRadius: '999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(
                          0,
                          Math.min(100, p.score || 0)
                        )}%`,
                        background:
                          'linear-gradient(90deg, #16a34a, #facc15, #ef4444)',
                      }}
                    />
                  </div>
                  <span
                    style={{
                      width: '4.6rem',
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
        <button disabled={busy} onClick={goIdle} style={secondaryBtn}>
          В ожидание
        </button>
        <button disabled={busy} onClick={resetScores} style={secondaryBtn}>
          Сбросить результаты
        </button>
        <button disabled={busy} onClick={resetAll} style={dangerBtn}>
          Очистить всё
        </button>
        <button
          disabled={busy}
          onClick={() => updateState({ phase: 'final' })}
          style={primaryBtn}
        >
          🏆 Финал
        </button>
      </div>

      {/* ===== Нижний блок ===== */}
      <div
        style={{
          marginTop: '2rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div style={label}>Длительность</div>
        <div
          style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}
        >
          {[5, 7, 10].map((d) => (
            <button
              key={d}
              disabled={busy}
              onClick={() => updateState({ durationSec: d })}
              style={{
                flex: 1,
                padding: '0.7rem',
                border:
                  state.durationSec === d
                    ? '2px solid #6366f1'
                    : '2px solid #334155',
                background: state.durationSec === d ? '#312e81' : '#1e293b',
                color: 'white',
                borderRadius: '0.5rem',
                cursor: busy ? 'not-allowed' : 'pointer',
                fontWeight: state.durationSec === d ? 'bold' : 'normal',
              }}
            >
              {d} сек
            </button>
          ))}
        </div>

        <div style={label}>
          Чувствительность микрофона:{' '}
          <b style={{ color: '#a5b4fc' }}>{sensitivity.toFixed(1)}</b>
        </div>
        <input
          type="range"
          min={SENS_MIN}
          max={SENS_MAX}
          step="0.1"
          value={Math.max(SENS_MIN, Math.min(SENS_MAX, sensitivity))}
          disabled={busy}
          onChange={(e) =>
            updateState({ sensitivity: parseFloat(e.target.value) })
          }
          style={{ width: '100%' }}
        />

        <button
          onClick={calibrateMic}
          disabled={busy}
          style={{
            ...secondaryBtn,
            width: '100%',
            marginTop: '0.5rem',
            border: calibrationDone
              ? '2px solid #22c55e'
              : '2px solid #ef4444',
            background: calibrationDone
              ? 'rgba(34,197,94,0.12)'
              : 'rgba(239,68,68,0.10)',
            color: calibrationDone ? '#bbf7d0' : '#fecaca',
          }}
        >
          🔄 Калибровать заново ({CALIB_DURATION} сек)
        </button>

        <button
          onClick={testMic}
          disabled={busy}
          style={{ ...secondaryBtn, width: '100%', marginTop: '0.5rem' }}
        >
          🎧 Тест микрофона (4 сек)
        </button>
      </div>
    </div>
  );
}

/* ============ СТИЛИ ============ */

const page = {
  padding: '1rem',
  maxWidth: '720px',
  margin: '0 auto',
  minHeight: '100vh',
};
const header = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: '1rem',
};
const badge = {
  fontSize: '0.75rem',
  padding: '0.25rem 0.6rem',
  borderRadius: '999px',
  background: '#1e293b',
  color: '#94a3b8',
  border: '1px solid #334155',
};
const offlineBanner = {
  padding: '0.6rem 1rem',
  background: '#7f1d1d',
  color: 'white',
  borderRadius: '0.5rem',
  marginBottom: '1rem',
  fontSize: '0.9rem',
};
const label = {
  fontSize: '0.8rem',
  color: '#94a3b8',
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  marginBottom: '0.5rem',
};
const measureBox = {
  padding: '1rem',
  background: '#1e293b',
  borderRadius: '0.75rem',
  border: '1px solid #334155',
  marginBottom: '1rem',
};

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

const addBtn = {
  padding: '0.75rem 1rem',
  background: '#3b82f6',
  color: 'white',
  border: 'none',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  fontWeight: 'bold',
};
const removeBtn = {
  padding: '0 0.75rem',
  background: '#7f1d1d',
  color: 'white',
  border: 'none',
  borderRadius: '0.5rem',
  cursor: 'pointer',
};
const projectorBtn = {
  width: '100%',
  padding: '0.9rem',
  fontSize: '1rem',
  background: '#0ea5e9',
  color: 'white',
  border: 'none',
  borderRadius: '0.75rem',
  cursor: 'pointer',
  fontWeight: 'bold',
  marginBottom: '1rem',
};
const startBtn = {
  width: '100%',
  padding: '1.25rem',
  fontSize: '1.2rem',
  background: '#10b981',
  color: 'white',
  border: 'none',
  borderRadius: '0.75rem',
  fontWeight: 'bold',
};
const stopBtn = {
  width: '100%',
  padding: '1rem',
  marginTop: '0.75rem',
  fontSize: '1.1rem',
  background: '#ef4444',
  color: 'white',
  border: 'none',
  borderRadius: '0.75rem',
  cursor: 'pointer',
  fontWeight: 'bold',
};
const primaryBtn = {
  flex: 1,
  padding: '0.75rem',
  background: '#8b5cf6',
  color: 'white',
  border: 'none',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  fontWeight: 'bold',
  minWidth: '120px',
};
const secondaryBtn = {
  flex: 1,
  padding: '0.75rem',
  background: '#334155',
  color: 'white',
  border: 'none',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  minWidth: '120px',
};
const dangerBtn = {
  flex: 1,
  padding: '0.75rem',
  background: '#b91c1c',
  color: 'white',
  border: 'none',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  fontWeight: 'bold',
  minWidth: '120px',
};
