# Dredda logo assets

Colours: black `#000000`, red `#E9041E`, white `#FFFFFF`.

## Logo
- `Logo/SVG` and `Logo/PNG`: the full logo (mark and wordmark) and the mark alone, each in colour (black and red), white and black.
- Colour version goes on white only. On red, black or a photo, use the white version. Never place a logo across two backgrounds.
- The right half of the mark always sits higher than the left.
- PNG names give the width in pixels.

## App icons (PWA), as set out on the Landing page in Figcraft
- `icon-1024/512/192.png`: white, logo in black and red. The main app icon.
- `icon-maskable-512/192.png`: red, white logo inside the safe circle, so Android can crop it to any shape.
- `apple-touch-icon.png` (180): white, logo in black and red, for iPhone and iPad.
- `favicon.ico` (16, 32, 48), `favicon.svg`, `favicon-16/32/48.png`: the logo in black and red on a clear background.
- `splash-1290x2796.png`: white with the full logo in the middle, shown while the app opens.
- `icon.svg`, `maskable.svg`, `splash.svg`: the editable sources.

In the page head:

```html
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
```

Web manifest entries:

```json
"icons": [
  { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
  { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
  { "src": "/icon-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
  { "src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
],
"theme_color": "#E9041E",
"background_color": "#FFFFFF"
```

## Social
- `dredda-social-preview.png` (1200 x 630): the plain logo on red.
- `dredda-social-preview-faces.png` (1200 x 630): the link preview in use, with the illustrated avatar faces (`public/avatars/illustrated-*.svg`). The app serves it as `app/opengraph-image.png` and `app/twitter-image.png`.
