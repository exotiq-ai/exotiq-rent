/**
 * The storefront card's meta line (MP-12): what the headline does not already
 * say. A name like "Audi S8 Plus" gets the year alone; "2017 Audi S8 Plus"
 * (the adapter's fallback for a nameless row, or a tenant who typed the year)
 * gets nothing rather than "2017 Audi" repeated beneath it.
 */
export function storefrontProvenance(name: string, year: number | null | undefined, make: string | null | undefined): string {
  const says = nameSays(name, make);
  return [says.year ? null : year || null, says.make ? null : (make ?? '').trim() || null].filter(Boolean).join(' ');
}

/**
 * What a car's name already says: its year (the name leads with one) and its make (the name, past
 * any year, starts with it). The one rule behind the card's meta line and the car page's sheet, so
 * neither repeats the headline and neither drops a fact the headline leaves out.
 */
export function nameSays(name: string, make: string | null | undefined): { year: boolean; make: boolean } {
  const bare = name.replace(/^\s*(19|20)\d{2}\s+/, '');
  const makeLower = (make ?? '').trim().toLowerCase();
  return { year: bare !== name, make: makeLower.length > 0 && bare.trim().toLowerCase().startsWith(makeLower) };
}
