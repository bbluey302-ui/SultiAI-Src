import React, { useState } from 'react';
import { User } from 'lucide-react';

/**
 * Derive one or two uppercase initials from a display name or email address.
 * Returns '' when there is nothing sensible to show.
 */
export function getUserInitials(name?: string | null): string {
  const raw = (name || '').trim();
  if (!raw) return '';

  // Email logins: the local part reads better than the domain.
  const source = raw.includes('@') ? raw.split('@')[0] : raw;
  const words = source
    .split(/[\s._-]+/)
    .map((word) => word.trim())
    .filter(Boolean);

  if (words.length === 0) return '';

  // Array.from keeps emoji / surrogate pairs intact.
  const first = Array.from(words[0])[0] || '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] || '' : '';

  return `${first}${last}`.toUpperCase();
}

export interface UserAvatarProps {
  /** Avatar/photo URL. Empty, missing or broken URLs render the fallback. */
  src?: string | null;
  /** Display name used to build the initials fallback. */
  name?: string | null;
  /** Pass '' for decorative avatars (e.g. inside a button that has its own aria-label). */
  alt?: string;
  /** Sizing / shape / border classes for the avatar box (e.g. "w-10 h-10 rounded-full"). */
  className?: string;
  imageClassName?: string;
  /** Text sizing for the initials fallback (defaults to text-sm). */
  fallbackClassName?: string;
  iconClassName?: string;
  /** Render the default person icon when there are no initials either. */
  showIconWhenEmpty?: boolean;
  /** Custom fallback that wins over the initials/icon (e.g. a LogIn icon). */
  fallback?: React.ReactNode;
  loading?: 'eager' | 'lazy';
  onError?: React.ReactEventHandler<HTMLImageElement>;
}

/**
 * Avatar with a guaranteed fallback.
 *
 * - Google / OAuth photos are requested with `referrerPolicy="no-referrer"` so
 *   they are not rejected on the first load.
 * - A broken image never reaches the page: `onError` swaps in the learner's
 *   initials (or the person icon) instead of a broken-image glyph.
 * - A new `src` (e.g. the OAuth photo arriving after first login) retries the
 *   image even if the previous URL failed.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  alt,
  className = '',
  imageClassName = '',
  fallbackClassName = 'text-sm',
  iconClassName = 'w-1/2 h-1/2',
  showIconWhenEmpty = true,
  fallback,
  loading = 'lazy',
  onError,
}) => {
  const url = typeof src === 'string' ? src.trim() : '';
  // Track which URL failed / loaded instead of booleans so a fresh URL always
  // retries even if the previous photo errored out.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const initials = getUserInitials(name);
  const isLoaded = Boolean(url) && loadedUrl === url;
  const showImage = Boolean(url) && failedUrl !== url;

  const renderFallback = () => {
    if (fallback !== undefined) return fallback;
    if (initials) {
      return (
        <span
          aria-hidden="true"
          className={`flex items-center justify-center w-full h-full bg-brand-soft text-brand font-black uppercase leading-none ${fallbackClassName}`}
        >
          {initials}
        </span>
      );
    }
    if (!showIconWhenEmpty) return null;
    return (
      <span
        aria-hidden="true"
        className="flex items-center justify-center w-full h-full bg-brand-soft text-brand"
      >
        <User className={iconClassName} />
      </span>
    );
  };

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${className}`}
    >
      {/* The fallback sits underneath the photo, so initials are visible while
          the image is still loading and stay put if it never arrives. */}
      {!isLoaded && renderFallback()}
      {showImage && (
        <img
          src={url}
          alt={alt === undefined ? name || '' : alt}
          referrerPolicy="no-referrer"
          loading={loading}
          decoding="async"
          draggable={false}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${imageClassName}`}
          onLoad={() => setLoadedUrl(url)}
          onError={(event) => {
            setFailedUrl(url);
            onError?.(event);
          }}
        />
      )}
    </span>
  );
};

export default UserAvatar;
