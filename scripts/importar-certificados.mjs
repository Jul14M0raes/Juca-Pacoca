// Envia certificados (PDF + dados) para o Juca Paçoca, entrando com a sua conta.
// Uso: node scripts/importar-certificados.mjs importacoes/certificados.json
// A senha é digitada aqui, escondida, e não fica salva em lugar nenhum.
// Rodar de novo não duplica: pula o que já tem o mesmo nome e data.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const manifest = JSON.parse(readFileSync(process.argv[2] ?? 'importacoes/certificados.json', 'utf8'));

function ask(q, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (s) => { if (s.startsWith(q)) rl.output.write(q); };
  return new Promise((r) => rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); r(a.trim()); }));
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const user = await ask('Usuário do Juca (o mesmo do login): ');
const email = user.includes('@') ? user : `${user.toLowerCase()}@juca.app`; // igual ao login do app
const password = await ask('Senha (não aparece): ', true);
const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({ email, password });
if (authErr) { console.error('Não entrou:', authErr.message); process.exit(1); }
const uid = auth.user.id;

const { data: existing, error: listErr } = await supabase.from('certificates').select('name, date');
if (listErr) { console.error(listErr.message); process.exit(1); }
const seen = new Set(existing.map((c) => `${c.name}|${c.date}`));

let ok = 0, skip = 0, fail = 0;
for (const c of manifest.certificados) {
  if (seen.has(`${c.name}|${c.date}`)) { console.log('já existe  ', c.name); skip++; continue; }
  const safe = basename(c.arquivo).normalize('NFD').replace(/[^\w.-]+/g, '_');
  const file_path = `${uid}/${crypto.randomUUID()}-${safe}`;
  const up = await supabase.storage.from('certificados')
    .upload(file_path, readFileSync(join(manifest.pasta, c.arquivo)), { contentType: 'application/pdf' });
  if (up.error) { console.error('erro no PDF', c.arquivo, up.error.message); fail++; continue; }
  const ins = await supabase.from('certificates').insert({ name: c.name, institution: c.institution, date: c.date, hours: c.hours, file_path });
  if (ins.error) { await supabase.storage.from('certificados').remove([file_path]); console.error('erro', c.name, ins.error.message); fail++; continue; }
  console.log('enviado    ', c.name); ok++;
}
await supabase.auth.signOut();
console.log(`\n${ok} enviados, ${skip} já existiam, ${fail} com erro.`);
