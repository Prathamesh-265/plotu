import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans, Noto_Sans_Telugu } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ['telugu'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-telugu',
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://plotu.in';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Plotu (plotu.in) — Verified Open Plots & Agricultural Land in Telangana',
    template: '%s | Plotu — Verified Open Plots & Agricultural Land in Telangana',
  },
  description:
    'Map-first real estate marketplace for Verified Open Plots & Agricultural Land in Telangana. Explore Bhu Bharati ROR-1B, Section 22-A, IGRS EC, and HMDA/DTCP screened land parcels across Future City, Maheshwaram, Shadnagar, Shankarpally, and Yadagirigutta.',
  keywords: [
    'Plotu',
    'plotu.in',
    'Verified Open Plots Telangana',
    'Agricultural Land Telangana',
    'Bhu Bharati ROR-1B',
    'HMDA Open Plots Hyderabad',
    'Future City Mucherla Land',
    'Shadnagar Farm Land',
  ],
  icons: {
    icon: '/brand/icon.svg',
    apple: '/brand/icon.svg',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: 'Plotu — Verified Open Plots & Agricultural Land in Telangana',
    title: 'Plotu — Verified Open Plots & Agricultural Land in Telangana',
    description:
      'Discover document-screened Open Plots and Agricultural Land in Telangana on an interactive full-bleed map.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#111827',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${notoTelugu.variable}`}
    >
      <body className="font-sans antialiased bg-[#F4F5F7] text-[#111827] selection:bg-[#111827] selection:text-white overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
