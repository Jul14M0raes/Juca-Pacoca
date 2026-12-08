import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { enqueueCapture, flushCaptures, pendingCaptures, splitCapture, titleWithUrl, type QueuedCapture } from './capture';

describe('captura', () => {
  it('separa texto e link', () => {
    expect(splitCapture('  ver edital https://ex.com/a  ')).toEqual({ text: 'ver edital', url: 'https://ex.com/a' });
    expect(splitCapture('https://ex.com')).toEqual({ text: 'https://ex.com', url: 'https://ex.com' });
  });

  it('falha no meio do envio não perde nem duplica', async () => {
    await enqueueCapture('a'); await enqueueCapture('b'); await enqueueCapture('c');
    const sent: string[] = [];
    let fail = true;
    const send = async (c: QueuedCapture) => { if (c.text === 'b' && fail) throw new Error('offline'); sent.push(c.client_id); };
    expect(await flushCaptures(send)).toBe(1);
    expect((await pendingCaptures()).map((c) => c.text)).toEqual(['b', 'c']);
    fail = false;
    expect(await flushCaptures(send)).toBe(2);
    expect(new Set(sent).size).toBe(3);
    expect(await pendingCaptures()).toEqual([]);
  });
});

describe('fila sob concorrência', () => {
  it('anotar enquanto a fila está sendo enviada não perde nada', async () => {
    const send = async () => { await new Promise((r) => setTimeout(r, 1)); };
    await enqueueCapture('x1'); await enqueueCapture('x2');
    const added = Promise.all(Array.from({ length: 20 }, (_, i) => enqueueCapture(`n${i}`)));
    const flushed = await flushCaptures(send);
    await added;
    const left = (await pendingCaptures()).length;
    expect(flushed + left).toBe(22);
    await flushCaptures(async () => {});
  });
});

describe('titleWithUrl', () => {
  it('mantém o link ao virar tarefa ou evento', () => {
    expect(titleWithUrl({ text: 'ler edital', url: 'https://x.com' })).toBe('ler edital https://x.com');
    expect(titleWithUrl({ text: 'https://x.com', url: 'https://x.com' })).toBe('https://x.com');
    expect(titleWithUrl({ text: 'pão', url: null })).toBe('pão');
  });
});
