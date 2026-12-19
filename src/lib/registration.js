// Checks and cleans the registration form before it is sent. Mirrors the limits in supabase/schema.sql.
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export function validateRegistration(d) {
  const name = clean(d.name), parent_name = clean(d.parent_name), parent_phone = clean(d.parent_phone), notes = clean(d.notes);
  const age = Number(d.age);
  if (name.length < 2 || name.length > 80) return { ok: false, error: 'Please enter your full name.' };
  if (!Number.isInteger(age) || age < 16 || age > 30) return { ok: false, error: 'Please enter your age (16 to 30).' };
  if (parent_name.length < 2 || parent_name.length > 80) return { ok: false, error: 'Please enter your parent or next of kin\'s name.' };
  if (!/^\+?[0-9 ()-]{6,20}$/.test(parent_phone)) return { ok: false, error: 'Please enter a phone number we can call, digits only.' };
  if (notes.length > 500) return { ok: false, error: 'Keep the health note under 500 characters.' };
  if (!d.consent_participation) return { ok: false, error: 'Please tick the box to confirm you want to take part.' };
  return { ok: true, row: { name, age, parent_name, parent_phone, notes: notes || null, consent_participation: true, consent_photos: Boolean(d.consent_photos) } };
}
