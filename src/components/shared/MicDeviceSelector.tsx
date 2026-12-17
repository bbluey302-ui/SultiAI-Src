import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Mic } from 'lucide-react';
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
 *
 * Uses a custom dropdown (not a native <select>) so the popup respects the
 * app theme instead of rendering the OS-default bright popup.
 */
export const MicDeviceSelector: React.FC<MicDeviceSelectorProps> = ({
  disabled = false,
  className = '',
}) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() => getPreferredMicDeviceId());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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

  // Close the menu on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelect = (deviceId: string) => {
    sounds.playTap();
    setSelectedId(deviceId);
    setPreferredMicDeviceId(deviceId);
    setOpen(false);
  };

  const labelFor = (device: MediaDeviceInfo, index: number) =>
    device.label || `Microphone ${index + 1}`;

  const currentLabel = selectedId
    ? labelFor(
        devices.find((d) => d.deviceId === selectedId) ??
          ({ deviceId: selectedId, label: '' } as MediaDeviceInfo),
        devices.findIndex((d) => d.deviceId === selectedId)
      )
    : 'System default';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          sounds.playTap();
          setOpen((value) => !value);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl border px-3 py-1.5 transition-colors ${
          open ? 'border-brand/50 bg-surface' : 'border-line bg-surface hover:border-brand/40'
        } ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
      >
        <Mic className="h-3.5 w-3.5 shrink-0 text-brand" />
        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-muted">
          Mic
        </span>
        <span className="min-w-0 flex-1 truncate text-left text-[11px] font-bold text-ink">
          {currentLabel}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Microphone input device"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-line bg-elevated p-1 shadow-lg"
        >
          <li>
            <button
              type="button"
              role="option"
              aria-selected={selectedId === ''}
              onClick={() => handleSelect('')}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-bold transition-colors ${
                selectedId === '' ? 'bg-brand/10 text-brand' : 'text-ink hover:bg-brand/5'
              }`}
            >
              <Check
                className={`h-3.5 w-3.5 shrink-0 ${selectedId === '' ? 'opacity-100' : 'opacity-0'}`}
              />
              <span className="truncate">System default</span>
            </button>
          </li>
          {devices.map((device, index) => {
            const isSelected = device.deviceId === selectedId;
            return (
              <li key={device.deviceId || `mic-${index}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(device.deviceId)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-bold transition-colors ${
                    isSelected ? 'bg-brand/10 text-brand' : 'text-ink hover:bg-brand/5'
                  }`}
                >
                  <Check
                    className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <span className="truncate">{labelFor(device, index)}</span>
                </button>
              </li>
            );
          })}
          {devices.length === 0 && (
            <li className="px-2.5 py-2 text-[11px] font-semibold text-muted">
              No microphones detected
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
