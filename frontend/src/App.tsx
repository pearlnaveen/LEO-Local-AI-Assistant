import React, { useState, useEffect } from 'react';
import { FloatingWidget } from './components/FloatingWidget';
import { Dashboard } from './components/Dashboard';
import './styles/globals.css';

export const App: React.FC = () => {
  const [view, setView] = useState<'widget' | 'dashboard'>('widget');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    if (viewParam === 'dashboard') {
      setView('dashboard');
    } else {
      setView('widget');
    }
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh', margin: 0, padding: 0 }}>
      {view === 'widget' ? <FloatingWidget /> : <Dashboard />}
    </div>
  );
};

export default App;
