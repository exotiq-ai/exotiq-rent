import { Inter } from 'next/font/google';

export const driveInter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-drive-inter',
  display: 'swap',
});

// Next-generation look (2026-12-02): headings are Inter too, so the Newsreader serif is no longer
// loaded (it was preloaded on every page and displayed nowhere).
export const driveFontClassName = driveInter.variable;
