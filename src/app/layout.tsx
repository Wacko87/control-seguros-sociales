import type { Metadata, Viewport } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import { AppProviders } from '@/components/AppProviders';
import { getServerSessionUser } from '@/lib/server-session';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#090d16',
};

export const metadata: Metadata = {
  title: 'Asesoría Callejón | Control de Seguros Sociales',
  description:
    'Asesoría Callejón: control mensual de liquidación de Seguros Sociales por convenios, controles personalizados y reparto entre trabajadoras.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '64x64' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialUser = await getServerSessionUser();

  return (
    <html lang="es">
      <body className="bg-slate-100 text-slate-900 min-h-screen font-sans antialiased">
        <AppProviders initialUser={initialUser}>
          <Navbar>{children}</Navbar>
        </AppProviders>
      </body>
    </html>
  );
}
