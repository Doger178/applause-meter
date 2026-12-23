import { Routes, Route, Navigate } from 'react-router-dom';
import MainPanel from './pages/MainPanel.jsx';
import TelPanel from './pages/TelPanel.jsx';
import ProjectorScreen from './pages/ProjectorScreen.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MainPanel />} />
      <Route path="/tel" element={<TelPanel />} />
      <Route path="/projector" element={<ProjectorScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}