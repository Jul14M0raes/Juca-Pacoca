'use client';

import { useEffect, useState } from 'react';
import { longDate, todayISO } from '@/lib/dates';

export default function Home() {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(todayISO()), []);

  return (
    <>
      <h1>Juca Paçoca</h1>
      <p className="muted">{today ? longDate(today) : ' '}</p>
    </>
  );
}
