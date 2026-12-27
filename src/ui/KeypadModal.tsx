import { useState } from 'react';
import { Delete, X } from 'lucide-react';

interface Props {
  onClose: () => void;
  onSubmit: (code: string) => boolean;
  discoveredHint: string;
}

export function KeypadModal({ onClose, onSubmit, discoveredHint }: Props) {
  const [digits, setDigits] = useState('');
  const [shake, setShake] = useState(false);

  const press = (d: string) => {
    if (digits.length >= 3) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 3) {
      const ok = onSubmit(next);
      if (!ok) {
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setDigits('');
        }, 420);
      }
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel keypad-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          borderColor: shake ? '#ff4757' : 'rgba(56,232,255,0.45)',
          transform: shake ? 'translateX(6px)' : 'none',
          transition: 'transform 0.08s ease',
        }}
      >
        <div className="modal-header">
          <div style={{ textAlign: 'left' }}>
            <div className="title-kicker">INTERLOCK 02</div>
            <h3 className="modal-title">Override Keypad</h3>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close keypad">
            <X size={16} />
          </button>
        </div>

        <div className="keypad-display">{digits.padEnd(3, '_')}</div>

        <div className="keypad-grid">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button key={n} className="keypad-btn" onClick={() => press(n)}>
              {n}
            </button>
          ))}
          <button className="keypad-btn" onClick={() => setDigits('')} style={{ fontSize: '0.78rem' }}>
            CLR
          </button>
          <button className="keypad-btn" onClick={() => press('0')}>
            0
          </button>
          <button
            className="keypad-btn"
            onClick={() => setDigits((prev) => prev.slice(0, -1))}
            aria-label="Backspace"
          >
            <Delete size={18} style={{ margin: '0 auto' }} />
          </button>
        </div>

        <p style={{ marginTop: '1rem', fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
          CLUES FOUND: <b style={{ color: 'var(--cyan)' }}>{discoveredHint}</b>
        </p>
      </div>
    </div>
  );
}
