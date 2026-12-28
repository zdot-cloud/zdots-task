import { useCallback, useEffect, useRef } from 'react';
import { Bell, CheckCircle2, ListTodo, SlidersHorizontal } from 'lucide-react';
import type { TabId } from '../types/task';
import { triggerLightHaptic } from '../utils/nativeBridge';

interface NavTabItem {
  id: TabId;
  label: string;
  icon: typeof ListTodo;
}

export const NAV_TABS: NavTabItem[] = [
  { id: 'tasks', label: 'Tasks', icon: ListTodo },
  { id: 'alarms', label: 'Alarms', icon: Bell },
  { id: 'done', label: 'Done', icon: CheckCircle2 },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

interface FloatingBottomNavProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  activeAlarmCount: number;
}

const PADDING_X = 6; // matches Tailwind p-1.5
const STIFFNESS_POS = 390;
const DAMPING_POS = 29;
const STIFFNESS_SCALE = 360;
const DAMPING_SCALE = 24;

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness;
  const accel = force - velocity * damping;
  const nextVel = velocity + accel * dt;
  const nextVal = value + nextVel * dt;
  return [nextVal, nextVel];
}

function applyRubberBand(x: number, min: number, max: number): number {
  if (x < min) return min - (min - x) * 0.22;
  if (x > max) return max + (x - max) * 0.22;
  return x;
}

export function FloatingBottomNav({
  activeTab,
  onTabChange,
  activeAlarmCount,
}: FloatingBottomNavProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLDivElement | null>(null);

  const activeIndex = Math.max(
    0,
    NAV_TABS.findIndex((t) => t.id === activeTab)
  );
  const activeIndexRef = useRef(activeIndex);
  const itemWidthRef = useRef(0);
  const isDraggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const onTabChangeRef = useRef(onTabChange);
  onTabChangeRef.current = onTabChange;

  const springRef = useRef({
    x: PADDING_X,
    vx: 0,
    targetX: PADDING_X,
    scaleX: 1,
    vScaleX: 0,
    scaleY: 1,
    vScaleY: 0,
    navScale: 1,
    vNavScale: 0,
    targetNavScale: 1,
  });

  const renderTransform = useCallback(() => {
    const indicator = indicatorRef.current;
    const nav = navRef.current;
    const s = springRef.current;
    if (indicator) {
      indicator.style.transform = `translate3d(${s.x}px, 0, 0) scale(${s.scaleX}, ${s.scaleY})`;
    }
    if (nav) {
      nav.style.transform = `scale(${s.navScale})`;
    }
  }, []);

  const measureLayout = useCallback(
    (snap = false) => {
      const nav = navRef.current;
      const indicator = indicatorRef.current;
      if (!nav || !indicator) return;
      const rect = nav.getBoundingClientRect();
      const innerWidth = rect.width - PADDING_X * 2;
      const w = innerWidth / NAV_TABS.length;
      itemWidthRef.current = w;
      indicator.style.width = `${w}px`;
      springRef.current.targetX = PADDING_X + activeIndexRef.current * w;
      if (snap) {
        springRef.current.x = springRef.current.targetX;
        springRef.current.vx = 0;
        renderTransform();
      }
    },
    [renderTransform]
  );

  // Sync external activeTab changes to the spring target
  useEffect(() => {
    activeIndexRef.current = activeIndex;
    if (!isDraggingRef.current && itemWidthRef.current > 0) {
      springRef.current.targetX = PADDING_X + activeIndex * itemWidthRef.current;
    }
  }, [activeIndex]);

  // Physics animation loop & ResizeObserver
  useEffect(() => {
    measureLayout(true);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;
      const s = springRef.current;
      const dragging = isDraggingRef.current;

      [s.x, s.vx] = stepSpring(
        s.x,
        s.vx,
        s.targetX,
        dragging ? 520 : STIFFNESS_POS,
        dragging ? 34 : DAMPING_POS,
        dt
      );

      // Velocity-coupled liquid stretch & squash
      const velocityStretch = Math.min(Math.abs(s.vx) / 2200, 0.24);
      const dynamicTargetScaleX = (dragging ? 1.05 : 1) + velocityStretch;
      const dynamicTargetScaleY = (dragging ? 1.07 : 1) - velocityStretch * 0.22;

      [s.scaleX, s.vScaleX] = stepSpring(
        s.scaleX,
        s.vScaleX,
        dynamicTargetScaleX,
        STIFFNESS_SCALE,
        DAMPING_SCALE,
        dt
      );
      [s.scaleY, s.vScaleY] = stepSpring(
        s.scaleY,
        s.vScaleY,
        dynamicTargetScaleY,
        STIFFNESS_SCALE,
        DAMPING_SCALE,
        dt
      );

      [s.navScale, s.vNavScale] = stepSpring(
        s.navScale,
        s.vNavScale,
        s.targetNavScale,
        420,
        28,
        dt
      );

      renderTransform();
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    const nav = navRef.current;
    let resizeObserver: ResizeObserver | null = null;
    if (nav && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => measureLayout(true));
      resizeObserver.observe(nav);
    }

    const onResize = () => measureLayout(true);
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [measureLayout, renderTransform]);

  const updateFromPointer = (clientX: number) => {
    const nav = navRef.current;
    if (!nav || itemWidthRef.current <= 0) return;
    const rect = nav.getBoundingClientRect();
    const relX = clientX - rect.left;
    const w = itemWidthRef.current;
    const minX = PADDING_X;
    const maxX = PADDING_X + (NAV_TABS.length - 1) * w;
    const desiredX = relX - w / 2;

    springRef.current.targetX = applyRubberBand(desiredX, minX, maxX);

    const clamped = Math.max(minX, Math.min(maxX, desiredX));
    const nearest = Math.max(
      0,
      Math.min(NAV_TABS.length - 1, Math.round((clamped - PADDING_X) / w))
    );
    if (nearest !== activeIndexRef.current) {
      activeIndexRef.current = nearest;
      triggerLightHaptic();
      onTabChangeRef.current(NAV_TABS[nearest].id);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const nav = navRef.current;
    if (!nav) return;

    isDraggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    try {
      nav.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    springRef.current.targetNavScale = 0.975;
    updateFromPointer(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDraggingRef.current || e.pointerId !== pointerIdRef.current) return;
    updateFromPointer(e.clientX);
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDraggingRef.current) return;
    if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

    isDraggingRef.current = false;
    try {
      if (pointerIdRef.current !== null) {
        navRef.current?.releasePointerCapture(pointerIdRef.current);
      }
    } catch {
      // ignore
    }
    pointerIdRef.current = null;

    springRef.current.targetNavScale = 1;
    springRef.current.targetX = PADDING_X + activeIndexRef.current * itemWidthRef.current;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (activeIndexRef.current + 1) % NAV_TABS.length;
      activeIndexRef.current = next;
      onTabChange(NAV_TABS[next].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (activeIndexRef.current - 1 + NAV_TABS.length) % NAV_TABS.length;
      activeIndexRef.current = prev;
      onTabChange(NAV_TABS[prev].id);
    }
  };

  return (
    <div className="fixed safe-bottom-nav sm:bottom-7 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <nav
        ref={navRef}
        aria-label="Primary Navigation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={handleKeyDown}
        className="glass-nav pointer-events-auto relative flex items-center w-full max-w-[360px] h-[68px] p-1.5 rounded-full cursor-grab active:cursor-grabbing"
      >
        {/* Elastic Liquid Indicator */}
        <div ref={indicatorRef} className="liquid-indicator" />

        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTab;
          const showDot = tab.id === 'alarms' && activeAlarmCount > 0;

          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(tab.id)}
              className={`nav-item ${isActive ? 'active' : ''} flex-1 h-full flex flex-col items-center justify-center gap-0.5 rounded-full focus:outline-none ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={1.9} />
                {showDot && (
                  <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
                )}
              </span>
              <span className="text-[10.5px] font-medium tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
