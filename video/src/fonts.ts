import { continueRender, delayRender, staticFile } from 'remotion';

// IBM Plex, self-hosted from public/fonts (OFL licence beside the files).
const faces: Array<[family: string, file: string, weight: string]> = [
  ['IBM Plex Sans', 'ibm-plex-sans-latin-400-normal.woff2', '400'],
  ['IBM Plex Sans', 'ibm-plex-sans-latin-500-normal.woff2', '500'],
  ['IBM Plex Mono', 'ibm-plex-mono-latin-400-normal.woff2', '400'],
];

let started = false;

export const loadFonts = (): void => {
  if (started || typeof document === 'undefined') return;
  started = true;
  const handle = delayRender('Loading IBM Plex');
  Promise.all(
    faces.map(async ([family, file, weight]) => {
      const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight });
      await face.load();
      document.fonts.add(face);
    }),
  )
    .then(() => continueRender(handle))
    .catch((err: unknown) => {
      console.error('Font loading failed', err);
      continueRender(handle);
    });
};
