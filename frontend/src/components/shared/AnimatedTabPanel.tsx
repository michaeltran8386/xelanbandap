import { useRef, type ReactNode } from 'react';

export interface AnimatedTabPanelProps {
  activeKey: string;
  order: readonly string[];
  className?: string;
  children: ReactNode;
}

/**
 * Animates tab switches cleanly along the horizontal tab order without jittering layouts
 * or introducing scrollbars. Respects `prefers-reduced-motion: reduce` via CSS.
 */
export function AnimatedTabPanel({
  activeKey,
  order,
  className = '',
  children,
}: AnimatedTabPanelProps) {
  const prevKeyRef = useRef<string>(activeKey);
  const directionRef = useRef<'forward' | 'backward' | 'fade'>('fade');

  if (prevKeyRef.current !== activeKey) {
    const prevIdx = order.indexOf(prevKeyRef.current);
    const nextIdx = order.indexOf(activeKey);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      directionRef.current = nextIdx > prevIdx ? 'forward' : 'backward';
    } else {
      directionRef.current = 'fade';
    }
    prevKeyRef.current = activeKey;
  }

  return (
    <div
      key={activeKey}
      data-direction={directionRef.current}
      className={`ojt-tab-panel ${className}`.trim()}
    >
      {children}
    </div>
  );
}
