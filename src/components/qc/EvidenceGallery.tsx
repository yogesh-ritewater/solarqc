import { useState, useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface EvidenceGalleryProps {
  photos:     string[];
  startIndex: number;
  onClose:    () => void;
  location?:  { lat: number; lng: number; accuracy: number } | null;
}

export function EvidenceGallery({ photos, startIndex, onClose, location }: EvidenceGalleryProps) {
  const [index, setIndex] = useState(startIndex);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  // null = fitted to the screen; a number = zoomed to that width in px.
  const [zoomWidth, setZoomWidth] = useState<number | null>(null);

  useEffect(() => { setZoomWidth(null); }, [index]);

  // The page behind must not scroll (or show its scrollbar) while open.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { root.style.overflow = prev; };
  }, []);

  function toggleZoom(e: React.MouseEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    setZoomWidth(zoomWidth === null ? Math.max(img.naturalWidth, img.clientWidth * 2.5) : null);
  }

  const goPrev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const goNext = useCallback(() => setIndex((i) => Math.min(photos.length - 1, i + 1)), [photos.length]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape')    onClose();
      if (e.key === 'ArrowLeft')  goPrev();
      if (e.key === 'ArrowRight') goNext();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose, goPrev, goNext]);

  function handleTouchStart(e: React.TouchEvent) { setTouchStartX(e.touches[0].clientX); }
  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX === null || zoomWidth !== null) return; // zoomed: dragging pans, not swipes
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 50) { dx > 0 ? goPrev() : goNext(); } // 50px swipe threshold
    setTouchStartX(null);
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <div className="flex items-center justify-between p-4 text-white">
        <span className="text-sm">{photos.length > 1 && `${index + 1} / ${photos.length}`}</span>
        <button type="button" onClick={onClose} aria-label="Close"><X className="h-6 w-6" /></button>
      </div>
      {/* min-h-0 + the absolute scroller keep tall photos inside the screen. */}
      <div className="flex-1 min-h-0 relative">
        <div className="absolute inset-0 flex overflow-auto px-4 pb-4">
          <img
            src={photos[index]}
            alt={`Evidence ${index + 1}`}
            onClick={toggleZoom}
            style={zoomWidth === null ? undefined : { width: zoomWidth }}
            className={zoomWidth === null
              ? 'm-auto max-h-full max-w-full object-contain cursor-zoom-in'
              : 'm-auto max-w-none shrink-0 cursor-zoom-out'}
          />
        </div>
        {index > 0 && (
          <button type="button" onClick={goPrev} className="absolute left-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white" aria-label="Previous">
            <ChevronLeft className="h-8 w-8" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button type="button" onClick={goNext} className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white" aria-label="Next">
            <ChevronRight className="h-8 w-8" />
          </button>
        )}
      </div>
      {location && (
        <p className="text-center text-xs text-white/60 pb-4">
          Site GPS: {location.lat.toFixed(5)}, {location.lng.toFixed(5)} (±{Math.round(location.accuracy)}m)
        </p>
      )}
    </div>
  );
}
