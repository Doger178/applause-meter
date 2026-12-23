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

const formatDb = (value) => `${(Number(value) || 0).toFixed(1)} дБ`;

// Цвет кольца по уровню — синхронно с эквалайзером (зелёный → жёлтый → красный)
function levelColor(level) {
  const v = Math.max(0, Math.min(100, Number(level) || 0));
  const hue = 150 - v * 1.5; // 150° зелёный → 60° жёлтый → 0° красный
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
    radial-gradient(ellipse at 50% -10%, hsl(${260 - 120 * t}, 75%, ${22 + t * 12}%) 0%, transparent 55%),
    radial-gradient(ellipse at 50% 110%, rgba(255,209,102,${0.1 + t * 0.3}) 0%, transparent 55%),
    linear-gradient(180deg, ${PALETTE.bgDeep} 0%, ${PALETTE.bgMid} 55%, ${PALETTE.bgTop} 100%)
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

/* ============ ЭКРАН ЗАМЕРА ============ */

function MeasuringScreen({ active, durationSec, liveLevel, startedAt }) {
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState([]);

  const smoothRef = useRef(liveLevel);
  const [smoothLevel, setSmoothLevel] = useState(liveLevel);

  useEffect(() => {
    let raf;
    const tick = () => {
      smoothRef.current = smoothRef.current * 0.85 + liveLevel * 0.15;
      setSmoothLevel(Math.round(smoothRef.current * 10) / 10);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [liveLevel]);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    setHistory((h) => [...h.slice(-29), smoothLevel]);
  }, [smoothLevel]);

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
  const rawRemaining = startedAt ? durationSec - elapsed : durationSec;
  const remaining = Math.max(0, Math.ceil(rawRemaining));
  const progress = startedAt
    ? Math.min(1, Math.max(0, elapsed / durationSec))
    : 0;

  const R = 48;
  const C = 2 * Math.PI * R;

  const ringColor = levelColor(smoothLevel);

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
                background: `linear-gradient(180deg, ${color},
