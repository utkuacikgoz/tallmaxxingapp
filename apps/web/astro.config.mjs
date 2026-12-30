import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://tallsoon.pro',
  output: 'static',
  security: {
    // Astro hashes every script and style it renders into a CSP meta tag. Everything the site needs
    // is first-party (fonts, images, the Vercel analytics script and its beacon). frame-ancestors
    // can't be set from a meta tag, so vercel.json sends it as a header.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: { resources: ["'self'"] },
      // The CSS variables on a few elements (ruler ticks, reveal delays) are inline style attributes.
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
});
