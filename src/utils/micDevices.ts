/**
 * Microphone input device helpers.
 *
 * Centralises audio-input enumeration, the learner's preferred device
 * (persisted in localStorage), `devicechange` subscription, and constrained
 * `getUserMedia` requests that fall back to the system default when a specific
 * device disappears or rejects the constraint.
 */

const STORAGE_KEY = 'sultiai_mic_device_id';

export function getPreferredMicDeviceId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setPreferredMicDeviceId(deviceId: string): void {
  try {
    if (deviceId) {
      localStorage.setItem(STORAGE_KEY, deviceId);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage unavailable (private mode) — selection stays session-only.
  }
}

/** Lists every audio input the browser can see. Labels may be empty until
 * microphone permission has been granted at least once. */
export async function listAudioInputDevices(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'audioinput');
  } catch {
    return [];
  }
}

/** Subscribes to `devicechange` so newly plugged-in earphones/external mics
 * refresh the selector. Returns an unsubscribe function. */
export function subscribeToDeviceChanges(onChange: () => void): () => void {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!mediaDevices?.addEventListener) return () => undefined;
  mediaDevices.addEventListener('devicechange', onChange);
  return () => mediaDevices.removeEventListener('devicechange', onChange);
}

function isDeviceConstraintError(err: unknown): boolean {
  const name = (err as DOMException | undefined)?.name;
  return (
    name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError'
  );
}

/**
 * Opens a microphone stream. When `deviceId` (or the stored preference) is
 * provided the request uses an exact `deviceId` constraint; if that device is
 * gone or rejects the constraint we retry with the plain audio constraints so
 * recording still works on the system default.
 */
export async function requestMicStream(deviceId?: string): Promise<MediaStream> {
  const constraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  const preferred = deviceId ?? getPreferredMicDeviceId();
  if (preferred && navigator.mediaDevices?.getUserMedia) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { ...constraints, deviceId: { exact: preferred } },
      });
    } catch (err) {
      if (!isDeviceConstraintError(err)) throw err;
      // Device unplugged or constraint rejected — fall back to default mic.
    }
  }

  return navigator.mediaDevices.getUserMedia({ audio: constraints });
}

/** Friendly, specific message for the most recent microphone failure. */
export function microphoneErrorMessage(err: unknown): string {
  const name = (err as DOMException | undefined)?.name;
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone permission was denied. Allow microphone access in your browser settings (tap the lock/tune icon in the address bar), then try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found. Connect an earphone mic, headset, or external microphone, then try again.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone is busy in another app or cannot be started. Close other apps using the mic and try again.';
    case 'OverconstrainedError':
      return 'The selected microphone is no longer available. Choose another input or use the system default.';
    default:
      return 'Could not open the microphone. Check that a mic is connected and try again.';
  }
}
