import React, { useEffect, useState } from 'react';
import { ChevronDown, Mic } from 'lucide-react';
import {
  getPreferredMicDeviceId,
  listAudioInputDevices,
  setPreferredMicDeviceId,
  subscribeToDeviceChanges,
} from '../../utils/micDevices';
import { sounds } from '../../utils/soundEffects';

interface MicDeviceSelectorProps {
  disabled?: boolean;
  className?: string;
}

/**
 * Compact microphone picker. Lists every `audioinput` device the browser
 * reports, defaults to the system/browser default, persists the choice, and
 * refreshes automatically when devices are plugged in or removed
 * (`devicechange`). Device labels stay hidden until mic permission is granted;
 * in that case we still show "Microphone 1/2…" fallbacks.
 */
export const MicDeviceSelector: React.FC<MicDeviceSelectorProps> = ({
  disabled = false,
  className = '',
}) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() => getPreferredMicDeviceId());

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const list = await listAudioInputDevices();
      if (cancelled) return;
      setDevices(list);
      // If the saved device vanished, fall back to the system default.
      const saved = getPreferredMicDeviceId();
      if (saved && !list.some((d) => d.deviceId === saved)) {
        setPreferredMicDeviceId('');
        setSelectedId('');
      }
    };
    void refresh();
    const unsubscribe = subscribeToDeviceChanges(() => void refresh());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleChange = (deviceId: string) => {
    sounds.playTap();
    setSelectedId(deviceId);
    setPreferredMicDeviceId(deviceId);
  };

  const labelFor = (device: MediaDeviceInfo, index: number) =>
    device.label || `Microphone ${index + 1}`;

  return (
    <label
      className={`flex min-h-[40px] items-center gap-2 rounded-2xl border border-teal-300/70 dark:border-teal-400/40 bg-white/80 dark:bg-teal-500/10 px-3 py-1.5 transition-colors hover:border-teal-500/60 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/30 ${
        disabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
      } ${className}`}
    >
      <Mic className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
      <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-teal-700 dark:text-teal-300">
        Mic
      </span>
      <span className="relative min-w-0 flex-1">
        <select
          value={selectedId}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          className="w-full appearance-none truncate bg-transparent text-[11px] font-bold text-stone-800 dark:text-stone-200 focus:outline-none cursor-pointer"
          aria-label="Microphone input device"
        >
          <option value="">System default</option>
          {devices.map((device, index) => (
            <option key={device.deviceId || `mic-${index}`} value={device.deviceId}>
              {labelFor(device, index)}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-500" />
      </span>
    </label>
  );
};
