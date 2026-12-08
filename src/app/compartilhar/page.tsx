'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { enqueueCapture, flushCaptures } from '@/lib/capture';
import { sendCapture } from '@/lib/db';

// Destino do "Compartilhar" do Android (share_target no manifest): o que chega vai para "Sem lista ainda".
export default function CompartilharPage() {
  return <Suspense><Compartilhar /></Suspense>;
}

function Compartilhar() {
  const params = useSearchParams();
  const router = useRouter();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return; // o efeito roda duas vezes em desenvolvimento: guarda uma vez só
    done.current = true;
    // Muitos apps mandam o link dentro do texto; partes repetidas entram uma vez.
    const parts: string[] = [];
    for (const p of ['title', 'text', 'url'].map((k) => params.get(k)?.trim()).filter(Boolean) as string[]) {
      if (!parts.some((x) => x.includes(p))) parts.push(p);
    }
    if (!parts.length) { router.replace('/'); return; }
    // Grava na fila do aparelho primeiro (funciona sem internet) e tenta subir na hora.
    enqueueCapture(parts.join(' '))
      .then(() => flushCaptures(sendCapture).catch(() => 0))
      .finally(() => router.replace('/'));
  }, [params, router]);

  return <p className="muted">Guardando em “Sem lista ainda”…</p>;
}
