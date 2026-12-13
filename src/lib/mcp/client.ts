import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Cliente do Supabase que age COMO a dona: leva o token dela em toda chamada,
// então o RLS "dona" decide o que aparece. O servidor não tem chave de serviço.
export type Db = SupabaseClient;

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

// Emissor dos tokens (servidor OAuth 2.1 do Supabase Auth).
export const authIssuer = () => `${url()}/auth/v1`;

export function userClient(token: string): Db {
  return createClient(url(), key(), { auth: NO_SESSION, global: { headers: { Authorization: `Bearer ${token}` } } });
}

export type VerifiedToken = { userId: string; clientId: string | null; expiresAt: number | undefined; scopes: string[] };

// Confere a assinatura e a validade do token (pelas chaves públicas do projeto quando a assinatura
// é assimétrica; senão, perguntando ao próprio Supabase). Token inválido → null.
const verifier = () => createClient(url(), key(), { auth: NO_SESSION });
export async function verifyToken(token: string): Promise<VerifiedToken | null> {
  const { data, error } = await verifier().auth.getClaims(token);
  const c = data?.claims as Record<string, unknown> | undefined;
  if (error || !c || typeof c.sub !== 'string' || c.role !== 'authenticated') return null;
  return {
    userId: c.sub,
    clientId: typeof c.client_id === 'string' ? c.client_id : null,
    expiresAt: typeof c.exp === 'number' ? c.exp : undefined,
    scopes: typeof c.scope === 'string' ? c.scope.split(' ').filter(Boolean) : [],
  };
}
