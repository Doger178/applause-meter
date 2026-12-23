import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameState } from '../hooks/useGameState.js';

const PALETTE = {
  bgDeep: '#05070f',
  bgMid: '#0b1020',
  bgTop: '#141b34',
  surface: 'rgba(255,255,255,0.06)',
  surfaceBorder: 'rgba(255,255,255,0.14)',
  gold: '#ffd166',
  goldDark: '#f59e0b',
  coral: '#ff6b6b',
  violet: '#a78bfa',
  cyan: '#22d3ee',
  textMain: '#f8fafc',
  textMuted: '#94a3b8',
  voted: '#a78bfa',
  white: '#ffffff',
};

const glass = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.14)',
  backdropFilter: 'blur(14px)',
  WebkitBackdropFilter: 'blur(14px)',
  boxShadow:
    '0 20px 60px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08)',
  borderRadius: '24px',
};

const CALIB_DURATION_DEFAULT = 7;
const CALIB_MIN_RAW = 2;

const BAR_GRADIENT =
  'linear-gradient(90deg, #2f855a 0%, #b59f3b 50%, #a14444 100%)';

const formatDb = (value) => `${(Number(value) || 0).toFixed(1)} дБ`;

function levelColor(level) {
  const v = Math.max(0, Math.min(100, Number(level) || 0));
  const hue = 150 - v * 1.5;
  return `hsl(${hue}, 85%, 55%)`;
}

export default function ProjectorScreen() {
  const { state } = useGameState();

  if (!state) {
    return (
      <div style={centerBox}>
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ repeat: Infinity, duration: 2 }}
          style={{ fontSize: '4vh', color: PALETTE.textMuted }}
        >
          Ожидание данных…
        </motion.div>
      </div>
    );
  }

  const {
    phase = 'idle',
    participants,
    activeParticipantId,
    durationSec,
    liveLevel = 0,
    lastResult,
    startedAt,
    calibDurationSec,
    lastCalib,
  } = state;

  const active = participants?.find((p) => p.id === activeParticipantId);
  const sorted = [...(participants || [])].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const calibrated = Boolean(lastCalib?.ok);

  return (
    <div style={{ ...screen, background: dynamicBg(liveLevel, phase) }}>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: 0.28,
          zIndex: 0,
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
          maskImage:
            'radial-gradient(ellipse at 50% 40%, black 30%, transparent 75%)',
          WebkitMaskImage:
            'radial-gradient(ellipse at 50% 40%, black 30%, transparent 75%)',
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'idle' && (
            <IdleScreen
              key="idle"
              participants={participants}
              active={active}
              calibrated={calibrated}
            />
          )}

          {phase === 'calculating' && (
            <CalculatingScreen key="calculating" participants={participants} />
          )}

          {phase === 'countdown' && active && (
            <CountdownScreen key="countdown" active={active} />
          )}

          {phase === 'measuring' && active && (
            <MeasuringScreen
              key="measuring"
              active={active}
              durationSec={durationSec}
              liveLevel={liveLevel}
              startedAt={startedAt}
            />
          )}

          {phase === 'result' && lastResult && (
            <ResultScreen
              key="result"
              lastResult={lastResult}
              participants={participants}
            />
          )}

          {phase === 'final' && (
            <FinalScreen key="final" sorted={sorted} winner={winner} />
          )}

          {phase === 'calib_countdown' && (
            <CalibCountdownScreen key="calib_countdown" />
          )}
          {phase === 'calib_measuring' && (
            <CalibMeasuringScreen
              key="calib_measuring"
              durationSec={calibDurationSec || CALIB_DURATION_DEFAULT}
              liveLevel={liveLevel}
              startedAt={startedAt}
            />
          )}
          {phase === 'calib_result' && lastCalib && (
            <CalibResultScreen key="calib_result" lastCalib={lastCalib} />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ============ ФОН ============ */

function dynamicBg(level, phase) {
  if (phase !== 'measuring' && phase !== 'calib_measuring') {
    return `
      radial-gradient(ellipse at 50% -10%, rgba(99,102,241,0.28) 0%, transparent 55%),
      radial-gradient(ellipse at 50% 110%, rgba(255,209,102,0.12) 0%, transparent 55%),
      linear-gradient(180deg, ${PALETTE.bgDeep} 0%, ${PALETTE.bgMid} 55%, ${PALETTE.bgTop} 100%)
    `;
  }
  const t = Math.min(1, level / 100);
  return `
    radial-gradient(ellipse at 50% -10%, hsl(${260 - 120 * t}, 75%, ${
    22 + t * 12
  }%) 0%, transparent 55%),
    radial-gradient(ellipse at 50% 110%, rgba(255,209,102,${
      0.1 + t * 0.3
    }) 0%, transparent 55%),
    linear-gradient(180deg, ${PALETTE.bgDeep} 0%, ${PALETTE.bgMid} 55%, ${
    PALETTE.bgTop
  } 100%)
  `;
}

/* ============ ЭКРАН ОЖИДАНИЯ ============ */

function IdleScreen({ participants, active, calibrated }) {
  const list = participants || [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        textAlign: 'center',
        width: '100%',
        position: 'relative',
        paddingBottom: '4vh',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 0,
          overflow: 'hidden',
        }}
      >
        <img
          src="/images/clap-neon.png"
          alt=""
          style={{
            width: '55vh',
            height: '55vh',
            objectFit: 'contain',
            opacity: 0.07,
            filter: 'blur(6px)',
          }}
        />
      </div>

      <div style={{ position: 'relative', zIndex: 1 }}>
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 3 }}
          style={{
            marginBottom: '2vh',
            lineHeight: 1,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <img
            src="/images/clap-neon.png"
            alt=""
            style={{
              width: '25vh',
              height: '25vh',
              objectFit: 'contain',
              filter: 'drop-shadow(0 0 28px rgba(255,170,60,0.65))',
            }}
          />
        </motion.div>

        {!calibrated ? (
          <>
            <p
              style={{
                fontSize: '2.6vh',
                color: PALETTE.white,
                letterSpacing: '0.3em',
                textTransform: 'uppercase',
                marginBottom: '1vh',
                fontWeight: 700,
              }}
            >
              Требуется адаптация под зал
            </p>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '9vh',
                fontWeight: 900,
                lineHeight: 1.1,
                color: PALETTE.coral,
                textShadow:
                  '0 2px 0 rgba(0,0,0,0.35), 0 8px 24px rgba(255,107,107,0.35)',
                paddingBottom: '0.2em',
              }}
            >
              Микрофон не откалиброван
            </h1>
          </>
        ) : active ? (
          <>
            <p
              style={{
                fontSize: '2.6vh',
                color: PALETTE.violet,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                marginBottom: '1vh',
                fontWeight: 600,
              }}
            >
              Следующий участник:
            </p>
            <motion.h1
              key={active.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 130 }}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '10vh',
                fontWeight: 900,
                lineHeight: 1.1,
                color: PALETTE.gold,
                textShadow:
                  '0 2px 0 rgba(0,0,0,0.35), 0 8px 24px rgba(255,209,102,0.35)',
                paddingBottom: '0.2em',
              }}
            >
              {active.name}
            </motion.h1>
            <p
              style={{
                fontSize: '2.6vh',
                color: PALETTE.violet,
                marginTop: '1.5vh',
              }}
            >
              Приготовьтесь аплодировать!
            </p>
          </>
        ) : (
          <>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '7vh',
                fontWeight: 900,
                textShadow:
                  '0 2px 0 rgba(0,0,0,0.35), 0 8px 24px rgba(0,0,0,0.4)',
                lineHeight: 1.1,
              }}
            >
              Приготовьтесь!
            </h1>
            <p
              style={{
                fontSize: '2.8vh',
                color: PALETTE.textMain,
                marginTop: '2vh',
              }}
            >
              Ведущий выбирает участника
            </p>
          </>
        )}

        {list.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '1.2vw',
              marginTop: '4vh',
              maxWidth: '78vw',
              marginLeft: 'auto',
              marginRight: 'auto',
            }}
          >
            {list.map((p, i) => {
              const isActive = active && p.id === active.id;
              const isVoted = (p.score || 0) > 0;

              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: isVoted ? 1.06 : 1,
                  }}
                  transition={{ delay: i * 0.08 }}
                  style={{
                    ...glass,
                    borderRadius: '999px',
                    padding: '1.4vh 2.5vh',
                    fontSize: '2.4vh',
                    fontWeight: isVoted ? 800 : 600,
                    color: isVoted ? PALETTE.textMain : PALETTE.textMuted,
                    border: isVoted
                      ? `1px solid ${PALETTE.voted}`
                      : isActive
                      ? `1px dashed ${PALETTE.gold}`
                      : '1px solid rgba(255,255,255,0.14)',
                    boxShadow: isVoted
                      ? `0 0 0 2px ${PALETTE.voted}33, 0 12px 40px ${PALETTE.voted}44, inset 0 1px 0 rgba(255,255,255,0.1)`
                      : isActive
                      ? `0 0 0 2px ${PALETTE.gold}22, 0 12px 40px rgba(255,209,102,0.25), inset 0 1px 0 rgba(255,255,255,0.06)`
                      : '0 12px 40px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1vh',
                  }}
                >
                  {isVoted && (
                    <span
                      style={{
                        width: '2.4vh',
                        height: '2.4vh',
                        borderRadius: '50%',
                        background: PALETTE.voted,
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.4vh',
                        fontWeight: 900,
                      }}
                    >
                      ✓
                    </span>
                  )}
                  <span>{p.name}</span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ============ ЭКРАН ПОДСЧЁТА РЕЗУЛЬТАТОВ ============ */

function CalculatingScreen({ participants }) {
  const list = participants || [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        textAlign: 'center',
        width: '100%',
        position: 'relative',
      }}
    >
      <div style={{ position: 'relative', zIndex: 1 }}>
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 2.5 }}
          style={{
            display: 'flex',
            justifyContent: 'center',
            marginBottom: '1.5vh',
            lineHeight: 1,
          }}
        >
          <img
            src="/images/itog.png"
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              e.currentTarget.parentElement.insertAdjacentHTML(
                'beforeend',
                '<span style="font-size:12vh;line-height:1">📊</span>'
              );
            }}
            style={{
              width: '12vh',
              height: '12vh',
              objectFit: 'contain',
              filter: 'drop-shadow(0 0 26px rgba(255,209,102,0.55))',
            }}
          />
        </motion.div>

        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '8vh',
            fontWeight: 900,
            lineHeight: 1.1,
            color: PALETTE.gold,
            textShadow:
              '0 2px 0 rgba(0,0,0,0.35), 0 8px 24px rgba(255,209,102,0.35)',
            paddingBottom: '0.2em',
          }}
        >
          Подсчитываем результат
        </h1>
        <p
          style={{
            fontSize: '2.8vh',
            color: PALETTE.textMain,
            marginTop: '1.5vh',
          }}
        >
          Пожалуйста, подождите…
        </p>

        {list.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '1.2vw',
              marginTop: '4vh',
              maxWidth: '78vw',
              marginLeft: 'auto',
              marginRight: 'auto',
            }}
          >
            {list.map((p, i) => {
              const isVoted = (p.score || 0) > 0;

              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  style={{
                    ...glass,
                    borderRadius: '999px',
                    padding: '1.4vh 2.5vh',
                    fontSize: '2.4vh',
                    fontWeight: isVoted ? 800 : 600,
                    color: isVoted ? PALETTE.textMain : PALETTE.textMuted,
                    border: isVoted
                      ? `1px solid ${PALETTE.voted}`
                      : '1px solid rgba(255,255,255,0.14)',
                    boxShadow: isVoted
                      ? `0 0 0 2px ${PALETTE.voted}33, 0 12px 40px ${PALETTE.voted}44, inset 0 1px 0 rgba(255,255,255,0.1)`
                      : '0 12px 40px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1vh',
                  }}
                >
                  {isVoted && (
                    <span
                      style={{
                        width: '2.4vh',
                        height: '2.4vh',
                        borderRadius: '50%',
                        background: PALETTE.voted,
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.4vh',
                        fontWeight: 900,
                      }}
                    >
                      ✓
                    </span>
                  )}
                  <span>{p.name}</span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ============ ОБРАТНЫЙ ОТСЧЁТ 3-2-1 ============ */

function CountdownScreen({ active }) {
  const [count, setCount] = useState(3);

  useEffect(() => {
    const iv = setInterval(() => {
      setCount((c) => (c > 1 ? c - 1 : c));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        textAlign: 'center',
        width: '100%',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <p
        style={{
          fontSize: '3vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          marginBottom: '2vh',
          fontWeight: 600,
        }}
      >
        Приготовьтесь
      </p>
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '8vh',
          fontWeight: 900,
          color: PALETTE.gold,
          textShadow:
            '0 2px 0 rgba(0,0,0,0.35), 0 8px 30px rgba(255,209,102,0.4)',
          margin: '0 auto 3vh',
          maxWidth: '90vw',
          textAlign: 'center',
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
        }}
      >
        {active.name}
      </h1>
      <motion.div
        key={count}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200 }}
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '28vh',
          fontWeight: 900,
          lineHeight: 1,
          color: '#ffffff',
          textShadow:
            '0 4px 0 rgba(0,0,0,0.35), 0 12px 40px rgba(0,0,0,0.45), 0 0 80px rgba(255,255,255,0.55)',
        }}
      >
        {count}
      </motion.div>
    </motion.div>
  );
}

/* ============ ЭКРАН ЗАМЕРА ============ */

function MeasuringScreen({ active, durationSec, liveLevel, startedAt }) {
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState([]);

  const smoothRef = useRef(0);
  const [smoothLevel, setSmoothLevel] = useState(0);

  // Пока замер не начался — держим индикатор в нуле
  useEffect(() => {
    if (!startedAt) {
      smoothRef.current = 0;
      setSmoothLevel(0);
    }
  }, [startedAt]);

  useEffect(() => {
    let raf;
    const tick = () => {
      const target = startedAt ? liveLevel : 0;
      smoothRef.current = smoothRef.current * 0.85 + target * 0.15;
      setSmoothLevel(Math.round(smoothRef.current * 10) / 10);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [liveLevel, startedAt]);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!startedAt) {
      setHistory([]);
      return;
    }
    setHistory((h) => [...h.slice(-29), smoothLevel]);
  }, [smoothLevel, startedAt]);

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
  const rawRemaining = startedAt ? durationSec - elapsed : durationSec;
  const remaining = Math.max(0, Math.ceil(rawRemaining));
  const progress = startedAt
    ? Math.min(1, Math.max(0, elapsed / durationSec))
    : 0;

  const R = 48;
  const C = 2 * Math.PI * R;

  const ringColor = levelColor(smoothLevel);

  // Индикатор полностью скрыт до старта замера
  const clampedLevel = startedAt
    ? Math.max(0, Math.min(100, smoothLevel))
    : 0;

  const nameLen = active?.name?.length || 0;
  const nameFontSize =
    nameLen > 26
      ? '1.9vh'
      : nameLen > 20
      ? '2.3vh'
      : nameLen > 16
      ? '2.8vh'
      : nameLen > 12
      ? '3.5vh'
      : nameLen > 9
      ? '4.3vh'
      : nameLen > 6
      ? '5vh'
      : '5.6vh';

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      style={{ textAlign: 'center', width: '100%' }}
    >
      <p
        style={{
          fontSize: '2.6vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          marginBottom: '1vh',
          fontWeight: 600,
        }}
      >
        Аплодисменты за
      </p>

      <div
        style={{
          position: 'relative',
          width: '52vh',
          height: '52vh',
          margin: '0 auto',
        }}
      >
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: '10%',
            borderRadius: '50%',
            background: `radial-gradient(circle, ${ringColor}26 0%, transparent 70%)`,
            transition: 'background 0.2s ease-out',
            pointerEvents: 'none',
          }}
        />

        <svg
          viewBox="0 0 120 120"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: 'rotate(-90deg)',
            filter: `drop-shadow(0 0 16px ${ringColor})`,
            transition: 'filter 0.2s ease-out',
          }}
        >
          <circle
            cx="60"
            cy="60"
            r={R}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="4"
            fill="none"
          />
          <motion.circle
            cx="60"
            cy="60"
            r={R}
            stroke={ringColor}
            strokeWidth="4"
            fill="none"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            strokeLinecap="round"
            animate={{
              strokeWidth: remaining <= 3 ? [4, 6, 4] : 4,
            }}
            transition={{
              repeat: remaining <= 3 ? Infinity : 0,
              duration: 0.6,
            }}
            style={{ transition: 'stroke 0.2s ease-out' }}
          />
        </svg>

        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '1vh',
            padding: '0 15%',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          <motion.h1
            key={active.id}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: nameFontSize,
              fontWeight: 800,
              color: PALETTE.gold,
              textShadow:
                '0 2px 0 rgba(0,0,0,0.35), 0 6px 20px rgba(255,209,102,0.4)',
              lineHeight: 1.08,
              maxWidth: '100%',
              textAlign: 'center',
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
              hyphens: 'auto',
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              margin: 0,
            }}
          >
            {active.name}
          </motion.h1>

          {startedAt && remaining > 0 && (
            <motion.div
              key={remaining}
              initial={{ scale: 1.25, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '12vh',
                fontWeight: 900,
                lineHeight: 1,
                color: remaining <= 3 ? PALETTE.coral : PALETTE.gold,
                textShadow:
                  remaining <= 3
                    ? '0 2px 0 rgba(0,0,0,0.35), 0 0 50px rgba(255,107,107,0.7)'
                    : '0 2px 0 rgba(0,0,0,0.35), 0 0 40px rgba(255,209,102,0.55)',
              }}
            >
              {remaining}
            </motion.div>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: '0.5vw',
          height: '10vh',
          margin: '3vh auto 2vh',
          width: '70vw',
          maxWidth: '1400px',
        }}
      >
        {history.map((v, i) => {
          const h = Math.max(4, v * 0.1);
          const color =
            v < 35 ? '#10b981' : v < 70 ? PALETTE.gold : PALETTE.coral;
          return (
            <motion.div
              key={i}
              animate={{ height: `${h}vh` }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              style={{
                width: '1.2vw',
                maxWidth: '18px',
                background: `linear-gradient(180deg, ${color}, ${color}88)`,
                borderRadius: '999px',
                boxShadow: `0 0 14px ${color}88`,
                position: 'relative',
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          width: '80vw',
          maxWidth: '1600px',
          margin: '2vh auto',
          position: 'relative',
        }}
      >
        <div
          style={{
            height: '8vh',
            background: 'rgba(255,255,255,0.06)',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.12)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: BAR_GRADIENT,
              opacity: 0.85,
              clipPath: `inset(0 ${100 - clampedLevel}% 0 0 round 999px)`,
              WebkitClipPath: `inset(0 ${100 - clampedLevel}% 0 0 round 999px)`,
              transition: 'clip-path 0.12s linear',
            }}
          />
        </div>
      </div>
    </motion.div>
  );
}

/* ============ ЭКРАН РЕЗУЛЬТАТА ============ */

function ResultScreen({ lastResult, participants }) {
  const participant = participants.find(
    (p) => p.id === lastResult.participantId
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      style={{
        width: '100%',
        maxWidth: '1100px',
        minHeight: '68vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '2vh 4vw',
        boxSizing: 'border-box',
      }}
    >
      <p
        style={{
          fontSize: '2.8vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          fontWeight: 700,
          margin: '0 0 3vh',
        }}
      >
        Результат записан:
      </p>

      <motion.h1
        initial={{ scale: 0.8 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 150 }}
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '9.5vh',
          fontWeight: 900,
          margin: '0 0 3vh',
          color: PALETTE.gold,
          textShadow:
            '0 2px 0 rgba(0,0,0,0.35), 0 8px 24px rgba(255,209,102,0.35)',
          lineHeight: 1.05,
          maxWidth: '90%',
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
          textAlign: 'center',
        }}
      >
        {participant?.name || '—'}
      </motion.h1>

      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 120 }}
        style={{
          display: 'flex',
          justifyContent: 'center',
          marginTop: '-1vh',
        }}
      >
        <img
          src="/images/galka.png"
          alt="Готово"
          style={{
            width: '20vh',
            height: '20vh',
            objectFit: 'contain',
            filter: 'drop-shadow(0 0 30px rgba(74,222,128,0.55))',
          }}
        />
      </motion.div>
    </motion.div>
  );
}

/* ============ ФИНАЛЬНЫЙ ЭКРАН ============ */

function FinalScreen({ sorted, winner }) {
  const list = Array.isArray(sorted) ? sorted : [];
  const first = winner || list[0] || null;
  const hasScores = first && (first.score || 0) > 0;
  const topList = list.slice(0, 10);

  if (!first || !hasScores) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{ textAlign: 'center', width: '100%', maxWidth: '1200px' }}
      >
        <div style={{ width: '9vh', height: '9vh', margin: '0 auto 1.5vh' }}>
          <img
            src="/images/kybok.png"
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '7vh',
            fontWeight: 900,
            textShadow:
              '0 4px 0 rgba(0,0,0,0.35), 0 12px 40px rgba(0,0,0,0.5)',
          }}
        >
          Голосование ещё не проведено
        </h1>
        <p
          style={{
            fontSize: '3vh',
            color: PALETTE.textMuted,
            marginTop: '2vh',
          }}
        >
          Ведущий скоро объявит победителя
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        width: '100%',
        maxWidth: '1500px',
        padding: '1.5vh 4vw',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      >
        <div style={{ width: '42vh', height: '42vh', filter: 'blur(2px)' }}>
          <img
            src="/images/kybok.png"
            alt=""
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              opacity: 0.06,
            }}
          />
        </div>
      </div>

      <div style={{ position: 'relative', zIndex: 1 }}>
        <motion.div
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          style={{ textAlign: 'center', marginBottom: '1.5vh' }}
        >
          <div
            style={{
              width: '8vh',
              height: '8vh',
              margin: '0 auto 0.25vh',
              filter: 'drop-shadow(0 6px 18px rgba(255,209,102,0.45))',
            }}
          >
            <img
              src="/images/kybok.png"
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <p
            style={{
              fontSize: '2vh',
              color: PALETTE.violet,
              letterSpacing: '0.3em',
              textTransform: 'uppercase',
              fontWeight: 600,
            }}
          >
            Победитель
          </p>
          <motion.h1
            initial={{ scale: 0.6 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 100 }}
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '8.5vh',
              fontWeight: 900,
              color: '#f8fafc',
              textShadow:
                '0 3px 0 rgba(0,0,0,0.45), 0 8px 24px rgba(0,0,0,0.65), 0 16px 48px rgba(0,0,0,0.55), 0 0 60px rgba(255,209,102,0.25)',
              lineHeight: 1.05,
            }}
          >
            {first.name}
          </motion.h1>
          <p
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '4.2vh',
              fontWeight: 900,
              color: PALETTE.gold,
              textShadow:
                '0 4px 0 rgba(0,0,0,0.35), 0 12px 40px rgba(0,0,0,0.45)',
              whiteSpace: 'nowrap',
            }}
          >
            {formatDb(first.score)}
          </p>
        </motion.div>

        {topList.length > 0 && (
          <div style={{ maxWidth: '1000px', margin: '0 auto', width: '100%' }}>
            {topList.map((r, i) => {
              const isWinner = i === 0;
              const barWidth = Math.max(0, Math.min(100, r.score || 0));

              return (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    marginBottom: '0.7vh',
                    padding: '0.5vh 20px',
                    borderRadius: '14px',
                    background: isWinner
                      ? 'rgba(255,209,102,0.08)'
                      : 'rgba(255,255,255,0.04)',
                    border: isWinner
                      ? '1px solid rgba(255,209,102,0.35)'
                      : '1px solid rgba(255,255,255,0.08)',
                    animation: 'fadeInRow 0.5s ease-out both',
                    animationDelay: `${0.1 + i * 0.08}s`,
                  }}
                >
                  <span
                    style={{
                      width: 'clamp(28px, 4vh, 56px)',
                      flexShrink: 0,
                      color: isWinner ? PALETTE.gold : PALETTE.textMuted,
                      fontSize: 'clamp(14px, 2.2vh, 26px)',
                      fontWeight: isWinner ? 700 : 400,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    #{i + 1}
                  </span>

                  <span
                    style={{
                      width: 'clamp(140px, 22%, 280px)',
                      flexShrink: 0,
                      fontSize: 'clamp(14px, 2.4vh, 28px)',
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {r.name}
                  </span>

                  <div
                    style={{
                      flex: '1 1 200px',
                      minWidth: '120px',
                      height: 'clamp(14px, 2.8vh, 34px)',
                      background: 'rgba(255,255,255,0.06)',
                      borderRadius: '999px',
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: BAR_GRADIENT,
                        opacity: 0.85,
                        clipPath: `inset(0 ${
                          100 - barWidth
                        }% 0 0 round 999px)`,
                        WebkitClipPath: `inset(0 ${
                          100 - barWidth
                        }% 0 0 round 999px)`,
                        transition: `clip-path 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${
                          0.25 + i * 0.08
                        }s`,
                      }}
                    />
                  </div>

                  <span
                    style={{
                      width: 'clamp(76px, 10vh, 140px)',
                      flexShrink: 0,
                      textAlign: 'right',
                      fontSize: 'clamp(14px, 2.4vh, 28px)',
                      fontWeight: 'bold',
                      color: PALETTE.gold,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatDb(r.score)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ============ КАЛИБРОВКА: ОТСЧЁТ ============ */

function CalibCountdownScreen() {
  const [count, setCount] = useState(3);

  useEffect(() => {
    const iv = setInterval(() => {
      setCount((c) => (c > 1 ? c - 1 : c));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        textAlign: 'center',
        width: '100%',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <p
        style={{
          fontSize: '3vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          marginBottom: '2vh',
          fontWeight: 600,
        }}
      >
        Калибровка по залу
      </p>
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '6vh',
          fontWeight: 900,
          color: PALETTE.gold,
          marginBottom: '3vh',
          textShadow:
            '0 2px 0 rgba(0,0,0,0.35), 0 8px 30px rgba(255,209,102,0.4)',
        }}
      >
        Приготовьтесь шуметь!
      </h1>
      <motion.div
        key={count}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200 }}
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '28vh',
          fontWeight: 900,
          lineHeight: 1,
          color: PALETTE.gold,
          textShadow:
            '0 4px 0 rgba(0,0,0,0.35), 0 12px 40px rgba(0,0,0,0.45), 0 0 80px rgba(255,209,102,0.5)',
        }}
      >
        {count}
      </motion.div>
    </motion.div>
  );
}

/* ============ КАЛИБРОВКА: ЗАМЕР ============ */

function CalibMeasuringScreen({ durationSec, liveLevel, startedAt }) {
  const [now, setNow] = useState(Date.now());
  const smoothRef = useRef(0);
  const [smoothLevel, setSmoothLevel] = useState(0);

  // Пока замер не начался — индикатор в нуле
  useEffect(() => {
    if (!startedAt) {
      smoothRef.current = 0;
      setSmoothLevel(0);
    }
  }, [startedAt]);

  useEffect(() => {
    let raf;
    const tick = () => {
      const target = startedAt ? liveLevel : 0;
      smoothRef.current = smoothRef.current * 0.85 + target * 0.15;
      setSmoothLevel(Math.round(smoothRef.current * 10) / 10);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [liveLevel, startedAt]);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, []);

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
  const remaining = Math.max(0, Math.ceil(durationSec - elapsed));
  const progress = startedAt
    ? Math.min(1, Math.max(0, elapsed / durationSec))
    : 0;

  const R = 48;
  const C = 2 * Math.PI * R;

  const clampedLevel = startedAt
    ? Math.max(0, Math.min(100, smoothLevel))
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      style={{ textAlign: 'center', width: '100%' }}
    >
      <p
        style={{
          fontSize: '2.6vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          marginBottom: '1vh',
          fontWeight: 600,
        }}
      >
        Калибровка
      </p>

      <div
        style={{
          position: 'relative',
          width: '52vh',
          height: '52vh',
          margin: '0 auto',
        }}
      >
        <svg
          viewBox="0 0 120 120"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: 'rotate(-90deg)',
            filter:
              remaining <= 3
                ? 'drop-shadow(0 0 18px rgba(255,107,107,0.9))'
                : 'drop-shadow(0 0 14px rgba(255,209,102,0.55))',
          }}
        >
          <circle
            cx="60"
            cy="60"
            r={R}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="4"
            fill="none"
          />
          <motion.circle
            cx="60"
            cy="60"
            r={R}
            stroke={remaining <= 3 ? PALETTE.coral : 'url(#calibRing)'}
            strokeWidth="4"
            fill="none"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="calibRing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={PALETTE.gold} />
              <stop offset="55%" stopColor={PALETTE.goldDark} />
              <stop offset="100%" stopColor={PALETTE.coral} />
            </linearGradient>
          </defs>
        </svg>

        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '1vh',
            padding: '0 12%',
          }}
        >
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '4vh',
              fontWeight: 800,
              color: PALETTE.gold,
              textShadow:
                '0 2px 0 rgba(0,0,0,0.35), 0 6px 20px rgba(255,209,102,0.4)',
              textAlign: 'center',
              lineHeight: 1.05,
            }}
          >
            Шумите громче!
          </h1>

          {startedAt && remaining > 0 && (
            <motion.div
              key={remaining}
              initial={{ scale: 1.25, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '12vh',
                fontWeight: 900,
                lineHeight: 1,
                color: remaining <= 3 ? PALETTE.coral : PALETTE.gold,
                textShadow:
                  remaining <= 3
                    ? '0 2px 0 rgba(0,0,0,0.35), 0 0 50px rgba(255,107,107,0.7)'
                    : '0 2px 0 rgba(0,0,0,0.35), 0 0 40px rgba(255,209,102,0.55)',
              }}
            >
              {remaining}
            </motion.div>
          )}
        </div>
      </div>

      <div
        style={{
          width: '80vw',
          maxWidth: '1600px',
          margin: '3vh auto 1vh',
          position: 'relative',
        }}
      >
        <div
          style={{
            height: '8vh',
            background: 'rgba(255,255,255,0.06)',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.12)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: BAR_GRADIENT,
              opacity: 0.85,
              clipPath: `inset(0 ${100 - clampedLevel}% 0 0 round 999px)`,
              WebkitClipPath: `inset(0 ${
                100 - clampedLevel
              }% 0 0 round 999px)`,
              transition: 'clip-path 0.12s linear',
            }}
          />
        </div>
      </div>

      <p
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'baseline',
          gap: '2vw',
          fontSize: '2.8vh',
          color: PALETTE.textMain,
        }}
      >
        <span>
          Уровень: <b style={{ color: PALETTE.gold }}>{formatDb(smoothLevel)}</b>
        </span>
      </p>
    </motion.div>
  );
}

/* ============ КАЛИБРОВКА: РЕЗУЛЬТАТ ============ */

function CalibResultScreen({ lastCalib }) {
  const ok = lastCalib?.ok;

  if (ok) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        style={{ textAlign: 'center', width: '100%' }}
      >
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 140, delay: 0.1 }}
          style={{
            display: 'flex',
            justifyContent: 'center',
            marginBottom: '2vh',
            lineHeight: 1,
          }}
        >
          <img
            src="/images/galka.png"
            alt="Калибровка завершена"
            style={{
              width: '19vh',
              height: '19vh',
              objectFit: 'contain',
              filter: 'drop-shadow(0 0 30px rgba(74,222,128,0.55))',
            }}
          />
        </motion.div>
        <p
          style={{
            fontSize: '2.8vh',
            color: PALETTE.textMuted,
            marginTop: '2vh',
          }}
        >
          Можно начинать голосование
        </p>
      </motion.div>
    );
  }

  const rawPeak = lastCalib?.rawPeak ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      style={{ textAlign: 'center', width: '100%' }}
    >
      <p
        style={{
          fontSize: '2.6vh',
          color: PALETTE.violet,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          fontWeight: 600,
        }}
      >
        Калибровка завершена
      </p>

      <div style={{ fontSize: '12vh', lineHeight: 1, marginTop: '2vh' }}>🤫</div>
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '6vh',
          fontWeight: 900,
          color: PALETTE.coral,
          marginTop: '1.5vh',
          textShadow:
            '0 4px 0 rgba(0,0,0,0.35), 0 12px 40px rgba(0,0,0,0.45)',
        }}
      >
        Зал слишком тихий
      </h1>
      <p style={{ fontSize: '2.4vh', color: PALETTE.textMain, marginTop: '2vh' }}>
        Пик сигнала: {formatDb(rawPeak)} (нужно ≥ {CALIB_MIN_RAW})
      </p>
      <p style={{ fontSize: '2.2vh', color: PALETTE.textMuted, marginTop: '2vh' }}>
        Попросите зал шуметь громче и повторите калибровку
      </p>
    </motion.div>
  );
}

/* ============ СТИЛИ ============ */

const screen = {
  width: '100vw',
  minHeight: '100vh',
  overflow: 'hidden',
  color: PALETTE.textMain,
  padding: '3vh 3vw',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  transition: 'background 0.4s ease',
  position: 'relative',
};

const centerBox = {
  width: '100vw',
  height: '100vh',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  background: PALETTE.bgDeep,
  color: PALETTE.textMain,
};
