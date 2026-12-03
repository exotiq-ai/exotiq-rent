/**
 * A car's name in two tones: the make light, the model bold ("Ferrari" light, "296 GTB" bold), so
 * the name reads like the badge on the car and the model is what the eye lands on.
 * Owner decision 2026-12-02 (look option A, chosen from mockups).
 *
 * The words do not change, only their weight: a leading year stays with the make. When the name
 * does not start with the make as its own word ("Mercedes-AMG One" for the make "Mercedes"), the
 * whole name stays one tone: a guess at where the model starts would be worse than no split.
 */
export function splitCarName(name: string, make?: string | null): { lead: string; model: string } {
  const whole = name.trim();
  const year = /^((?:19|20)\d{2})\s+/.exec(whole);
  const rest = year ? whole.slice(year[0].length) : whole;
  const wanted = (make ?? '').trim();
  const startsWithMake = wanted.length > 0 && rest.toLowerCase().startsWith(wanted.toLowerCase()) && /\s/.test(rest.charAt(wanted.length));
  const model = startsWithMake ? rest.slice(wanted.length).trim() : '';
  if (!model) return { lead: '', model: whole };
  return { lead: `${year ? `${year[1]} ` : ''}${rest.slice(0, wanted.length)}`, model };
}

export function CarName({ name, make }: { name: string; make?: string | null }) {
  const { lead, model } = splitCarName(name, make);
  if (!lead) return <>{name}</>;
  return (
    <>
      <span className="font-normal text-faint">{lead}</span> {model}
    </>
  );
}
