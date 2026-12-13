import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const PORTABLE_ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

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
      const outFile = path.resolve(PORTABLE_ROOT_DIR, 'dist-portable', 'index.html');
      if (!fs.existsSync(outFile)) return;
      let out = fs.readFileSync(outFile, 'utf-8');

      const logoPath = path.resolve(
        PORTABLE_ROOT_DIR,
        'public',
        'assets',
        'aistudio',
        'NGHSCO_Logo_032a24cc.png'
      );
      const logoDataUri = fs.existsSync(logoPath)
        ? `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`
        : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23009e49'/%3E%3Ctext x='32' y='41' text-anchor='middle' fill='white' font-size='24' font-weight='bold'%3EN%3C/text%3E%3C/svg%3E";

      // Remove external Google Font links, manifests, and relative asset links that stall or 404 on file://
      out = out
        .replace(/<link[^>]*href=["']https:\/\/fonts\.[^>]*>/gi, '')
        .replace(/<link[^>]*rel=["']apple-touch-icon["'][^>]*>/gi, '')
        .replace(/<link[^>]*rel=["']manifest["'][^>]*>/gi, '')
        .replace(
          /<link[^>]*rel=["']icon["'][^>]*>/gi,
          `<link rel="icon" type="image/png" href="${logoDataUri}" />`
        );

      // Inline company logo PNG references inside bundled JS/HTML so offline file:// works 100%
      if (logoDataUri.startsWith('data:image/png;base64,')) {
        out = out.split('/assets/aistudio/NGHSCO_Logo_032a24cc.png').join(logoDataUri);
      }

      // Remove crossorigin attribute from inlined <style> tags if present
      out = out.replace(/<style([^>]*)\scrossorigin(?:=["'][^"']*["'])?([^>]*)>/gi, '<style$1$2>');

      // Locate and safely relocate the main inlined bundle <script> block to the end of <body> as a classic synchronous script
      let extractedScript = '';
      out = out.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (fullMatch, inner: string) => {
        if (inner && inner.trim().length > extractedScript.length) {
          extractedScript = inner;
          return '';
        }
        return fullMatch;
      });

      const preMountFallback =
        '<div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:tahoma,sans-serif;direction:rtl;background:#f8fafc;color:#0f172a"><div style="max-width:520px;background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:24px;text-align:center;line-height:1.9"><div style="font-weight:800;font-size:16px;margin-bottom:8px">در حال راه‌اندازی آفلاین مرکز فرماندهی اورهال NGHSCO...</div><div style="font-size:12px;color:#475569">اگر صفحه در این حالت باقی ماند، فایل را مستقیماً با مرورگر <strong>Google Chrome</strong> یا <strong>Microsoft Edge</strong> روی سیستم باز کنید و از پیش‌نمایش‌گرهای پیام‌رسان یا ویرایشگر متن استفاده نکنید.</div></div></div></div>';
      out = out.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, () => preMountFallback);

      if (extractedScript.trim().length > 0) {
        const safeScript = extractedScript.replace(/<\/(script)/gi, '<\\/$1');
        const noscriptBanner =
          '<noscript><div style="padding:20px;font-family:tahoma,sans-serif;direction:rtl;background:#fff3cd;color:#664d03;margin:16px;border-radius:12px;border:1px solid #ffe69c">برای اجرای نسخه آفلاین، فایل را در مرورگر Google Chrome یا Microsoft Edge با جاوااسکریپت فعال باز کنید.</div></noscript>';
        out = out.replace(
          /<\/body>/i,
          () => `${noscriptBanner}\n    <script>${safeScript}</script>\n  </body>`
        );
      }

      fs.writeFileSync(outFile, out, 'utf-8');
    },
  };
}

export default defineConfig({
  mode: 'production',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [
    portablePwaStubPlugin(),
    react(),
    tailwindcss(),
    viteSingleFile(),
    portableFileOfflineHtmlPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(PORTABLE_ROOT_DIR, '.'),
    },
  },
  build: {
    outDir: 'dist-portable',
    emptyOutDir: true,
    minify: 'esbuild',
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

