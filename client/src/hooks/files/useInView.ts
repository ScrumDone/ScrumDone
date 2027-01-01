import { useCallback, useState } from 'react';

/** true, gdy element pierwszy raz zbliży się do widocznej części strony (i tak już zostaje). */
export function useInView() {
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (!element || inView) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) setInView(true);
        },
        { rootMargin: '300px' },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [inView],
  );

  return { ref, inView };
}
