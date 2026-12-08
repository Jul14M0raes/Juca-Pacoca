'use client';
import type { AgendaItem } from '@/lib/types';

export function ItemRow({ item, listName, onComplete }: { item: AgendaItem; listName?: string; onComplete?: () => void }) {
  return (
    <div className="card row">
      {item.kind === 'task' && onComplete && (
        <button type="button" className="check" aria-label={`Concluir ${item.title}`} onClick={onComplete} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div>{item.title}</div>
        {item.subtitle && <div className="sub">{item.subtitle}</div>}
      </div>
      {item.time && <span className={item.kind === 'task' ? 'tag' : 'tag event'}>{item.time}</span>}
      {listName && <span className="tag">{listName}</span>}
    </div>
  );
}
