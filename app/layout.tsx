import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './globals.css';
import { DemoBar } from '@/components/demo/demo-bar';

// Every route reads the signed demo cookie or a Supabase session, so render at
// request time instead of freezing state during the production build.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'QueueLess — Campus food without the waiting', template: '%s · QueueLess' },
  description: 'Discover campus food, order in seconds and know exactly when your food is ready.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = { themeColor: '#F8F6F0', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen">
        <DemoBar />
        {children}
      </body>
    </html>
  );
}
