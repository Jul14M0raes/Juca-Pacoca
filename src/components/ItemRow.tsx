'use client';
import { listColor } from '@/lib/board';
import { Swipe, type SwipeAction } from './Swipe';
import type { AgendaItem, List } from '@/lib/types';

export function ItemRow({ item, list, onComplete, onOpen, onPay }: { item: AgendaItem; list?: List; onComplete?: () => void; onOpen?: () => void; onPay?: () => void }) {
  const text = (
    <>
      <div>{item.title}</div>
      {item.subtitle && <div className="sub">{item.subtitle}</div>}
    </>
  );
  // Arrastar para a direita conclui a tarefa ou paga a conta; toque longo abre o menu.
  const done: SwipeAction | undefined = item.kind === 'task' && onComplete ? { label: '✓ Concluir', run: onComplete }
    : onPay ? { label: '✓ Paguei', run: onPay } : undefined;
  const menu = [done, onOpen && { label: 'Editar', run: onOpen }].filter((a): a is SwipeAction => !!a);
  return (
    <Swipe right={done} menu={menu} title={item.title}>
    <div className="card row">
      {item.kind === 'task' && onComplete && (
        <button type="button" className="check" aria-label={`Concluir ${item.title}`} onClick={onComplete} />
      )}
      {onOpen
        ? <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={onOpen} aria-label={`Editar ${item.title}`}>{text}</button>
        : <div style={{ flex: 1, minWidth: 0 }}>{text}</div>}
      {item.time && <span className={item.kind === 'task' ? 'tag' : 'tag event'}>{item.time}</span>}
      {list && <span className="tag list" style={{ '--c': listColor(list) } as React.CSSProperties}>{list.name}</span>}
      {onPay && <button type="button" className="btn" onClick={onPay} aria-label={`Paguei ${item.title}`}>Paguei</button>}
    </div>
    </Swipe>
  );
}
