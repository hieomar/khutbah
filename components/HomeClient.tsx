'use client';

import { useState } from 'react';
import Navbar from './Navbar';
import Hero from './Hero';
import ContentCategories from './ContentCategories';
import FeaturedTeachings from './FeaturedTeachings';
import MediaExperience from './MediaExperience';
import AboutPlatform from './AboutPlatform';
import MalawiCommunity from './MalawiCommunity';
import MobileAppShowcase from './MobileAppShowcase';
import FinalCTA from './FinalCTA';
import Footer from './Footer';
import ContentModal from './ContentModal';
import GlobalPlayer from './GlobalPlayer';
import { Teaching, CategoryId, CategoryInfo } from '../types/content';

interface HomeClientProps {
  initialTeachings: Teaching[];
  initialCategories: CategoryInfo[];
}

export default function HomeClient({
  initialTeachings,
  initialCategories,
}: HomeClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [currentPlayingTrack, setCurrentPlayingTrack] = useState<Teaching | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [modalTeaching, setModalTeaching] = useState<Teaching | null>(null);

  const handlePlayTeaching = async (teaching: Teaching) => {
    if (currentPlayingTrack?.id === teaching.id) {
      setIsPlaying(!isPlaying);
      return;
    }

    setCurrentPlayingTrack(teaching);
    setIsPlaying(true);

    if (!teaching.audioUrl) {
      try {
        const res = await fetch(`/api/media/${teaching.id}/playback`);
        if (res.ok) {
          const data = await res.json();
          const url = data.mediaUrl || data.playbackUrl || data.url || data.audioUrl;
          if (url) {
            setCurrentPlayingTrack((prev) =>
              prev?.id === teaching.id ? { ...prev, audioUrl: url } : prev
            );
          }
        }
      } catch (error) {
        console.error('Failed to load playback URL:', error);
      }
    }
  };

  const handleTogglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleClosePlayer = () => {
    setIsPlaying(false);
    setCurrentPlayingTrack(null);
  };

  const handleSearchFocus = () => {
    const el = document.getElementById('featured-teachings');
    if (el) {
      const yOffset = -80;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <main className="min-h-screen flex flex-col bg-canvas text-[#171717] selection:bg-accent-orange/20 selection:text-[#171717]">
      {/* Top Floating Pill Navigation */}
      <Navbar onSearchClick={handleSearchFocus} />

      {/* 1. Hero Section (90-100vh on Desktop with Signature Particle Visualization) */}
      <Hero />

      {/* 2. Content Categories Directory */}
      <ContentCategories
        categories={initialCategories}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
      />

      {/* 3. Featured Teachings (Audio sermons, Friday khutbahs, Video recordings) */}
      <FeaturedTeachings
        teachings={initialTeachings}
        categories={initialCategories}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
        onPlayTeaching={handlePlayTeaching}
        onOpenDetails={(teaching) => setModalTeaching(teaching)}
        currentPlayingId={currentPlayingTrack?.id}
        isPlaying={isPlaying}
      />

      {/* 4. Listen & Watch Media Experience */}
      <MediaExperience onPlayTeaching={handlePlayTeaching} />

      {/* 5. About the Platform & Mission in Malawi */}
      <AboutPlatform />

      {/* 6. Malawi Community Hubs & Geographic Connectivity */}
      <MalawiCommunity />

      {/* 7. Upcoming Mobile Application Showcase */}
      <MobileAppShowcase />

      {/* 8. Final Call to Action */}
      <FinalCTA />

      {/* 9. Minimal Editorial Footer */}
      <Footer />

      {/* Interactive Content Details Modal */}
      <ContentModal
        teaching={modalTeaching}
        onClose={() => setModalTeaching(null)}
        onPlay={handlePlayTeaching}
        isPlaying={isPlaying && currentPlayingTrack?.id === modalTeaching?.id}
      />

      {/* Persistent Floating Bottom Audio/Video Bar */}
      <GlobalPlayer
        key={currentPlayingTrack?.id || 'none'}
        currentTrack={currentPlayingTrack}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onClose={handleClosePlayer}
      />
    </main>
  );
}
