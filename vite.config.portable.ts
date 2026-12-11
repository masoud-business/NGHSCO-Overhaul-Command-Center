import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function portablePwaStubPlugin(): Plugin {
  const virtualId = 'virtual:pwa-register';
  const resolvedVirtualId = `\0${virtualId}`;
  return {
    name: 'portable-pwa-register-stub',
    resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
      return null;
    },
    load(id) {
      if (id === resolvedVirtualId) {
        return 'export function registerSW() { return async () => {}; }';
      }
      return null;
    },
  };
}

function portableFileOfflineHtmlPlugin(): Plugin {
  return {
    name: 'portable-file-offline-html',
    closeBundle() {
      const outFile = path.resolve(__dirname, 'dist-portable', 'index.html');
      if (!fs.existsSync(outFile)) return;
      let out = fs.readFileSync(outFile, 'utf-8');

      // Remove external Google Font links and relative public asset links that stall or 404 on file://
      out = out
        .replace(/<link[^>]*href=["']https:\/\/fonts\.[^>]*>/gi, '')
        .replace(/<link[^>]*rel=["']apple-touch-icon["'][^>]*>/gi, '')
        .replace(
          /<link[^>]*rel=["']icon["'][^>]*>/gi,
          '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%231d4ed8%27/%3E%3Ctext x=%2732%27 y=%2741%27 text-anchor=%27middle%27 fill=%27white%27 font-size=%2724%27 font-weight=%27bold%27%3EN%3C/text%3E%3C/svg%3E" />'
        );

      // Extract inlined script bundle and place it at the end of <body> as a classic synchronous script (no type="module", no crossorigin)
      const scriptOpenMatch = out.match(/<script\b[^>]*>/i);
      const scriptCloseIdx = out.lastIndexOf('</script>');
      if (scriptOpenMatch && scriptOpenMatch.index !== undefined && scriptCloseIdx > scriptOpenMatch.index) {
        const scriptStart = scriptOpenMatch.index;
        const codeStart = scriptStart + scriptOpenMatch[0].length;
        const scriptCode = out.slice(codeStart, scriptCloseIdx).replace(/<\/(script)/gi, '<\\/$1');
        if (scriptCode.trim().length > 0) {
          out = out.slice(0, scriptStart) + out.slice(scriptCloseIdx + '</script>'.length);
          const fallbackBanner =
            '<noscript><div style="padding:24px;font-family:tahoma,sans-serif;direction:rtl;background:#fff3cd;color:#664d03;margin:16px;border-radius:12px;">برای اجرای پلتفرم باید فایل را با مرورگر Microsoft Edge یا Google Chrome (با جاوااسکریپت فعال) باز کنید.</div></noscript>';
          out = out.replace(
            /<\/body>/i,
            () => `${fallbackBanner}\n    <script>${scriptCode}</script>\n  </body>`
          );
        }
      }

      // Remove crossorigin attribute from inlined <style> tag if present
      out = out.replace(/<style([^>]*)\scrossorigin(?:=["'][^"']*["'])?([^>]*)>/gi, '<style$1$2>');

      fs.writeFileSync(outFile, out, 'utf-8');
    },
  };
}

export default defineConfig({
  plugins: [
    portablePwaStubPlugin(),
    react(),
    tailwindcss(),
    viteSingleFile(),
    portableFileOfflineHtmlPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    outDir: 'dist-portable',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'NGHSCOOverhaulApp',
        inlineDynamicImports: true,
      },
    },
  },
});
