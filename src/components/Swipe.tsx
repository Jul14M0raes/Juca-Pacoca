'use client';
import { useRef, useState } from 'react';

// Gestos de celular numa linha de lista:
// - arrastar para a direita: ação boa (concluir, paguei); para a esquerda: apagar;
// - toque longo (ou clique direito no computador): menu com todas as ações.
// Os botões da linha continuam lá: o gesto é atalho, não o único caminho.
export type SwipeAction = { label: string; run: () => void; danger?: boolean };

const THRESHOLD = 96; // px arrastados para disparar
const HOLD_MS = 500;

export function Swipe({ right, left, menu, title, children }: {
  right?: SwipeAction; left?: SwipeAction; menu?: SwipeAction[]; title?: string; children: React.ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const mode = useRef<'idle' | 'swipe' | 'scroll'>('idle');
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const actions = menu ?? [right, left].filter((a): a is SwipeAction => !!a);
  const openMenu = () => {
    if (!actions.length) return;
    held.current = true;
    navigator.vibrate?.(10);
    dialog.current?.showModal();
  };
  const clearHold = () => { if (hold.current) clearTimeout(hold.current); hold.current = null; };

  function down(e: React.PointerEvent) {
    if (e.pointerType === 'mouse') return; // no mouse: clique direito abre o menu
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    mode.current = 'idle'; held.current = false;
    hold.current = setTimeout(openMenu, HOLD_MS);
  }
  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const x = e.clientX - s.x, y = e.clientY - s.y;
    if (mode.current === 'idle' && Math.hypot(x, y) > 8) {
      clearHold();
      mode.current = Math.abs(x) > Math.abs(y) && (x > 0 ? right : left) ? 'swipe' : 'scroll';
      if (mode.current === 'swipe') try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    }
    if (mode.current === 'swipe') setDx(x > 0 ? (right ? x : 0) : (left ? x : 0));
  }
  function up() {
    clearHold();
    if (mode.current === 'swipe') {
      const action = dx > THRESHOLD ? right : dx < -THRESHOLD ? left : undefined;
      if (action) { navigator.vibrate?.(15); action.run(); }
    }
    start.current = null; mode.current = 'idle'; setDx(0);
  }

  const side = dx > 0 ? right : dx < 0 ? left : undefined;
  const armed = Math.abs(dx) > THRESHOLD;

  return (
    <div className="swipe">
      {side && (
        <div className={`swipe-bg ${dx > 0 ? 'to-right' : 'to-left'}${side.danger ? ' danger' : ''}${armed ? ' armed' : ''}`} aria-hidden>
          {side.label}
        </div>
      )}
      <div className="swipe-fg" style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onContextMenu={(e) => { if (actions.length) { e.preventDefault(); openMenu(); } }}
        // Depois de um toque longo, o "clique" que vem ao soltar não abre nada.
        onClickCapture={(e) => { if (held.current) { e.preventDefault(); e.stopPropagation(); held.current = false; } }}>
        {children}
      </div>
      {actions.length > 0 && (
        <dialog ref={dialog} className="sheet" onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
          {title && <p className="sheet-title">{title}</p>}
          {actions.map((a) => (
            <button key={a.label} type="button" className={a.danger ? 'btn sheet-btn danger' : 'btn sheet-btn'}
              onClick={() => { dialog.current?.close(); a.run(); }}>{a.label}</button>
          ))}
          <button type="button" className="btn sheet-btn" onClick={() => dialog.current?.close()}>Cancelar</button>
        </dialog>
      )}
    </div>
  );
}
