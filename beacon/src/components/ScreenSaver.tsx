import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { format } from 'date-fns';
import { withDeviceSession } from '../api/device-session';
import {
  normalizeScreenSaverMode,
  screenSaverModeShowsPhotos,
  type ScreenSaverMode,
} from '../display/screen-saver-mode';
import type { BeaconSettings } from '../hooks/useSettings';
import { usePhotos } from '../hooks/usePhotos';
import { useTranslation } from '../i18n';
import type { PhotoTransition } from '../types/photos';

const POSITION_INTERVAL = 30_000; // move clock every 30s
const PHOTO_SOURCES = ['ha_media', 'local', 'google_photos'] as const;

interface ScreenSaverProps {
  enabled?: boolean;
  dimEnabled?: boolean;
  dimTimeoutMin?: number;
  /** Minutes of inactivity before the screensaver. Defaults to 5, matching `screenSaverTimeout`. */
  screenSaverTimeoutMin?: number;
  /** Clock is the default so existing installs keep the floating clock. */
  mode?: ScreenSaverMode;
  photoDirectory?: string;
  photoInterval?: number;
  photoTransition?: PhotoTransition;
  showWeather?: boolean;
  weatherText?: string;
  /**
   * Wake immediately and stay awake. An intercom call sets this while it is
   * ringing, outgoing, or connected. Clearing it restarts the idle timer.
   */
  suppressed?: boolean;
}

type DisplayScreenSaverSettings = Pick<
  BeaconSettings,
  | 'screenSaverEnabled'
  | 'dimEnabled'
  | 'dimTimeout'
  | 'screenSaverTimeout'
  | 'screenSaverMode'
  | 'photoDirectory'
  | 'photoInterval'
  | 'photoTransition'
  | 'showWeatherOnPhotos'
>;

/** Same display settings on the main dashboard and on Kid Display. */
export function DisplayScreenSaver({
  settings,
  weatherText,
  suppressed = false,
}: {
  settings: DisplayScreenSaverSettings;
  weatherText?: string;
  suppressed?: boolean;
}) {
  return (
    <ScreenSaver
      enabled={settings.screenSaverEnabled}
      dimEnabled={settings.dimEnabled}
      dimTimeoutMin={settings.dimTimeout}
      screenSaverTimeoutMin={settings.screenSaverTimeout}
      mode={settings.screenSaverMode}
      showWeather={settings.showWeatherOnPhotos}
      weatherText={weatherText}
      photoDirectory={settings.photoDirectory}
      photoInterval={settings.photoInterval}
      photoTransition={settings.photoTransition}
      suppressed={suppressed}
    />
  );
}

export function ScreenSaver({
  enabled = true,
  dimEnabled = enabled,
  dimTimeoutMin = 5,
  screenSaverTimeoutMin = 5,
  mode = 'clock',
  photoDirectory,
  photoInterval = 30,
  photoTransition = 'fade',
  showWeather = false,
  weatherText,
  suppressed = false,
}: ScreenSaverProps) {
  const requestedMode = normalizeScreenSaverMode(mode);
  const [idleMs, setIdleMs] = useState(0);
  const [photoFallback, setPhotoFallback] = useState(false);
  const [now, setNow] = useState(new Date());
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const lastActivityRef = useRef(Date.now());

  const dimAfterMs = dimEnabled ? dimTimeoutMin * 60_000 : Infinity;
  const screenSaverAfterMs = enabled ? screenSaverTimeoutMin * 60_000 : Infinity;
  const dimmed = !suppressed && idleMs >= dimAfterMs;
  const showSaver = !suppressed && idleMs >= screenSaverAfterMs;
  const showPhotos = showSaver && screenSaverModeShowsPhotos(requestedMode) && !photoFallback;
  const showClock = showSaver && (!showPhotos || requestedMode === 'photos_clock');

  const onPhotosUnavailable = useCallback(() => {
    setPhotoFallback(true);
  }, []);

  useEffect(() => {
    setPhotoFallback(false);
  }, [requestedMode, showSaver]);

  // Calls and parent settings pause both timers. Start fresh when they close.
  const paused = suppressed || (!enabled && !dimEnabled);
  useLayoutEffect(() => {
    lastActivityRef.current = Date.now();
    setIdleMs(0);
  }, [paused]);

  // Both deadlines count from the same interaction. Only schedule the next
  // one, and stop checking once the last enabled deadline has passed.
  useLayoutEffect(() => {
    if (paused) return;
    let timer: number | undefined;
    let waitingForFirst = false;
    const check = () => {
      const idle = Date.now() - lastActivityRef.current;
      waitingForFirst = idle < Math.min(dimAfterMs, screenSaverAfterMs);
      setIdleMs(waitingForFirst ? 0 : idle);
      const next = Math.min(
        idle < dimAfterMs ? dimAfterMs : Infinity,
        idle < screenSaverAfterMs ? screenSaverAfterMs : Infinity,
      );
      timer = Number.isFinite(next) ? window.setTimeout(check, next - idle) : undefined;
    };
    const wake = (event: Event) => {
      lastActivityRef.current = Date.now();
      // While awake, the pending check will account for new activity.
      // Avoid replacing a timer on every mouse or touch movement.
      if (waitingForFirst) return;
      // A wake key must not activate a button still focused behind the overlay.
      if (event.type === 'keydown') {
        event.preventDefault();
        event.stopPropagation();
      }
      window.clearTimeout(timer);
      check();
    };

    check();
    const events = ['mousemove', 'mousedown', 'click', 'touchstart', 'touchmove', 'wheel', 'scroll'];
    window.addEventListener('keydown', wake, true);
    events.forEach((event) => window.addEventListener(event, wake, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', wake, true);
      events.forEach((event) => window.removeEventListener(event, wake));
    };
  }, [paused, dimAfterMs, screenSaverAfterMs]);

  // Clock tick for screensaver
  useEffect(() => {
    if (!showClock) return;
    setNow(new Date());
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, [showClock]);

  // Move screensaver clock position periodically to prevent burn-in
  useEffect(() => {
    if (!showClock) return;

    const move = () => {
      setPosition({
        x: 15 + Math.random() * 70, // 15%–85%
        y: 15 + Math.random() * 70,
      });
    };

    move(); // initial position
    const interval = setInterval(move, POSITION_INTERVAL);
    return () => clearInterval(interval);
  }, [showClock]);

  if (!showSaver && !dimmed) return null;

  const visibleMode = showPhotos ? requestedMode : 'clock';
  const photoWeather = visibleMode === 'photos_clock' && showWeather && weatherText;

  return (
    <>
      {showSaver && (
        <div
          className="screensaver-overlay"
          data-testid="screensaver-overlay"
          data-screensaver-mode={visibleMode}
        >
          {showPhotos && (
            <ScreenSaverSlideshow
              photoDirectory={photoDirectory}
              intervalSeconds={photoInterval}
              transition={photoTransition}
              onUnavailable={onPhotosUnavailable}
            />
          )}
          {showClock && (
            <div
              className={`screensaver-clock${photoWeather ? ' screensaver-clock--weather' : ''}`}
              data-testid="screensaver-clock"
              style={{
                left: `${position.x}%`,
                top: `${position.y}%`,
                // Move within the space left after accounting for the entire clock and weather.
                transform: photoWeather ? `translate(-${position.x}%, -${position.y}%)` : undefined,
              }}
            >
              <div className="screensaver-time">{format(now, 'h:mm')}</div>
              <div className="screensaver-date">{format(now, 'EEEE, MMMM d')}</div>
              {photoWeather && <div className="photo-frame-weather">{photoWeather}</div>}
            </div>
          )}
        </div>
      )}
      {dimmed && <div className="screensaver-dim" data-testid="screensaver-dim" />}
    </>
  );
}

function ScreenSaverSlideshow({
  photoDirectory,
  intervalSeconds,
  transition,
  onUnavailable,
}: {
  photoDirectory?: string;
  intervalSeconds: number;
  transition: PhotoTransition;
  onUnavailable: () => void;
}) {
  const { t } = useTranslation();
  const { currentPhoto, photoCount, loading } = usePhotos(
    [...PHOTO_SOURCES],
    intervalSeconds,
    photoDirectory,
  );

  useEffect(() => {
    if (loading || photoCount > 0) return;
    onUnavailable();
  }, [loading, photoCount, onUnavailable]);

  if (!currentPhoto) return null;

  const src = withDeviceSession(currentPhoto.url);
  const motion = transition === 'slide' ? 'slide' : 'fade';

  return (
    <div
      key={currentPhoto.url}
      className={`screensaver-photo screensaver-photo--${motion}`}
      data-testid="screensaver-photo"
    >
      <img src={src} alt={currentPhoto.caption || t('photoFrame.photoAlt')} />
    </div>
  );
}
