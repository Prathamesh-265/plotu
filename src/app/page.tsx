import React from 'react';
import { redirect } from 'next/navigation';
import { PlotuMapShell } from '@/components/map/PlotuMapShell';
import { FALLBACK_LISTINGS, type PublicListing } from '@/lib/data/listings';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialListings: PublicListing[] = FALLBACK_LISTINGS;
  let canAccessVerifier = false;
  let signedIn = false;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data: userRes } = await supabase.auth.getUser();
      signedIn = Boolean(userRes.user);
      const role = userRes.user?.app_metadata?.plotu_role;
      canAccessVerifier = role === 'verifier' || role === 'admin';

      const { data } = await supabase.rpc('get_listings_in_viewport', {
        min_lng: 77.2,
        min_lat: 16.4,
        max_lng: 79.8,
        max_lat: 18.4,
        p_zoom: 10,
      });

      if (data?.listings && Array.isArray(data.listings) && data.listings.length > 0) {
        initialListings = data.listings as PublicListing[];
      }
    } catch {
      // Fallback to local Telangana seed set
    }
  }

  // Set REQUIRE_LOGIN=true in Render to show the map only after sign-in
  if (process.env.REQUIRE_LOGIN === 'true' && !signedIn) redirect('/login');

  return (
    <PlotuMapShell
      initialListings={initialListings}
      canAccessVerifier={canAccessVerifier}
      signedIn={signedIn}
    />
  );
}
