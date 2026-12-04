import React from 'react';
import { LiveTranslationPanel } from './LiveTranslationPanel';

interface LiveTranslationScreenProps {
  onClose: () => void;
}

/** Full-screen Live Translation surface opened from the Home page. */
export const LiveTranslationScreen: React.FC<LiveTranslationScreenProps> = ({ onClose }) => (
  <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#0A121D]">
    <LiveTranslationPanel onClose={onClose} />
  </div>
);
