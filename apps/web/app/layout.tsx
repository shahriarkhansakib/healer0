import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider, ThemedToaster } from '@/components/providers/theme-provider';
import { QueryProvider } from '@/components/providers/query-provider';

export const metadata: Metadata = {
  title: 'Healer - Healthcare, Connected',
  description: 'Mental health and wellness platform for professionals and patients.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#d9dce1' },
    { media: '(prefers-color-scheme: dark)', color: '#111a1c' },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <QueryProvider>
            {children}
            <ThemedToaster />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
