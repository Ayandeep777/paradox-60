import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  HelpCircle,
  Layers,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GameEngine } from './engine/gameEngine';
import { ECHO_PALETTE, GameSnapshot, QualityPreset } from './types';
import { TimelineTablet } from './ui/TimelineTablet';
import { KeypadModal } from './ui/KeypadModal';
import { MobileControls } from './ui/MobileControls';

function getContextualHint(snap: GameSnapshot): { title: string; body: string } {
  if (!snap.puzzle.bulkheadOpen) {
    const hasEcho = snap.echoes.some((e) => e.hasRecording);
    if (!hasEcho) {
      return {
        title: 'STEP 1 — OPEN THE AIRLOCK BULKHEAD',
        body: 'Walk onto the bolted PAD A on the left floor and wait ~15 seconds. Then press [R] to rewind and record ECHO-01 holding that sensor down.',
      };
    }
    return {
      title: 'STEP 2 — PAIR WITH LEVER B',
      body: 'Let ECHO-01 step onto PAD A, then look toward the right wall and press [E] on LEVER B to open Bulkhead B-02 into the Control Bay.',
    };
  }
  if (!snap.clues.digit1Discovered) {
    return {
      title: 'CLUE 1 OF 3 — CRT ARCHIVE MONITOR',
      body: 'Inside the Control Bay, stand on the right-side SHUTTER PAD (or record an Echo on it) while the timer reads 0:15 to 0:35 to reveal Digit 1 on the CRT screen.',
    };
  }
  if (!snap.clues.digit2Discovered) {
    return {
      title: 'CLUE 2 OF 3 — UV BLACKOUT WINDOW',
      body: 'Look at the glass observation partition on the left side of the Control Bay when the lights cut out automatically between 0:38 and 0:48 to read Digit 2.',
    };
  }
  if (!snap.clues.digit3Discovered) {
    return {
      title: 'CLUE 3 OF 3 — CAM-03 SECURITY FEED',
      body: 'Pull the left-wall BREAKER LEVER ([E]) to temporarily power the CAM-03 monitor near the Escape Pod wall and reveal Digit 3.',
    };
  }
  if (!snap.puzzle.coolantHeld) {
    return {
      title: 'POD INTERLOCK 1 — COOLANT VALVE',
      body: 'Turn the valve wheel on the far right wall ([E]) to pressurize Escape Pod coolant for 24 seconds. Record an Echo here if you need extra hands.',
    };
  }
  if (!snap.puzzle.keypadUnlocked) {
    return {
      title: 'POD INTERLOCK 2 — OVERRIDE KEYPAD',
      body: `Walk to the keypad left of the Escape Pod door ([E]) and enter the 3-digit code you discovered: ${snap.clues.digits.join('-')}.`,
    };
  }
  if (!snap.puzzle.clampPadActive) {
    return {
      title: 'POD INTERLOCK 3 — HYDRAULIC CLAMP',
      body: 'Step onto the floor clamp pad right of the Escape Pod door—or record an Echo holding it while you board the pod.',
    };
  }
  return {
    title: 'READY FOR LAUNCH',
    body: 'All three interlocks are engaged! Step straight into the lit Escape Pod and press [E] on the launch button before 0.0.',
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [showBriefing, setShowBriefing] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900
      : false
  );

  useEffect(() => {
    const check = () => {
      setIsMobile(window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900);
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, (next) => setSnap(next));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcut [H] for Hint
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && snap?.phase === 'playing') {
        setShowHint((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap?.phase]);

  const remaining = snap ? Math.max(0, snap.loopDuration - snap.loopTime) : 60;
  const danger = remaining <= 10;
  const activeHint = snap ? getContextualHint(snap) : null;
  const clueHint = snap
    ? [
        snap.clues.digit1Discovered ? snap.clues.digits[0] : '?',
        snap.clues.digit2Discovered ? snap.clues.digits[1] : '?',
        snap.clues.digit3Discovered ? snap.clues.digits[2] : '?',
      ].join(' · ')
    : '? · ? · ?';

  const startWithBriefing = () => {
    setShowBriefing(false);
    setShowHint(false);
    engineRef.current?.startGame();
  };

  const copyStats = () => {
    if (!snap?.runStats) return;
    const s = snap.runStats;
    const text = `PARADOX-60 — Rank ${s.rank} | Loops: ${s.loopsUsed} | Clues: ${s.cluesFound}/3 | Paradoxes: ${s.paradoxCount} | Escape: 0:${Math.floor(s.escapeTimeInLoop).toString().padStart(2, '0')}`;
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="viewport">
      <div ref={mountRef} className="canvas-mount" />

      {/* TITLE SCREEN */}
      {snap?.phase === 'title' && !showBriefing && (
        <div className="title-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
            <div className="title-kicker">
              <span className="pulse-dot" /> STATION BOREALIS-04 · DEPTH 420M
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {(['balanced', 'high', 'ultra'] as QualityPreset[]).map((q) => (
                <button
                  key={q}
                  className={`btn-ghost ${snap.quality === q ? 'active' : ''}`}
                  onClick={() => engineRef.current?.applyQuality(q)}
                >
                  {q.toUpperCase()}
                </button>
              ))}
              <button className="btn-ghost" onClick={() => engineRef.current?.toggleMute()} aria-label="Toggle audio">
                {snap.isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>

          <div className="title-hero">
            <h1 className="title-heading">
              PARADOX<span>-60</span>
            </h1>
            <p className="title-sub">
              A deep-sea relay trapped in a 60-second containment failure. Every loop records your physical path as an Echo suit projection—work alongside your past selves, recover the 3-digit bulkhead override, and seal the escape pod.
            </p>
            <div className="title-actions">
              <button className="btn-primary" onClick={() => setShowBriefing(true)}>
                <Play size={15} /> PLAY &amp; BRIEFING
              </button>
              <button className="btn-ghost" onClick={startWithBriefing}>
                SKIP TO AIRLOCK
              </button>
            </div>
          </div>

          <div className="title-footer">
            <div className="controls-pill" style={{ alignItems: 'center' }}>
              <span><b>WASD</b> Move</span>
              <span><b>Mouse / Drag</b> Look</span>
              <span><b>E</b> Interact</span>
              <span><b>R</b> Rewind</span>
              <span><b>H</b> Hint</span>
              <span><b>TAB</b> Timeline</span>
              <span className="sens-inline">
                <label htmlFor="title-sens">SENS</label>
                <input
                  id="title-sens"
                  type="range"
                  min="0.2"
                  max="2.5"
                  step="0.1"
                  value={snap.sensitivity}
                  onChange={(e) => engineRef.current?.setSensitivity(parseFloat(e.target.value))}
                />
                <b>{snap.sensitivity.toFixed(1)}×</b>
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
              DEPTH RELAY SIMULATION · WEB AUDIO
            </div>
          </div>
        </div>
      )}

      {/* PRE-GAME INSTRUCTIONS / FIELD BRIEFING */}
      {snap?.phase === 'title' && showBriefing && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ width: 'min(760px, 100%)' }}>
            <div className="modal-header">
              <div>
                <div className="title-kicker">MISSION BRIEFING · READ BEFORE ENTRY</div>
                <h2 className="modal-title" style={{ fontFamily: 'var(--font-display)', fontSize: '1.9rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  How to Escape Station Borealis-04
                </h2>
              </div>
              <button className="btn-ghost" onClick={() => setShowBriefing(false)}>
                <X size={15} /> BACK
              </button>
            </div>

            <div className="briefing-steps">
              <div className="briefing-step">
                <b>1. Record Your First Echo</b>
                <p>Walk onto <strong>PAD A</strong> (left floor sensor) inside the Airlock and wait ~15 seconds. Press <strong>R</strong> (or let the timer hit 0) to rewind and spawn <strong>ECHO-01</strong> repeating your path.</p>
              </div>
              <div className="briefing-step">
                <b>2. Open Bulkhead B-02</b>
                <p>While ECHO-01 holds PAD A for you, look toward the right wall and press <strong>E</strong> on <strong>LEVER B</strong>. Both interlocks together slide open the blast doors to the Control Bay.</p>
              </div>
              <div className="briefing-step">
                <b>3. Deduce the 3-Digit Code</b>
                <p>Inside, recover 3 clues: <strong>CRT Monitor</strong> (hold Shutter Pad during 0:15–0:35), <strong>UV Glass Window</strong> (automatic blackout 0:38–0:48), and <strong>CAM-03</strong> (pull Breaker Lever).</p>
              </div>
              <div className="briefing-step">
                <b>4. Sync &amp; Launch the Pod</b>
                <p>Engage all 3 Escape Pod interlocks—<strong>Coolant Valve</strong>, <strong>Override Keypad</strong>, and <strong>Hydraulic Clamp Pad</strong>—using up to 3 Echoes, then enter the pod and press <strong>E</strong> to launch.</p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>
                STUCK? Press <b style={{ color: '#fff' }}>H</b> or click <b style={{ color: '#fff' }}>HINT</b> anytime in-game.
              </div>
              <button className="btn-primary" onClick={startWithBriefing}>
                <Play size={15} /> ENTER AIRLOCK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAMEPLAY HUD */}
      {snap && (snap.phase === 'playing' || snap.phase === 'rewinding') && (
        <div className="hud-layer">
          <div className="hud-top">
            <div className="hud-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--muted)', letterSpacing: '0.16em' }}>
                LOOP <b style={{ color: '#fff' }}>{String(snap.loopNumber).padStart(2, '0')}</b>
              </div>
              <div className="clue-strip">
                <span className="desktop-only" style={{ color: 'var(--muted)', fontSize: '0.62rem' }}>CODE</span>
                <div className={`clue-box ${snap.clues.digit1Discovered ? 'found' : ''}`}>
                  {snap.clues.digit1Discovered ? snap.clues.digits[0] : '?'}
                </div>
                <div className={`clue-box ${snap.clues.digit2Discovered ? 'found' : ''}`}>
                  {snap.clues.digit2Discovered ? snap.clues.digits[1] : '?'}
                </div>
                <div className={`clue-box ${snap.clues.digit3Discovered ? 'found' : ''}`}>
                  {snap.clues.digit3Discovered ? snap.clues.digits[2] : '?'}
                </div>
              </div>
            </div>

            <div className={`hud-card timer-card ${danger ? 'danger' : ''}`}>
              <div className="timer-label">
                {snap.phase === 'rewinding' ? 'TEMPORAL REWIND' : danger ? 'CONTAINMENT CRITICAL' : 'LOOP TIMER'}
              </div>
              <div className="timer-value">{remaining.toFixed(1).padStart(4, '0')}</div>
              <div className="timer-bar">
                <div className="timer-bar-fill" style={{ width: `${(remaining / snap.loopDuration) * 100}%` }} />
              </div>
            </div>

            <div className="hud-top-actions">
              <button
                className={`btn-ghost hud-icon-btn ${showHint ? 'active' : ''}`}
                onClick={() => setShowHint((prev) => !prev)}
                title="Contextual hint (H)"
                aria-label="Toggle hint"
              >
                <HelpCircle size={15} /> <span className="btn-label">HINT</span>
              </button>
              <button
                className="btn-ghost hud-icon-btn"
                onClick={() => engineRef.current?.toggleTablet()}
                aria-label="Open timeline blueprint"
              >
                <Layers size={15} /> <span className="btn-label">TAB</span>
              </button>
              <button
                className="btn-ghost hud-icon-btn"
                onClick={() => engineRef.current?.triggerRewind('MANUAL REWIND')}
                aria-label="Rewind loop"
              >
                <RotateCcw size={15} /> <span className="btn-label">R</span>
              </button>
              <button
                className="btn-ghost hud-icon-btn"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label="Toggle audio"
              >
                {snap.isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>

          {snap.toast && (
            <div className={`hud-toast ${snap.toast.tone}`}>{snap.toast.text}</div>
          )}

          {showHint && activeHint && (
            <div className="hint-banner">
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--amber)', letterSpacing: '0.14em', marginBottom: '0.3rem' }}>
                  {activeHint.title}
                </div>
                <div style={{ fontSize: '0.84rem', lineHeight: 1.48, color: 'var(--text)' }}>
                  {activeHint.body}
                </div>
              </div>
              <button className="btn-ghost" onClick={() => setShowHint(false)} style={{ padding: '0.35rem 0.5rem' }} aria-label="Dismiss hint">
                <X size={14} />
              </button>
            </div>
          )}

          {snap.phase === 'playing' && !snap.tabletOpen && !snap.keypadOpen && (
            <>
              <div className={`reticle ${snap.prompt ? 'active' : ''}`} />
              {snap.prompt && (
                <button
                  type="button"
                  className="interact-prompt"
                  onClick={() => engineRef.current?.interact()}
                >
                  <strong>{snap.prompt.label}</strong>
                  <span>{isMobile ? 'TAP USE TO INTERACT' : snap.prompt.hint}</span>
                </button>
              )}
              {isMobile && (
                <MobileControls
                  prompt={snap.prompt}
                  onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
                  onSprint={(a) => engineRef.current?.setVirtualSprint(a)}
                  onInteract={() => engineRef.current?.interact()}
                />
              )}
            </>
          )}

          <div className="hud-bottom">
            <div className="echo-bar">
              {snap.echoes.map((e) => {
                const pal = ECHO_PALETTE[e.color];
                const isTarget = snap.activeEchoSlot === e.slotIndex;
                return (
                  <button
                    key={e.slotIndex}
                    className={`echo-slot ${isTarget ? 'target' : ''}`}
                    style={{ borderColor: isTarget ? pal.css : undefined }}
                    onClick={() => engineRef.current?.selectEchoSlot(e.slotIndex)}
                  >
                    <span
                      className="echo-dot"
                      style={{
                        background: e.hasRecording ? pal.css : 'transparent',
                        border: `1.5px solid ${pal.css}`,
                      }}
                    />
                    <span>{e.label}</span>
                    {e.hasRecording && (
                      <span style={{ color: pal.css, fontSize: '0.62rem' }}>
                        {e.locked ? 'LOCK' : `${e.duration.toFixed(0)}s`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hud-hint desktop-only">
              <b>H</b> hint · <b>E</b> interact · <b>R</b> rewind · <b>TAB</b> timeline
            </div>
          </div>
        </div>
      )}

      {snap?.tabletOpen && (
        <TimelineTablet
          snapshot={snap}
          onClose={() => engineRef.current?.toggleTablet(false)}
          onSelectSlot={(s) => engineRef.current?.selectEchoSlot(s)}
          onToggleLock={(s) => engineRef.current?.toggleEchoLock(s)}
          onDelete={(s) => engineRef.current?.deleteEcho(s)}
          onSensitivityChange={(v) => engineRef.current?.setSensitivity(v)}
        />
      )}

      {snap?.keypadOpen && (
        <KeypadModal
          onClose={() => engineRef.current?.closeKeypad()}
          onSubmit={(code) => engineRef.current?.submitKeypad(code) ?? false}
          discoveredHint={clueHint}
        />
      )}

      {snap?.phase === 'escaped' && snap.runStats && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ textAlign: 'center' }}>
            <div className="title-kicker" style={{ color: 'var(--emerald)' }}>
              <CheckCircle2 size={14} /> TIMELINE STABILIZED
            </div>
            <h2 className="title-heading" style={{ fontSize: '2.8rem', marginTop: '0.6rem' }}>
              ESCAPED <span>BOREALIS-04</span>
            </h2>
            <p className="title-sub" style={{ margin: '0.7rem auto 0', textAlign: 'center' }}>
              You synchronized your past echoes and sealed the deep-sea escape pod before containment failure.
            </p>

            <div className="stats-grid">
              <div className="stat-tile">
                <small>RANK</small>
                <strong style={{ color: 'var(--emerald)' }}>{snap.runStats.rank}</strong>
              </div>
              <div className="stat-tile">
                <small>LOOPS USED</small>
                <strong>{snap.runStats.loopsUsed}</strong>
              </div>
              <div className="stat-tile">
                <small>CLUES</small>
                <strong>{snap.runStats.cluesFound}/3</strong>
              </div>
              <div className="stat-tile">
                <small>PARADOXES</small>
                <strong style={{ color: snap.runStats.paradoxCount === 0 ? 'var(--emerald)' : 'var(--amber)' }}>
                  {snap.runStats.paradoxCount}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button className="btn-primary" onClick={() => engineRef.current?.restartGame()}>
                <RotateCcw size={15} /> PLAY AGAIN
              </button>
              <button className="btn-ghost" onClick={copyStats}>
                <ClipboardCopy size={14} /> {copied ? 'COPIED!' : 'COPY RUN STATS'}
              </button>
              <a className="btn-ghost" href="https://ayandeep777.github.io/Portfolio/" style={{ textDecoration: 'none' }}>
                BACK TO PORTFOLIO
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
