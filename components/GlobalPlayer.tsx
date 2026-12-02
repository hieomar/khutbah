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
  Minimize2,
  Maximize2,
} from 'lucide-react';
import { Teaching } from '../types/content';
import { usePlayer } from './PlayerContext';

export default function GlobalPlayer() {
  const { currentTrack, isPlaying, isMinimized, togglePlay, closePlayer, toggleMinimize } =
    usePlayer();

  if (!currentTrack) return null;

  return (
    <PlayerContent
      key={currentTrack.id}
      currentTrack={currentTrack}
      isPlaying={isPlaying}
      isMinimized={isMinimized}
      onTogglePlay={togglePlay}
      onClose={closePlayer}
      onToggleMinimize={toggleMinimize}
    />
  );
}

interface PlayerContentProps {
  currentTrack: Teaching;
  isPlaying: boolean;
  isMinimized: boolean;
  onTogglePlay: () => void;
  onClose: () => void;
  onToggleMinimize: () => void;
}

function PlayerContent({
  currentTrack,
  isPlaying,
  isMinimized,
  onTogglePlay,
  onClose,
  onToggleMinimize,
}: PlayerContentProps) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentTrack.durationSeconds || 0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one'>('off');

  const isVideo = currentTrack.mediaType === 'video';
  const showExpandedVideo = isVideo && !isMinimized;

  // Sync play/pause state with the underlying <audio> or <video> element
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || !currentTrack.audioUrl) return;

    if (isPlaying) {
      media.play().catch((err) => {
        console.error('Playback failed:', err);
      });
    } else {
      media.pause();
    }
  }, [isPlaying, currentTrack.audioUrl]);

  // Sync playback speed
  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    media.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  // Sync mute state
  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    media.muted = isMuted;
  }, [isMuted]);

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
    const media = mediaRef.current;
    if (!media || !effectiveDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const newTime = (clickX / rect.width) * effectiveDuration;
    media.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const skipBy = (deltaSeconds: number) => {
    const media = mediaRef.current;
    if (!media) return;
    const nextTime = Math.max(0, Math.min(effectiveDuration, media.currentTime + deltaSeconds));
    media.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const mediaEvents = {
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) =>
      setCurrentTime(e.currentTarget.currentTime),
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      if (Number.isFinite(e.currentTarget.duration)) {
        setDuration(e.currentTarget.duration);
      }
    },
    onWaiting: () => setIsBuffering(true),
    onCanPlay: () => setIsBuffering(false),
    onPlaying: () => setIsBuffering(false),
    onEnded: () => {
      if (repeatMode === 'off' && isPlaying) onTogglePlay();
    },
  };

  return (
    <>
      {/* Single persistent media element so minimizing/maximizing never unmounts or restarts playback */}
      {currentTrack.audioUrl &&
        (isVideo ? (
          <div
            className={
              showExpandedVideo
                ? 'fixed inset-0 z-50 bg-black text-canvas flex flex-col w-screen h-screen'
                : 'hidden'
            }
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#171717]/90 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <Video className="w-4 h-4 text-accent-orange" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{currentTrack.title}</p>
                  <p className="text-xs text-canvas/70 truncate">
                    {currentTrack.speaker} • {currentTrack.location}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={onToggleMinimize}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer"
                  title="Minimize to listen in background"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Minimize</span>
                </button>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-full text-canvas/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close player"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Video Viewport */}
            <div className="relative flex-1 min-h-0 bg-black w-full flex items-center justify-center">
              <video
                ref={(el) => {
                  mediaRef.current = el;
                }}
                src={currentTrack.audioUrl}
                poster={currentTrack.videoThumbnail}
                preload="metadata"
                playsInline
                loop={repeatMode === 'one'}
                onClick={onTogglePlay}
                className="w-full h-full object-contain cursor-pointer"
                {...mediaEvents}
              />
            </div>

            {/* Fullscreen Controls */}
            <div className="p-4 bg-[#171717] shrink-0">
              <div
                onClick={handleSeek}
                className="relative w-full h-1.5 bg-white/10 rounded-full mb-3 overflow-hidden group cursor-pointer"
              >
                <div
                  className="h-full bg-accent-orange transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-canvas/70">
                  {formatTime(currentTime)} / {currentTrack.duration}
                </span>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => skipBy(-15)}
                    className="p-1.5 text-canvas/70 hover:text-white transition-colors cursor-pointer"
                    title="Rewind 15s"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    onClick={onTogglePlay}
                    className="w-10 h-10 rounded-full bg-white text-[#171717] flex items-center justify-center hover:bg-white/90 shadow-xs active:scale-95 transition-transform cursor-pointer"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isBuffering || !currentTrack.audioUrl ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    onClick={() => skipBy(15)}
                    className="p-1.5 text-canvas/70 hover:text-white transition-colors cursor-pointer"
                    title="Forward 15s"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={cycleSpeed}
                    className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-mono text-canvas/80 hover:text-white transition-colors cursor-pointer"
                    title="Playback speed"
                  >
                    {playbackSpeed}x
                  </button>

                  <button
                    onClick={() => setRepeatMode((m) => (m === 'off' ? 'one' : 'off'))}
                    className={`p-1.5 transition-colors cursor-pointer ${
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
                    className="p-1.5 text-canvas/70 hover:text-white transition-colors cursor-pointer"
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <audio
            ref={(el) => {
              mediaRef.current = el;
            }}
            src={currentTrack.audioUrl}
            preload="metadata"
            loop={repeatMode === 'one'}
            {...mediaEvents}
          />
        ))}

      {/* Loading state when video URL is still being fetched */}
      {showExpandedVideo && !currentTrack.audioUrl && (
        <div className="fixed inset-0 z-50 bg-black text-canvas flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-accent-orange" />
          <span className="text-xs text-canvas/70">Loading video...</span>
          <button
            onClick={onClose}
            className="mt-2 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Minimized / Audio Floating Bottom Bar */}
      {!showExpandedVideo && (
        <div className="fixed bottom-4 left-4 right-4 z-40 max-w-4xl mx-auto transition-all duration-300">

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

              {/* Right: Speed, Repeat, Mute, Expand (for video), Close */}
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
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>

                {isVideo && (
                  <button
                    onClick={onToggleMinimize}
                    className="p-1 text-canvas/70 hover:text-white transition-colors cursor-pointer"
                    title="Expand video"
                    aria-label="Expand video"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                )}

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
      )}
    </>
  );
}
