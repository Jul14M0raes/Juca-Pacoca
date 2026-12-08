'use client';
import { useEffect, useState } from 'react';
import { listLists, saveList } from '@/lib/db';
import { listColor } from '@/lib/board';
import type { List } from '@/lib/types';
import { Pills } from './Pills';

// Escolhe a lista; "+ nova" cria uma na hora. `required` tira a opção "Nenhuma".
export function ListPicker({ value, onChange, required = false }: {
  value: string | null;
  onChange: (id: string | null) => void;
  required?: boolean;
}) {
  const [lists, setLists] = useState<List[]>([]);
  useEffect(() => { listLists().then(setLists).catch(() => {}); }, []);

  async function create() {
    const name = prompt('Nome da nova lista')?.trim();
    if (!name) return;
    const l = await saveList({ name });
    setLists((ls) => [...ls, l].sort((a, b) => a.name.localeCompare(b.name)));
    onChange(l.id);
  }

  const options = [
    ...(required ? [] : [{ value: null, label: 'Nenhuma' }]),
    ...lists.map((l) => ({
      value: l.id as string | null,
      label: <><span className="dot" style={{ '--c': listColor(l) } as React.CSSProperties} aria-hidden="true" />{l.name}</>,
    })),
  ];
  return (
    <div className="field">
      <Pills label="Lista" options={options} value={value} onChange={onChange} />
      <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={create}>+ nova</button>
    </div>
  );
}
