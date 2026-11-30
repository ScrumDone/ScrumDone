import React, { useLayoutEffect, useRef, useState } from 'react';

type ScrollableTaskListProps = {
  // Ile kart ma być widocznych bez przewijania
  visibleCount?: number;
  className?: string;
  children: React.ReactNode;
};

// Lista kart, w której widać `visibleCount` pierwszych kart, a reszta przewija się w środku.
// Karty mają różną wysokość (tytuł w 1 albo 2 liniach), więc zamiast stałego max-h mierzymy
// dolną krawędź ostatniej widocznej karty. Przy mniejszej liczbie kart lista nie ma limitu wysokości.
const ScrollableTaskList: React.FC<ScrollableTaskListProps> = ({ visibleCount = 5, className = '', children }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const measure = () => {
      const lastVisible = list.children[visibleCount - 1] as HTMLElement | undefined;
      const hasOverflow = list.children.length > visibleCount;
      // offsetTop liczony względem listy (ma `relative`), więc to dokładnie wysokość pierwszych N kart z odstępami
      setMaxHeight(hasOverflow && lastVisible ? lastVisible.offsetTop + lastVisible.offsetHeight : null);
    };

    // ResizeObserver woła measure od razu po observe, a potem przy każdej zmianie rozmiaru kart
    const resizeObserver = new ResizeObserver(measure);
    const observeChildren = () => {
      resizeObserver.disconnect();
      resizeObserver.observe(list);
      Array.from(list.children).forEach((child) => resizeObserver.observe(child));
    };

    // Dodanie lub usunięcie karty (np. przeciągnięcie do sprintu) - obserwujemy nowe karty i mierzymy jeszcze raz
    const mutationObserver = new MutationObserver(observeChildren);
    mutationObserver.observe(list, { childList: true });
    observeChildren();

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
    };
  }, [visibleCount]);

  return (
    <div
      ref={listRef}
      style={maxHeight !== null ? { maxHeight } : undefined}
      className={`relative overscroll-contain [scrollbar-width:thin] ${maxHeight !== null ? 'overflow-y-auto pr-1' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

export default ScrollableTaskList;
