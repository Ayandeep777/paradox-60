import { Lock, Trash2, Unlock, X } from 'lucide-react';
import { ECHO_PALETTE, GameSnapshot } from '../types';

interface Props {
  snapshot: GameSnapshot;
  onClose: () => void;
  onSelectSlot: (slot: 0 | 1 | 2) => void;
  onToggleLock: (slot: 0 | 1 | 2) => void;
  onDelete: (slot: 0 | 1 | 2) => void;
  onSensitivityChange: (value: number) => void;
}

export function TimelineTablet({
  snapshot,
  onClose,
  onSelectSlot,
  onToggleLock,
  onDelete,
  onSensitivityChange,
}: Props) {
  const { echoes, activeEchoSlot, clues, loopDuration, loopTime } = snapshot;
  const playheadPct = Math.min(100, (loopTime / loopDuration) * 100);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="title-kicker">TEMPORAL BLUEPRINT // TAB</div>
            <h2 className="modal-title">Echo Choreography & Deduction Log</h2>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close timeline">
            <X size={16} /> CLOSE
          </button>
        </div>

        {/* Clue Deduction Summary */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.65rem',
            marginBottom: '1.25rem',
          }}
        >
          <div className="stat-tile" style={{ textAlign: 'left' }}>
            <small>DIGIT [1] · CRT 0:15–0:35</small>
            <strong style={{ color: clues.digit1Discovered ? '#38f29c' : '#6f859c' }}>
              {clues.digit1Discovered ? clues.digits[0] : '?'}
            </strong>
          </div>
          <div className="stat-tile" style={{ textAlign: 'left' }}>
            <small>DIGIT [2] · UV 0:38–0:48</small>
            <strong style={{ color: clues.digit2Discovered ? '#38f29c' : '#6f859c' }}>
              {clues.digit2Discovered ? clues.digits[1] : '?'}
            </strong>
          </div>
          <div className="stat-tile" style={{ textAlign: 'left' }}>
            <small>DIGIT [3] · CAM-03 BREAKER</small>
            <strong style={{ color: clues.digit3Discovered ? '#38f29c' : '#6f859c' }}>
              {clues.digit3Discovered ? clues.digits[2] : '?'}
            </strong>
          </div>
        </div>

        {/* Echo Slots */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {echoes.map((e) => {
            const pal = ECHO_PALETTE[e.color];
            const isTarget = activeEchoSlot === e.slotIndex;
            return (
              <div
                key={e.slotIndex}
                style={{
                  border: `1px solid ${isTarget ? pal.css : 'rgba(125,196,240,0.2)'}`,
                  borderRadius: '10px',
                  padding: '0.8rem 1rem',
                  background: isTarget ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                    <span className="echo-dot" style={{ background: pal.css, boxShadow: `0 0 10px ${pal.css}` }} />
                    <b style={{ color: pal.css }}>{e.label}</b>
                    <span style={{ color: 'var(--muted)' }}>
                      {e.hasRecording ? `${e.duration.toFixed(1)}s · ${e.eventCount} action(s)` : 'EMPTY SLOT'}
                    </span>
                    {isTarget && (
                      <span style={{ color: '#fff', fontSize: '0.64rem', border: `1px solid ${pal.css}`, padding: '0.1rem 0.45rem', borderRadius: '4px' }}>
                        NEXT RECORDING
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button className="btn-ghost" onClick={() => onSelectSlot(e.slotIndex)}>
                      TARGET
                    </button>
                    {e.hasRecording && (
                      <>
                        <button
                          className={`btn-ghost ${e.locked ? 'active' : ''}`}
                          onClick={() => onToggleLock(e.slotIndex)}
                          title="Lock echo to protect from overwrite"
                        >
                          {e.locked ? <Lock size={13} /> : <Unlock size={13} />}
                        </button>
                        <button className="btn-ghost" onClick={() => onDelete(e.slotIndex)} title="Clear slot">
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="timeline-track">
                  {e.hasRecording && (
                    <div
                      className="timeline-fill"
                      style={{
                        width: `${Math.min(100, (e.duration / loopDuration) * 100)}%`,
                        background: pal.css,
                      }}
                    />
                  )}
                  {e.events.map((ev, i) => (
                    <div
                      key={i}
                      className="timeline-marker"
                      title={`${ev.t.toFixed(1)}s — ${ev.label}`}
                      style={{
                        left: `${Math.min(99, (ev.t / loopDuration) * 100)}%`,
                        background: pal.css,
                      }}
                    />
                  ))}
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${playheadPct}%`,
                      width: '2px',
                      background: '#fff',
                      opacity: 0.7,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="sens-row" style={{ marginTop: '1.1rem' }}>
          <label htmlFor="tablet-sens">MOUSE SENSITIVITY</label>
          <input
            id="tablet-sens"
            type="range"
            min="0.2"
            max="2.5"
            step="0.1"
            value={snapshot.sensitivity}
            onChange={(e) => onSensitivityChange(parseFloat(e.target.value))}
          />
          <span>{snapshot.sensitivity.toFixed(1)}×</span>
        </div>

        <p
          style={{
            marginTop: '0.85rem',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.68rem',
            color: 'var(--muted)',
            lineHeight: 1.55,
          }}
        >
          TIP: Lock helpful echoes so they aren&apos;t overwritten. Stand on Pressure Plate A, then press <b style={{ color: '#fff' }}>R</b> to rewind and pair with Lever B. To launch the Escape Pod, lock in Coolant Valve + Override Keypad + Hydraulic Clamp simultaneously!
        </p>
      </div>
    </div>
  );
}
