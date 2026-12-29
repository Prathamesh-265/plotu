export interface Fix {
  lng: number;
  lat: number;
  accuracy: number; // metres
}

/** Averages the good readings (weighted by precision) to smooth GPS jitter. */
export function combineFixes(fixes: Fix[]): Fix {
  const best = Math.min(...fixes.map((f) => f.accuracy));
  const good = fixes.filter((f) => f.accuracy <= best * 1.5);
  let lng = 0;
  let lat = 0;
  let total = 0;
  for (const f of good) {
    const weight = 1 / Math.max(f.accuracy, 1) ** 2;
    lng += f.lng * weight;
    lat += f.lat * weight;
    total += weight;
  }
  // Keep the best single accuracy: averaging readings from one spot does not prove more precision
  return { lng: Number((lng / total).toFixed(6)), lat: Number((lat / total).toFixed(6)), accuracy: Math.round(best) };
}
