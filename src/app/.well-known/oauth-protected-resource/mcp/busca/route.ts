import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler';
import { authIssuer } from '@/lib/mcp/client';

// RFC 9728 para o /mcp/busca (mesmo emissor de tokens do /mcp).
// O "resource" sai da própria URL: https://<app>/mcp/busca.
export async function GET(req: Request) {
  return protectedResourceHandler({ authServerUrls: [authIssuer()] })(req);
}
export const OPTIONS = metadataCorsOptionsRequestHandler();
