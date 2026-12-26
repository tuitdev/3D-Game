import { TelegramWebApp } from '../types/vending';

function getWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

function supportsVersion(tg: TelegramWebApp, minVersion: string): boolean {
  if (typeof tg.isVersionAtLeast === 'function') {
    return tg.isVersionAtLeast(minVersion);
  }
  const current = parseFloat(tg.version ?? '0');
  return Number.isFinite(current) && current >= parseFloat(minVersion);
}

export function initTelegramWebApp(): { firstName: string | null } {
  const tg = getWebApp();
  if (!tg) return { firstName: null };

  try {
    tg.ready();
    tg.expand();
    if (supportsVersion(tg, '7.7') && typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes();
    }
    if (supportsVersion(tg, '6.1') && typeof tg.setHeaderColor === 'function') {
      tg.setHeaderColor('#090d16');
    }
  } catch {
    // Ignore bridge errors outside Telegram
  }

  const rawName = tg.initDataUnsafe?.user?.first_name;
  const firstName =
    typeof rawName === 'string' && rawName.trim().length > 0 ? rawName.trim() : null;
  return { firstName };
}

export function triggerHaptic(type: 'light' | 'medium' | 'heavy' = 'light'): void {
  const tg = getWebApp();
  if (!tg || !supportsVersion(tg, '6.1')) return;
  try {
    tg.HapticFeedback?.impactOccurred?.(type);
  } catch {
    // Ignore unsupported environments
  }
}

export function triggerHapticNotification(type: 'success' | 'warning' | 'error'): void {
  const tg = getWebApp();
  if (!tg || !supportsVersion(tg, '6.1')) return;
  try {
    tg.HapticFeedback?.notificationOccurred?.(type);
  } catch {
    // Ignore unsupported environments
  }
}

export function syncCloudSave(key: string, value: string): void {
  const tg = getWebApp();
  // CloudStorage requires Telegram WebApp API 6.9+
  if (!tg || !supportsVersion(tg, '6.9')) return;
  try {
    tg.CloudStorage?.setItem?.(key, value, () => {});
  } catch {
    // Ignore CloudStorage errors outside Telegram
  }
}
