import { useRef, useState } from 'react';
import { Hand, Zap } from 'lucide-react';
import { InteractPrompt } from '../types';

interface Props {
  prompt: InteractPrompt | null;
  onMove: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onInteract: () => void;
}

const MAX_RADIUS = 42;

export function MobileControls({ prompt, onMove, onSprint, onInteract }: Props) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    // Right is +x, Forward (up on screen) is -dy
    onMove(dx / MAX_RADIUS, -dy / MAX_RADIUS);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const toggleSprint = (active: boolean) => {
    setSprinting(active);
    onSprint(active);
  };

  return (
    <div className="mobile-controls" aria-label="Touch controls">
      {/* Left thumb: virtual movement joystick */}
      <div
        ref={padRef}
        className="joystick-pad"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="joystick-ring" />
        <div
          className="joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
        <span className="joystick-label">MOVE</span>
      </div>

      {/* Right thumb: interact & sprint buttons */}
      <div className="mobile-actions">
        <button
          type="button"
          className={`mobile-btn-secondary ${sprinting ? 'active' : ''}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            toggleSprint(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            toggleSprint(false);
          }}
          onPointerCancel={() => toggleSprint(false)}
          aria-label="Hold to sprint"
        >
          <Zap size={16} />
          <span>RUN</span>
        </button>

        <button
          type="button"
          className={`mobile-btn-use ${prompt ? 'ready' : ''}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onInteract();
          }}
          aria-label={prompt ? prompt.label : 'Interact'}
        >
          <Hand size={22} />
          <span>{prompt ? 'USE' : 'E'}</span>
        </button>
      </div>
    </div>
  );
}
