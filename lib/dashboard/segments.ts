// The firm runs two teams off the same Clio account: immigration, and a
// separate school admission team (Glory Bassey + Ime-obong E.). In the data
// the two line up exactly — every School Admission matter belongs to that
// team and every matter they hold is School Admission — so the split is
// keyed on case type.
export const SCHOOL_ADMISSION_AREA = 'School Admission'

export type Segment = 'immigration' | 'school'

export function inSegment(practiceArea: string | null, segment: Segment): boolean {
  const isSchool = practiceArea === SCHOOL_ADMISSION_AREA
  return segment === 'school' ? isSchool : !isSchool
}

export const SEGMENT_META: Record<Segment, { title: string; sub: string; href: string; tab: string }> = {
  immigration: {
    title: 'Case Load Dashboard',
    sub: 'InfoPlace Canada · immigration team',
    href: '/dashboard',
    tab: 'Immigration',
  },
  school: {
    title: 'School Admission Dashboard',
    sub: 'InfoPlace Canada · school admission team',
    href: '/dashboard/school-admission',
    tab: 'School Admission',
  },
}
