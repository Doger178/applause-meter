import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameState } from '../hooks/useGameState.js';

export default function DisplayScreen() {
  const [params] = useSearchParams();
  const sessionId = params.get('session');
  const { state } = useGameState(sessionId);

  if (!sessionId) return <div style={{ padding: '2rem' }}>Не указан ID сессии</div>;
  if (!state) return <div style={{ padding: '2rem' }}>Ожидание данных…</div>;

  const { phase, participants, activeParticipantId, durationSec, liveLevel } = state;
  const active = participants?.find((p) => p.id === activeParticipantId);
  const sorted = [...(participants || [])].sort((a, b) => b.score - a.score);
  const winner = sorted[0];

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', color: 'white', padding: '2rem', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
      <AnimatePresence mode="wait">
        {phase === 'idle' && (
          <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ textAlign: 'center' }}>
            <h1 style={{ fontSize: '5rem', fontWeight: 900 }}>Приготовьтесь!</h1>
            <p style={{ fontSize: '1.5rem', color: '#a5b4fc', marginTop: '1rem' }}>Ведущий выбирает участника</p>
          </motion.div>
        )}

        {phase === 'measuring' && active && (
          <motion.div key="measuring" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} style={{ textAlign: 'center', width: '100%' }}>
            <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>👏</div>
            <h1 style={{ fontSize: 'clamp(2.5rem, 7vw, 6rem)', fontWeight: 900, background: 'linear-gradient(90deg, #fbbf24, #f59e0b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: '1rem' }}>
              Жмём за {active.name}!
            </h1>
            <p style={{ fontSize: '1.5rem', color: '#a5b4fc' }}>Длительность: {durationSec} сек</p>
            <div style={{ width: '80%', maxWidth: '900px', height: '40px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden', margin: '2rem auto' }}>
              <motion.div animate={{ width: `${liveLevel}%` }} transition={{ duration: 0.15 }} style={{ height: '100%', background: 'linear-gradient(90deg, #10b981, #fbbf24, #ef4444)' }} />
            </div>
            <p style={{ fontSize: '1.5rem' }}>Уровень: {liveLevel}%</p>
          </motion.div>
        )}

        {phase === 'result' && state.lastResult && (
          <motion.div key="result" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '1.75rem', color: '#a5b4fc' }}>Результат</p>
            <h1 style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', fontWeight: 900, marginBottom: '1rem' }}>
              {participants.find((p) => p.id === state.lastResult.participantId)?.name}
            </h1>
            <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 100 }} style={{ fontSize: 'clamp(5rem, 14vw, 12rem)', fontWeight: 900, background: 'linear-gradient(90deg, #fbbf24, #f59e0b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {state.lastResult.score}%
            </motion.p>
          </motion.div>
        )}

        {phase === 'final' && winner && (
          <motion.div key="final" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ width: '100%', maxWidth: '1000px' }}>
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, delay: 0.2 }} style={{ textAlign: 'center', marginBottom: '3rem' }}>
              <div style={{ fontSize: '6rem', marginBottom: '1rem' }}>🏆</div>
              <p style={{ fontSize: '1.5rem', color: '#a5b4fc', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Победитель</p>
              <h1 style={{ fontSize: 'clamp(3rem, 8vw, 6rem)', fontWeight: 900, background: 'linear-gradient(90deg, #fbbf24, #f59e0b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{winner.name}</h1>
              <p style={{ fontSize: 'clamp(2rem, 5vw, 4rem)', fontWeight: 'bold', color: '#fbbf24' }}>{winner.score}%</p>
            </motion.div>

            <div>
              {sorted.slice(1).map((r, i) => (
                <motion.div key={r.id} initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 + i * 0.15 }} style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                  <span style={{ width: '40px', color: '#64748b', fontSize: '1.5rem' }}>#{i + 2}</span>
                  <span style={{ width: '200px', fontSize: '1.5rem' }}>{r.name}</span>
                  <div style={{ flex: 1, height: '40px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                    <motion.div initial={{ width: 0 }} animate={{ width: `${r.score}%` }} transition={{ delay: 0.6 + i * 0.15, duration: 0.8 }} style={{ height: '100%', background: 'linear-gradient(90deg, #a855f7, #ec4899)', borderRadius: '999px' }} />
                  </div>
                  <span style={{ width: '80px', textAlign: 'right', fontSize: '1.5rem', fontWeight: 'bold' }}>{r.score}%</span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
