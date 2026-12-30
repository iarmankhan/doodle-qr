import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'doodle-qr',
    compatibilityDate: '2026-10-06',
    domains: ['qr.arman.wtf'],
  },
});
