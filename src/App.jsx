import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home.jsx';
import HostPanel from './pages/HostPanel.jsx';
import DisplayScreen from './pages/DisplayScreen.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/host" element={<HostPanel />} />
      <Route path="/display" element={<DisplayScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
