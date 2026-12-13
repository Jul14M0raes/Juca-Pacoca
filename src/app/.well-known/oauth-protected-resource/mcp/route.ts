import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler';
import { authIssuer } from '@/lib/mcp/client';

// RFC 9728: diz ao Claude que quem emite os tokens do /mcp é o Supabase Auth deste projeto.
// O "resource" sai da própria URL: https://<app>/mcp.
export async function GET(req: Request) {
  return protectedResourceHandler({ authServerUrls: [authIssuer()] })(req);
}
export const OPTIONS = metadataCorsOptionsRequestHandler();
