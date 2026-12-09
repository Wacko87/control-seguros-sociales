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
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: 'Asesoría Callejón | Control de Seguros Sociales',
  description:
    'Asesoría Callejón: control mensual de liquidación de Seguros Sociales por convenios, controles personalizados y reparto entre trabajadoras.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    locale: 'es_ES',
    title: 'Asesoría Callejón | Control de Seguros Sociales',
    description:
      'Control mensual de liquidación de Seguros Sociales por convenios colectivos, trabajadoras y empresas.',
    images: [{ url: '/icon-512.png', width: 512, height: 512, alt: 'Asesoría Callejón' }],
  },
  twitter: {
    card: 'summary',
    title: 'Asesoría Callejón | Control de Seguros Sociales',
    description:
      'Control mensual de liquidación de Seguros Sociales por convenios colectivos, trabajadoras y empresas.',
    images: ['/icon-512.png'],
  },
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
