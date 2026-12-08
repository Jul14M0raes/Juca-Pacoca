'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { enqueueCapture, flushCaptures } from '@/lib/capture';
import { sendCapture } from '@/lib/db';

// Destino do "Compartilhar" do Android (share_target no manifest): o que chega vai para "Sem lista ainda".
// Só grava no toque em "Guardar": um link de outro site não consegue encher a caixa sozinho.
export default function CompartilharPage() {
  return <Suspense><Compartilhar /></Suspense>;
}

function Compartilhar() {
  const params = useSearchParams();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  // Muitos apps mandam o link dentro do texto; partes repetidas entram uma vez.
  let parts: string[] = [];
  for (const p of ['title', 'text', 'url'].map((k) => params.get(k)?.trim()).filter(Boolean) as string[]) {
    if (parts.some((x) => x.includes(p))) continue;
    parts = [...parts.filter((x) => !p.includes(x)), p];
  }
  const text = parts.join(' ');

  async function save() {
    setBusy(true);
    // Grava na fila do aparelho primeiro (funciona sem internet) e tenta subir na hora.
    await enqueueCapture(text);
    await flushCaptures(sendCapture).catch(() => 0);
    router.replace('/');
  }

  if (!text) return <p className="muted">Nada para guardar.</p>;
  return (
    <>
      <h1>Guardar no Juca</h1>
      <p className="card" style={{ margin: '12px 0', wordBreak: 'break-word' }}>{text}</p>
      <div className="row">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>Guardar em “Sem lista ainda”</button>
        <button type="button" className="btn" onClick={() => router.replace('/')}>Cancelar</button>
      </div>
    </>
  );
}
