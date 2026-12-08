import type { NextConfig } from "next";

// O Juca é um app de uma usuária só: os dados vêm do Supabase direto no navegador.
// Sem cacheComponents: nada é pré-renderizado com dados ou datas do momento do build.
const nextConfig: NextConfig = {};

export default nextConfig;
