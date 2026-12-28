/**
 * Lightweight horizontal touch swipe detector for carousels.
 */

export function attachHorizontalSwipe(
  target: HTMLElement,
  onSwipe: (direction: 'prev' | 'next') => void,
  thresholdPx = 45
): () => void {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    tracking = true;
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (!tracking || e.changedTouches.length !== 1) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    // Ignore vertical scrolling gestures
    if (Math.abs(dx) < thresholdPx || Math.abs(dx) <= Math.abs(dy)) return;
    onSwipe(dx < 0 ? 'next' : 'prev');
  };

  target.addEventListener('touchstart', onTouchStart, { passive: true });
  target.addEventListener('touchend', onTouchEnd, { passive: true });

  return () => {
    target.removeEventListener('touchstart', onTouchStart);
    target.removeEventListener('touchend', onTouchEnd);
  };
}
