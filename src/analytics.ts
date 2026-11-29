/**
 * Minimal GA4 wrapper.
 *
 * The measurement ID comes from the build-time env var VITE_GA_ID
 * (set as the repository variable GA_MEASUREMENT_ID in GitHub Actions).
 * When it is not set, every function here is a no-op, so local dev and
 * forks never send data.
 */

type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
  }
}

function readGaId(): string {
  try {
    // import.meta.env only exists under Vite; tests run in plain Node.
    return ((import.meta.env?.VITE_GA_ID as string | undefined) ?? '').trim();
  } catch {
    return '';
  }
}

const GA_ID: string = readGaId();
let initialized = false;

export function initAnalytics(): void {
  if (initialized || !GA_ID || typeof window === 'undefined') return;
  initialized = true;
  try {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
  } catch {
    // analytics must never break the game
  }
}

export function trackEvent(name: string, params: Record<string, string | number | boolean> = {}): void {
  if (!GA_ID) return;
  try {
    window.gtag?.('event', name, params);
  } catch {
    // ignore
  }
}
