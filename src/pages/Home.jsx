import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Home() {
  const [sid, setSid] = useState('');
  const nav = useNavigate();

  function newSession() {
    const id = Math.random().toString(36).slice(2, 8);
    nav(`/host?session=${id}`);
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '2rem', marginBottom: '1.5rem' }}>🎤 Аплодисметр</h1>

      <button onClick={newSession} style={bigBtn}>
        Создать новую сессию (ведущий)
      </button>

      <div style={{ marginTop: '2rem' }}>
        <h3 style={{ marginBottom: '0.5rem' }}>Открыть экран для зала</h3>
        <input
          placeholder="ID сессии"
          value={sid}
          onChange={(e) => setSid(e.target.value.trim())}
          style={{ fontSize: '1rem', padding: '0.6rem', marginRight: '0.5rem', border: '2px solid #334155', background: '#1e293b', color: 'white', borderRadius: '0.5rem' }}
        />
        <button
          onClick={() => nav(`/display?session=${sid}`)}
          style={{ ...bigBtn, display: 'inline-block', width: 'auto', marginTop: 0 }}
        >
          Открыть
        </button>
      </div>
    </div>
  );
}

const bigBtn = {
  width: '100%',
  padding: '1rem 1.5rem',
  fontSize: '1.1rem',
  background: '#6366f1',
  color: 'white',
  border: 'none',
  borderRadius: '0.75rem',
  cursor: 'pointer',
  fontWeight: 'bold',
};
