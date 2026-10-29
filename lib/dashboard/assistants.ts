// Which matter field a person's caseload is counted by. Consultants are the
// matter's Responsible Attorney in Clio; assistants are its Responsible Staff.
export type OwnerField = 'responsible_attorney' | 'responsible_staff'

// The assistants on files, by their exact name in Clio. Each gets a page like a
// consultant's, over the matters where they are the Responsible Staff. Other
// people appear as Responsible Staff on a few matters too, but only these
// have a page; add a name here to give someone one.
export const ASSISTANTS = ['Lisbeth Amezquita', 'Sifonobong A.', 'Winifred Akang', 'Anietie Etuk']

export function isAssistant(name: string | null | undefined): boolean {
  return !!name && ASSISTANTS.includes(name)
}

export function ownerFieldFor(name: string | null | undefined): OwnerField {
  return isAssistant(name) ? 'responsible_staff' : 'responsible_attorney'
}
