import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { FALLBACK_LISTINGS, type PublicListing } from '@/lib/data/listings';
import { PropertyDetailCard } from '@/components/property/PropertyDetailCard';
import { formatInrCompact } from '@/lib/geo/units';

async function getListingBySlug(slug: string): Promise<PublicListing | null> {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase
        .from('public_listings_view')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (data) {
        return {
          ...data,
          pin: {
            lng: data.display_pin_geom.coordinates[0],
            lat: data.display_pin_geom.coordinates[1],
          },
          // Already null in the view for unverified parcels
          boundary_geojson: data.display_boundary_geom,
        } as PublicListing;
      }
    } catch {
      // Fallback
    }
  }
  return FALLBACK_LISTINGS.find((l) => l.slug === slug) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) return { title: 'Parcel Not Found' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://plotu.in';
  return {
    title: `${listing.title_en} (${formatInrCompact(listing.price_total_inr)})`,
    description: `${listing.title_en} in ${listing.village}, ${listing.mandal}, ${listing.district}. ${listing.survey_or_lp_no}. Verified Open Plots & Agricultural Land in Telangana on Plotu.`,
    alternates: { canonical: `${siteUrl}/land/${listing.slug}` },
    openGraph: {
      title: `${listing.title_en} — Plotu`,
      description: `Verified Open Plots & Agricultural Land in Telangana · ${listing.listing_code}`,
      url: `${siteUrl}/land/${listing.slug}`,
    },
  };
}

export default async function LandDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://plotu.in';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: listing.title_en,
    url: `${siteUrl}/land/${listing.slug}`,
    identifier: listing.listing_code,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: listing.price_total_inr,
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: `${listing.village}, ${listing.mandal}`,
      addressRegion: 'Telangana',
      addressCountry: 'IN',
    },
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 px-4">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Telangana Map
          </Link>
          <span className="text-xs text-[#475569]">
            Plotu · Verified Open Plots & Agricultural Land in Telangana
          </span>
        </div>

        <PropertyDetailCard
          listing={listing}
          locale="en"
          corridorRange={{
            minInr: Math.round(
              (listing.land_type === 'farm_land'
                ? listing.price_per_acre_inr
                : listing.price_per_sqyd_inr) * 0.82
            ),
            maxInr: Math.round(
              (listing.land_type === 'farm_land'
                ? listing.price_per_acre_inr
                : listing.price_per_sqyd_inr) * 1.24
            ),
          }}
          embedded
        />
      </div>
    </div>
  );
}
