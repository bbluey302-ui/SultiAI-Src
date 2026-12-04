export type DeviceClass = 'wearable' | 'mobile' | 'desktop' | 'unknown';

export interface DeviceClassification {
  deviceClass: DeviceClass;
  confidence: 'high' | 'medium' | 'low';
  signals: string[];
  isWearableScreenProfile: boolean;
}

/**
 * Configurable wearable-like screen profile ranges (CSS pixels).
 * Covers Galaxy Watch 8 (220x220) and other small, nearly square wearable viewports.
 */
export const WEARABLE_SCREEN_CONFIG = {
  minDimensionPx: 180,
  maxDimensionPx: 320,
  minAspectRatio: 0.85,
} as const;

const WEARABLE_UA_PATTERN =
  /wear\s?os|android\s+wear|galaxy\s+watch|pixel\s+watch|tizen|harmonyos|smartwatch|watchos|applewatch/i;
const MOBILE_UA_PATTERN =
  /android|iphone|ipod|ipad|mobile|blackberry|iemobile|opera mini/i;

export function classifyDevice(): DeviceClassification {
  if (typeof window === 'undefined') {
    return {
      deviceClass: 'desktop',
      confidence: 'low',
      signals: ['ssr'],
      isWearableScreenProfile: false,
    };
  }

  const ua = navigator.userAgent || '';
  const signals: string[] = [];
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0;

  const vw = window.innerWidth || 9999;
  const vh = window.innerHeight || 9999;
  const minViewport = Math.min(vw, vh);
  const maxViewport = Math.max(vw, vh);
  const aspectRatio = maxViewport > 0 ? minViewport / maxViewport : 0;

  const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const maxScreen = Math.max(window.screen?.width || 9999, window.screen?.height || 9999);

  if (WEARABLE_UA_PATTERN.test(ua)) {
    signals.push('ua:wearable');
    if (coarsePointer) signals.push('pointer:coarse');
    if (maxScreen <= 600) signals.push(`screen:${maxScreen}px`);
    return {
      deviceClass: 'wearable',
      confidence: 'high',
      signals,
      isWearableScreenProfile: true,
    };
  }

  const matchesWearableViewport =
    minViewport >= WEARABLE_SCREEN_CONFIG.minDimensionPx &&
    maxViewport <= WEARABLE_SCREEN_CONFIG.maxDimensionPx &&
    aspectRatio >= WEARABLE_SCREEN_CONFIG.minAspectRatio;

  if (matchesWearableViewport && (coarsePointer || noHover || hasTouch)) {
    signals.push(
      `viewport:${vw}x${vh}`,
      `ratio:${aspectRatio.toFixed(2)}`,
      coarsePointer ? 'pointer:coarse' : 'touch-or-nohover'
    );
    return {
      deviceClass: 'wearable',
      confidence: 'medium',
      signals,
      isWearableScreenProfile: true,
    };
  }

  if (MOBILE_UA_PATTERN.test(ua)) {
    signals.push('ua:mobile');
    if (coarsePointer) signals.push('pointer:coarse');
    return {
      deviceClass: 'mobile',
      confidence: 'high',
      signals,
      isWearableScreenProfile: false,
    };
  }

  if (!coarsePointer && !noHover && minScreen >= 768) {
    signals.push('pointer:fine', `screen:${minScreen}px`);
    return {
      deviceClass: 'desktop',
      confidence: 'high',
      signals,
      isWearableScreenProfile: false,
    };
  }

  signals.push(`viewport:${vw}x${vh}`, 'fallback:unknown');
  return {
    deviceClass: 'unknown',
    confidence: 'low',
    signals,
    isWearableScreenProfile: false,
  };
}
