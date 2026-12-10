export function formatSimTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const clean = iso.replace('T', ' ').slice(0, 16);
  return clean;
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.slice(11, 16);
}

export function formatAgeFromSim(createdIso: string, simIso: string): string {
  const a = new Date(simIso).getTime();
  const b = new Date(createdIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return '—';
  const mins = Math.max(0, Math.round((a - b) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
}
