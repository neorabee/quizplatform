"use client";

import { useSyncExternalStore } from "react";
import { Howl, Howler } from "howler";

export type SfxName =
  | "join-pop"
  | "whoosh"
  | "countdown-tick"
  | "countdown-go"
  | "timer-loop"
  | "answer-lock"
  | "correct"
  | "wrong"
  | "reveal-drumroll"
  | "rank-swap"
  | "fanfare";

export type MusicName = "lobby-loop" | "question-loop";

export type SoundName = SfxName | MusicName;

const MUSIC_TRACKS = new Set<string>(["lobby-loop", "question-loop"]);
const STORAGE_KEY = "quizblast:muted";

function resolveSoundPath(name: SoundName): string {
  return MUSIC_TRACKS.has(name) ? `/assets/music/${name}.mp3` : `/assets/sfx/${name}.mp3`;
}

class SoundManager {
  private howls = new Map<SoundName, Howl>();
  private missing = new Set<SoundName>();
  private activeLoops = new Map<SoundName, number>();
  private muted = false;
  private unlocked = false;
  private initialized = false;
  private listeners = new Set<() => void>();

  private init(): void {
    if (this.initialized || typeof window === "undefined") {
      return;
    }
    this.initialized = true;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      this.muted = saved === "1" || saved === "true";
    } catch {
      this.muted = false;
    }

    Howler.mute(this.muted);

    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      if (Howler.ctx && Howler.ctx.state === "suspended") {
        void Howler.ctx.resume().catch(() => {
          // Graceful no-op if browser still blocks audio
        });
      }
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };

    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  private getOrCreateHowl(name: SoundName, isLoop: boolean, volume: number): Howl | null {
    this.init();
    if (typeof window === "undefined" || this.missing.has(name)) {
      return null;
    }

    const existing = this.howls.get(name);
    if (existing) {
      existing.loop(isLoop);
      existing.volume(volume);
      return existing;
    }

    const src = resolveSoundPath(name);
    const howl = new Howl({
      src: [src],
      loop: isLoop,
      volume,
      preload: true,
      onloaderror: () => {
        this.missing.add(name);
        this.howls.delete(name);
        this.activeLoops.delete(name);
      },
      onplayerror: () => {
        // Graceful no-op if browser blocks playback before gesture
      },
    });

    this.howls.set(name, howl);
    return howl;
  }

  play(name: SfxName, volume = 0.7): void {
    this.init();
    if (this.muted || this.missing.has(name)) {
      return;
    }
    const howl = this.getOrCreateHowl(name, false, volume);
    if (!howl) return;
    try {
      howl.play();
    } catch {
      // Graceful no-op
    }
  }

  loop(name: SoundName, volume?: number): void {
    this.init();
    if (this.missing.has(name)) {
      return;
    }
    if (this.activeLoops.has(name)) {
      return;
    }
    const defaultVol = name === "question-loop" ? 0.22 : 0.38;
    const howl = this.getOrCreateHowl(name, true, volume ?? defaultVol);
    if (!howl) return;
    try {
      const id = howl.play();
      this.activeLoops.set(name, id);
    } catch {
      // Graceful no-op
    }
  }

  stopLoop(name: SoundName): void {
    const howl = this.howls.get(name);
    const id = this.activeLoops.get(name);
    if (howl && id !== undefined) {
      try {
        howl.stop(id);
      } catch {
        // Graceful no-op
      }
    }
    this.activeLoops.delete(name);
  }

  stopAllLoops(): void {
    for (const name of Array.from(this.activeLoops.keys())) {
      this.stopLoop(name);
    }
  }

  isMuted(): boolean {
    this.init();
    return this.muted;
  }

  mute(nextMuted = true): void {
    this.setMuted(nextMuted);
  }

  setMuted(nextMuted: boolean): void {
    this.init();
    this.muted = nextMuted;
    Howler.mute(nextMuted);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, nextMuted ? "1" : "0");
      } catch {
        // Ignore storage quota errors
      }
    }
    this.emit();
  }

  toggleMute(): boolean {
    const next = !this.isMuted();
    this.setMuted(next);
    return next;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.init();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): boolean => {
    this.init();
    return this.muted;
  };

  getServerSnapshot = (): boolean => {
    return false;
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const sound = new SoundManager();

export function useSoundMuted(): [boolean, () => void] {
  const muted = useSyncExternalStore(sound.subscribe, sound.getSnapshot, sound.getServerSnapshot);
  return [muted, () => sound.toggleMute()];
}
