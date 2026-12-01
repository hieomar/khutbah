'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  X,
  Headphones,
  Video,
  Loader2,
  Repeat,
  Repeat1,
} from 'lucide-react';
import { Teaching } from '../types/content';

interface GlobalPlayerProps {
  currentTrack: Teaching | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClose: () => void;
}

export default function GlobalPlayer({
  currentTrack,
  isPlaying,
  onTogglePlay,
  onClose,
}: GlobalPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentTrack?.durationSeconds || 0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one'>('off');

  // Sync play/pause state with the underlying <audio> element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack?.audioUrl) return;

    if (isPlaying) {
      audio.play().catch((err) => {
        console.error('Playback failed:', err);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, currentTrack?.audioUrl]);

  // Sync playback speed and mute state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
  }, [isMuted]);

  if (!currentTrack) return null;

  const effectiveDuration = duration || currentTrack.durationSeconds || 1;
  const progress = Math.min(100, (currentTime / effectiveDuration) * 100);

  const formatTime = (secs: number) => {
    const total = Math.floor(secs);
    const mins = Math.floor(total / 60);
    const remainder = total % 60;
    return `${mins}:${String(remainder).padStart(2, '0')}`;
  };

  const cycleSpeed = () => {
    const speeds = [1.0, 1.25, 1.5, 2.0];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    setPlaybackSpeed(speeds[nextIdx]);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !effectiveDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const newTime = (clickX / rect.width) * effectiveDuration;
    audio.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const skipBy = (deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextTime = Math.max(0, Math.min(effectiveDuration, audio.currentTime + deltaSeconds));
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 max-w-4xl mx-auto transition-all duration-300">
      {/* Hidden HTML5 audio element with progressive range-request streaming */}
      {currentTrack.audioUrl && (
        <audio
          ref={audioRef}
          src={currentTrack.audioUrl}
          preload="metadata"
          loop={repeatMode === 'one'}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onWaiting={() => setIsBuffering(true)}
          onCanPlay={() => setIsBuffering(false)}
          onPlaying={() => setIsBuffering(false)}
          onEnded={() => {
            if (repeatMode === 'off' && isPlaying) onTogglePlay();
          }}
        />
      )}

      <div className="bg-[#171717] text-canvas rounded-2xl sm:rounded-full p-3 sm:px-6 sm:py-3 shadow-2xl border border-white/10 backdrop-blur-md">
        {/* Progress Bar (at top of player) */}
        <div
          onClick={handleSeek}
          className="relative w-full h-1.5 bg-white/10 rounded-full mb-2.5 overflow-hidden group cursor-pointer"
        >
          <div
            className="h-full bg-accent-orange transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 w-full sm:w-auto truncate">
            <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0">
              {currentTrack.mediaType === 'audio' ? (
                <Headphones className="w-4 h-4 text-accent-gold" />
              ) : (
                <Video className="w-4 h-4 text-accent-orange" />
              )}
            </div>

            <div className="truncate pr-2 text-left">
              <p className="text-xs font-medium text-white truncate">{currentTrack.title}</p>
              <p className="text-[10px] text-canvas/70 truncate">
                {currentTrack.speaker} • {currentTrack.location}
              </p>
            </div>
          </div>

          {/* Center: Controls */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="font-mono text-[10px] text-canvas/60 hidden md:inline">
              {formatTime(currentTime)} / {currentTrack.duration}
            </span>

            <button
              onClick={() => skipBy(-15)}
              className="p-1 text-canvas/70 hover:text-white transition-colors cursor-pointer"
              title="Rewind 15s"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-full bg-white text-[#171717] flex items-center justify-center hover:bg-white/90 shadow-xs active:scale-95 transition-transform cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isBuffering || !currentTrack.audioUrl ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={() => skipBy(15)}
              className="p-1 text-canvas/70 hover:text-white transition-colors cursor-pointer"
              title="Forward 15s"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right: Speed, Repeat, Mute, Close */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={cycleSpeed}
              className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-canvas/80 hover:text-white transition-colors cursor-pointer"
              title="Playback speed"
            >
              {playbackSpeed}x
            </button>

            <button
              onClick={() => setRepeatMode((m) => (m === 'off' ? 'one' : 'off'))}
              className={`p-1 transition-colors cursor-pointer ${
                repeatMode === 'one'
                  ? 'text-accent-orange'
                  : 'text-canvas/70 hover:text-white'
              }`}
              title={repeatMode === 'one' ? 'Repeat: On' : 'Repeat: Off'}
              aria-label={repeatMode === 'one' ? 'Disable repeat' : 'Enable repeat'}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>

            <button
              onClick={() => setIsMuted(!isMuted)}
              className="p-1 text-canvas/70 hover:text-white transition-colors cursor-pointer"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <button
              onClick={onClose}
              className="p-1 text-canvas/50 hover:text-white transition-colors cursor-pointer"
              aria-label="Close player"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
