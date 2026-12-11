import { defineConfig, loadEnv } from "vite";
export const apiProxy = (target = 'http://127.0.0.1:9090') => ({
  '/api': { target, changeOrigin: true, timeout: 30 * 60 * 1000, proxyTimeout: 30 * 60 * 1000 },
});
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: {
      port: Number(env.DEV_PORT || 5173),
      allowedHosts: ["eschatological-astonied-kerrie.ngrok-free.dev"],
      proxy: apiProxy(env.API_PROXY_TARGET || undefined),
    },
    preview: {
      allowedHosts: ["eschatological-astonied-kerrie.ngrok-free.dev"],
      proxy: apiProxy(env.API_PROXY_TARGET || undefined),
    },
  };
});
