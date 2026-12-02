'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { Teaching } from '../types/content';

interface PlayerContextValue {
  currentTrack: Teaching | null;
  isPlaying: boolean;
  isMinimized: boolean;
  playTeaching: (teaching: Teaching) => Promise<void>;
  togglePlay: () => void;
  closePlayer: () => void;
  setMinimized: (minimized: boolean) => void;
  toggleMinimize: () => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<Teaching | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  const playTeaching = useCallback(
    async (teaching: Teaching) => {
      if (currentTrack?.id === teaching.id) {
        setIsPlaying((prev) => !prev);
        return;
      }

      setCurrentTrack(teaching);
      setIsPlaying(true);
      // When playing a video, start expanded so it plays as a video; audio starts as the compact bar.
      setIsMinimized(teaching.mediaType !== 'video');

      if (!teaching.audioUrl) {
        try {
          const res = await fetch(`/api/media/${teaching.id}/playback`);
          if (res.ok) {
            const data = await res.json();
            const url = data.mediaUrl || data.playbackUrl || data.url || data.audioUrl;
            if (url) {
              setCurrentTrack((prev) =>
                prev?.id === teaching.id ? { ...prev, audioUrl: url } : prev
              );
            }
          }
        } catch (error) {
          console.error('Failed to load playback URL:', error);
        }
      }
    },
    [currentTrack?.id]
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const closePlayer = useCallback(() => {
    setIsPlaying(false);
    setCurrentTrack(null);
    setIsMinimized(false);
  }, []);

  const toggleMinimize = useCallback(() => {
    setIsMinimized((prev) => !prev);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        isMinimized,
        playTeaching,
        togglePlay,
        closePlayer,
        setMinimized: setIsMinimized,
        toggleMinimize,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return ctx;
}
