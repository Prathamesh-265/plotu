export const SQYD_PER_ACRE = 4840;
export const GUNTAS_PER_ACRE = 40;
export const SQYD_PER_GUNTA = SQYD_PER_ACRE / GUNTAS_PER_ACRE; // 121
export const SQFT_PER_SQYD = 9;
export const SQM_PER_SQYD = 0.83612736;

export type AreaUnit = 'acres' | 'guntas' | 'sqyd';
export type PriceUnit = 'total' | 'per_acre' | 'per_sqyd';

export function sqydToAcres(sqyd: number): number {
  return Number((sqyd / SQYD_PER_ACRE).toFixed(2));
}

export function sqydToGuntas(sqyd: number): number {
  return Number((sqyd / SQYD_PER_GUNTA).toFixed(1));
}

export function acresToSqyd(acres: number): number {
  return Number((acres * SQYD_PER_ACRE).toFixed(2));
}

export function guntasToSqyd(guntas: number): number {
  return Number((guntas * SQYD_PER_GUNTA).toFixed(2));
}

export function sqmToSqyd(sqm: number): number {
  return Number((sqm / SQM_PER_SQYD).toFixed(2));
}

export function rectFeetToSqyd(lengthFt: number, breadthFt: number): number {
  return Number(((lengthFt * breadthFt) / SQFT_PER_SQYD).toFixed(2));
}

export function formatInrCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0';
  if (amount >= 10000000) {
    const cr = amount / 10000000;
    return `₹${cr >= 10 ? cr.toFixed(1) : cr.toFixed(2).replace(/\.00$/, '')} Cr`;
  }
  if (amount >= 100000) {
    const l = amount / 100000;
    return `₹${l >= 10 ? l.toFixed(1).replace(/\.0$/, '') : l.toFixed(2).replace(/\.00$/, '')}L`;
  }
  if (amount >= 1000) {
    return `₹${Math.round(amount / 1000)}K`;
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatInrFull(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatAreaPrimary(areaSqyd: number, landType: 'open_plot' | 'farm_land'): string {
  if (landType === 'farm_land') {
    const acres = sqydToAcres(areaSqyd);
    if (acres >= 1) return `${acres} Ac`;
    return `${sqydToGuntas(areaSqyd)} Guntas`;
  }
  return `${Math.round(areaSqyd).toLocaleString('en-IN')} Sq.Yd`;
}

export function formatPillLabel(listing: {
  land_type: 'open_plot' | 'farm_land';
  price_per_acre_inr: number;
  price_per_sqyd_inr: number;
  area_sqyd: number;
  verification_status: string;
}): string {
  const verifiedMark = listing.verification_status === 'docs_screened_pass' ? ' ✓' : '';
  if (listing.land_type === 'farm_land') {
    return `${formatInrCompact(listing.price_per_acre_inr)}/Ac · ${formatAreaPrimary(listing.area_sqyd, 'farm_land')}${verifiedMark}`;
  }
  return `${formatInrCompact(listing.price_per_sqyd_inr)}/Yd · ${Math.round(listing.area_sqyd)} Sq.Yd${verifiedMark}`;
}

export function formatDimensionsSummary(
  dimensions: Record<string, unknown>,
  roadWidthFt?: number | null,
  roadFrontageFt?: number | null,
  isCorner?: boolean
): string {
  const parts: string[] = [];
  if (dimensions.mode === 'rectangular' && dimensions.length_ft && dimensions.breadth_ft) {
    parts.push(`${dimensions.breadth_ft} × ${dimensions.length_ft} ft`);
  } else if (dimensions.mode === 'irregular') {
    parts.push(
      `N:${dimensions.north_ft} / S:${dimensions.south_ft} / E:${dimensions.east_ft} / W:${dimensions.west_ft} ft`
    );
  } else if (roadFrontageFt) {
    parts.push(`${roadFrontageFt} ft Road Frontage`);
  }

  if (roadWidthFt) {
    parts.push(`${roadWidthFt} ft Road`);
  }
  if (isCorner) {
    parts.push('Corner');
  }
  return parts.join(' · ') || 'Dimensions on request';
}
