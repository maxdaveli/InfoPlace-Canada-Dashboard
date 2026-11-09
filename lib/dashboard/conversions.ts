// A conversion is a client who signed up after a consultation. It is credited to
// the person who held that consultation ("Who consulted with Client before sign
// up" in Clio), and only once the matter has been submitted. If someone else
// submits the application, the consultant still gets the conversion.
//
// Clio's picklist and the Responsible Attorney field are separate lists, so the
// same person can be spelled differently in different letter case. This tidies a
// consulted-by name to match the spelling of a known consultant when it matches
// apart from case and spaces, and otherwise leaves it as typed.
// The Clio field is a dropdown, and people pick "N/A" when nobody consulted with
// the client. That is not a person, so it earns no conversion.
export function isConsultant(name: string | null | undefined): name is string {
  const trimmed = name?.trim()
  return Boolean(trimmed) && !/^(n\/?a|none|nil|no one|nobody|unknown|-+|—)$/i.test(trimmed!)
}

export function nameResolver(known: string[]): (name: string) => string {
  const byLower = new Map(known.map((n) => [n.trim().toLowerCase(), n]))
  return (name) => byLower.get(name.trim().toLowerCase()) ?? name.trim()
}
