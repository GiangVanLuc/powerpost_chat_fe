import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev proxy to the Spring Boot backend (REST on /api, WebSocket on /ws).
//
// `npm run dev:lan` (mode "lan") serves over HTTPS on every network interface, so a second
// computer on the same Wi-Fi can open https://<this-machine-ip>:5173. Browsers only allow
// camera/microphone on localhost or HTTPS, which is why the LAN mode needs a certificate:
// a self-signed one in certs/ (make it with the openssl command in HuongDanChay_DemoThay.md).
export default defineConfig(({ mode }) => {
  const lan = mode === 'lan';

  // The browser sends Origin: https://<ip>:5173, which the backend's CORS / WebSocket origin
  // list (localhost only) would reject. The proxy presents every request as coming from the
  // localhost origin, so the backend config does not depend on the machine's current IP.
  const backendOrigin = { origin: 'http://localhost:5173' };

  // iPad/iPhone (Chrome and Safari both run WebKit there) may refuse the WebSocket over a
  // self-signed certificate until the device trusts it. Opening /dev-cert.crt in Safari on the
  // device downloads it as an installable profile. Only the public certificate is served.
  const serveCert = {
    name: 'serve-dev-cert',
    configureServer(server) {
      server.middlewares.use('/dev-cert.crt', (req, res) => {
        res.setHeader('Content-Type', 'application/x-x509-ca-cert');
        res.end(fs.readFileSync('certs/dev-cert.pem'));
      });
    }
  };

  return {
    plugins: lan ? [react(), serveCert] : [react()],
    server: {
      port: 5173,
      host: lan ? true : undefined,
      https: lan
        ? { key: fs.readFileSync('certs/dev-key.pem'), cert: fs.readFileSync('certs/dev-cert.pem') }
        : undefined,
      proxy: {
        '/api': { target: 'http://localhost:8119', changeOrigin: true, headers: backendOrigin },
        '/ws': { target: 'ws://localhost:8119', ws: true, headers: backendOrigin }
      }
    }
  };
});
