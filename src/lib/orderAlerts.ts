'use client';

let sharedAudioCtx: AudioContext | null = null;
let readyAudioEl: HTMLAudioElement | null = null;
let audioUnlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getReadyAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!readyAudioEl) {
    readyAudioEl = new Audio('/Audio/ready.mp3');
    readyAudioEl.preload = 'auto';
    readyAudioEl.volume = 0.95;
  }
  return readyAudioEl;
}

/**
 * Silently primes /Audio/ready.mp3 and AudioContext on the customer's first interaction
 * so mobile browsers permit playback later when the kitchen marks an order Ready.
 */
export function unlockOrderReadyAudio(): void {
  if (typeof window === 'undefined' || audioUnlocked) return;
  try {
    getAudioContext();
    const audio = getReadyAudio();
    if (!audio) return;
    audio.muted = true;
    const promise = audio.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          audioUnlocked = true;
        })
        .catch(() => {
          audio.muted = false;
        });
    } else {
      audio.muted = false;
      audioUnlocked = true;
    }
  } catch {
    // ignore browser unlock errors
  }
}

function playSynthReadyChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880]; // D5 -> F#5 -> A5 fallback triad

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.14;
      const duration = idx === notes.length - 1 ? 0.55 : 0.25;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

/**
 * Plays the custom Paris Cafe Order Ready tone (/Audio/ready.mp3),
 * falling back to a soft synthesized chime if playback is unavailable.
 */
export function playOrderReadyChime(): void {
  try {
    const audio = getReadyAudio();
    if (audio) {
      audioUnlocked = true;
      audio.muted = false;
      audio.volume = 0.95;
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          playSynthReadyChime();
        });
      }
      return;
    }
    playSynthReadyChime();
  } catch {
    playSynthReadyChime();
  }
}

export type BrowserNotifPermissionState = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotifPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showOrderBrowserNotification(options: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  try {
    const notif = new Notification(options.title, {
      body: options.body,
      icon: '/Logo/light%20logo%202.png',
      badge: '/Logo/light%20logo%202.png',
      tag: options.tag || 'paris-cafe-order-ready',
    });

    notif.onclick = () => {
      window.focus();
      if (options.url) {
        window.location.href = options.url;
      }
      notif.close();
    };
  } catch {
    // Some Android Chrome mobile tabs throw on direct Notification constructor;
    // try ServiceWorkerRegistration fallback if registered.
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(options.title, {
            body: options.body,
            icon: '/Logo/light%20logo%202.png',
            tag: options.tag || 'paris-cafe-order-ready',
            data: { url: options.url || '/orders' },
          })
        )
        .catch(() => {});
    }
  }
}
