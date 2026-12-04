import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WearableApp } from './components/wearable/WearableApp';
import './index.css';

function Harness() {
  const [log, setLog] = useState<string[]>([]);
  return (
    <div style={{ minHeight: '100vh', background: '#0b1220' }}>
      <WearableApp
        userName="Genesis"
        isSimulated
        onExitWearable={() => setLog((items) => [...items, 'exit-main'])}
        onWearableLogout={() => setLog((items) => [...items, 'logout-main'])}
      />
      <p id="harness-log" style={{ color: '#99f6e4', textAlign: 'center', fontSize: 12 }}>
        {log.join(', ') || 'no main-app redirect'}
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
