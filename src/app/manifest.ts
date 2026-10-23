import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FilePolish — private PDF, image and data tools',
    short_name: 'FilePolish',
    description:
      'Edit PDFs, images and data in your browser. Files stay on your device unless you send AI text yourself.',
    id: '/en',
    start_url: '/en',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#0e726f',
    lang: 'en',
    dir: 'ltr',
    categories: ['productivity', 'utilities'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Merge PDFs',
        short_name: 'Merge',
        url: '/en/tools/merge',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Resize image',
        short_name: 'Resize',
        url: '/en/tools/resize-image',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'All tools',
        short_name: 'Tools',
        url: '/en/tools',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
    related_applications: [],
    prefer_related_applications: false,
    // file_handlers would let the app open local files, but it is not yet
    // supported broadly and would bypass the tool chooser. Left out on purpose.
  };
}
