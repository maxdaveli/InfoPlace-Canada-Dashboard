// The July 2026 pricing sheet, as data. All amounts are CAD. When the sheet
// changes, change the numbers here; nothing else needs touching.
//
// "refusal" on a tier is the price when the client was previously refused
// (base + the refusal surcharge); tiers without one have no refusal pricing.

// A fee the quote can add on, charged per unit (per child, per concern, ...).
export type AddOn = {
  id: string
  label: string
  fee: number
  unit?: string
  startingAt?: boolean
  // Whether a percentage discount applies to it. The 10%/15% discounts and the
  // consultation deduction only reduce the discountable part of a quote.
  discountable?: boolean
  noDiscountNote?: boolean
}

export type Tier = { label: string; base: number; refusal?: number }

export type Stream = {
  id: string
  name: string
  incl: string[]
  // Price depends on applicants / family size...
  tiers?: Tier[]
  tierLab?: string
  // ...or on the number of children (first child + each additional)...
  noTier?: boolean
  childBase?: number
  childAddl?: number
  // ...or is one flat fee.
  flat?: number
  startingAt?: boolean
  noRefusal?: boolean
  refusalSurcharge?: number
  refusalLab?: string
  note?: string
  extras?: AddOn[]
}

export type Category = {
  name: string
  includesIRCC: boolean
  adults: boolean
  noDiscount?: boolean
  catNote: string
  streams: Stream[]
  // Extra charges for complications known at intake.
  intake: AddOn[]
  // Charged later, only if the situation arises.
  post: AddOn[]
}

// Reusable add-on sets
const CX_TEMP: AddOn[] = [
  {id:'complexity',label:'Complexity',fee:500,unit:'',discountable:true},
  {id:'oos',label:'Out of status, ban, cancellation or deportation in Canada',fee:1000,unit:'',discountable:true},
  {id:'prevcancel',label:'Previous cancelled visa, denied entry, deportation, overstay or immigration fraud (Canada or any country)',fee:1000,unit:'',discountable:true},
  {id:'criminality',label:'Criminality',fee:1500,startingAt:true,unit:'',discountable:true},
  {id:'addrefused',label:'Additional refused applicant to Canada (non principal applicant)',fee:250,unit:'applicant',discountable:true},
];
const CX_TEMP_NOREF = CX_TEMP.filter(x=>x.id!=='addrefused'); // LMIA, PR Card
const CX_CIT: AddOn[] = [
  {id:'complexity',label:'Complexity',fee:500,unit:'',discountable:true},
  {id:'oos',label:'Out of status, ban, cancellation or deportation in Canada',fee:1000,startingAt:true,unit:'',discountable:true},
  {id:'criminality',label:'Criminality',fee:1500,startingAt:true,unit:'',discountable:true},
];
const CX_PR: AddOn[] = [
  {id:'adverse',label:'Adverse immigration history (out of status, refugee claim, deportation, cancelled or revoked visa, denied entry, inadmissibility)',fee:1000,unit:'complexity',discountable:true},
  {id:'criminality',label:'Criminality (criminal record, arrests, etc.)',fee:1500,startingAt:true,unit:'complexity',discountable:true},
  {id:'complexities',label:'Complexities (self-employment, cash-based payment, undisclosed work, education or sibling)',fee:500,unit:'complexity',discountable:true},
];
const POST_STD: AddOn[] = [
  {id:'pfl_non',label:'PFL from client non-disclosure (non immigration history)',fee:600,unit:'concern'},
  {id:'pfl_adv',label:'PFL from client non-disclosure (adverse immigration history)',fee:1600,unit:'concern'},
];
const POST_PR: AddOn[] = [
  {id:'pfl_cx',label:'PFL from client non-disclosure (complexities as listed)',fee:600,unit:'concern'},
  {id:'pfl_adv',label:'PFL from client non-disclosure (adverse immigration history)',fee:1600,unit:'concern'},
];

// family tier helpers
const T = (label: string, base: number, refusal?: number): Tier => ({ label, base, refusal })

// Standard full-representation inclusions (Florence's description)
const INCL_FULLREP: string[] = [
  'A dedicated case-processing team: a licensed RCIC overseeing your file, a consultant, and a case officer',
  'A personalized document checklist to guide you through exactly what is needed',
  'Assistance drafting the letters and supporting documents your application requires',
  'A full review of every document before submission',
  'We complete and fill your IRCC and provincial portals with you',
  'End-to-end management of your application until a decision is received',
  'Assistance responding to an ADR or procedural fairness letter where circumstances allow',
  'A dedicated, transparent client portal where all your information lives, so you always know where things stand',
];
const INCL_REVIEW: string[] = [
  'A thorough review of your prepared application by a licensed team',
  'Written feedback on gaps, risks and documents that need strengthening',
  'Guidance on how to correct and improve the application before you submit',
  'Access to our client portal for a transparent, organized process',
];
const INCL_PROFILE: string[] = [
  'Creation of your profile by a licensed team',
  'Guidance on the documents and information required',
  'A review to position the profile accurately',
  'Access to our client portal for a transparent process',
];
const INCL_RECON: string[] = [
  'Assessment of the refusal and grounds for reconsideration',
  'Drafting of a tailored reconsideration submission',
  'A licensed consultant overseeing the response',
  'Access to our client portal for a transparent process',
];

export const CATEGORIES: Record<string, Category> = {
  study:{
    name:'Study Permit', includesIRCC:true, adults:true,
    catNote:'Includes IRCC processing fees.',
    streams:[
      {id:'new_sp',name:'New Study Permit',tierLab:'Applicants / family size',incl:INCL_FULLREP,
        tiers:[T('One applicant',2800,3550),T('One applicant and a child',3500,4250),T('One applicant and spouse',4200,4950),T('Family of three',5000,5750),T('Family of four',5600,6350),T('Family of five',6300,7050),T('Family of six',7000,7750)]},
      {id:'sp_children',name:'New Study Permit — children only',tierLab:'',incl:INCL_FULLREP,noTier:true,refusalSurcharge:750,
        childBase:2800,childAddl:700,
        note:'2,800 CAD for the first child plus 700 CAD for each additional child.'},
      {id:'sp_ext',name:'Study Permit / Extension (in Canada, has status)',incl:INCL_FULLREP,
        tiers:[T('One applicant',2500,3000),T('One applicant and a child',3000,3500),T('One applicant and spouse',3500,4000),T('Family of three',4000,4500),T('Family of four',4500,5000),T('Family of five',5000,5500),T('Family of six',5500,6000)]},
    ],
    intake:CX_TEMP,
    post:[...POST_STD,{id:'prog_change',label:'Program change post submission',fee:500,unit:''}],
  },
  visiting:{
    name:'Visiting Visa', includesIRCC:true, adults:true,
    catNote:'Includes IRCC processing fees.',
    streams:[
      {id:'trv',name:'Visiting Visa / In-Canada TRV',incl:INCL_FULLREP,
        tiers:[T('One applicant',2000,2750),T('One applicant and a child',2500,3250),T('One applicant and spouse',3000,3750),T('Family of three',3500,4250),T('Family of four',4500,5250),T('Family of five',5000,5750),T('Family of six',5500,6250)]},
      {id:'trv_children',name:'Visiting Visa — children only',noTier:true,incl:INCL_FULLREP,refusalSurcharge:750,
        childBase:2000,childAddl:500,note:'2,000 CAD for the first child plus 500 CAD for each additional child.'},
      {id:'visitor_record',name:'Visitor Record',incl:INCL_FULLREP,
        tiers:[T('One applicant',1500,2000),T('One applicant and a child',2000,2500),T('One applicant and spouse',2500,3000),T('Family of three',3000,3500),T('Family of four',3500,4000),T('Family of five',4000,4500),T('Family of six',4500,5000)]},
      {id:'super_visa',name:'Super Visa',incl:INCL_FULLREP,
        tiers:[T('Single applicant',2500,3250),T('Mum and Dad',3500,4250)]},
    ],
    intake:CX_TEMP, post:POST_STD,
  },
  work:{
    name:'Work Permit', includesIRCC:true, adults:true,
    catNote:'Includes IRCC processing fees. LMIA work permit costs are under the LMIA category.',
    streams:[
      {id:'new_wp',name:'New Work Permit',incl:INCL_FULLREP,
        tiers:[T('One applicant',2800,3550),T('One applicant and a child',3500,4250),T('One applicant and spouse',4200,4950),T('Family of three',4900,5650),T('Family of four',5600,6350),T('Family of five',6300,7050),T('Family of six',7000,7750)]},
      {id:'wp_ext',name:'Work Permit Extension (includes PNP work permit)',incl:INCL_FULLREP,
        tiers:[T('One applicant',2000,2500),T('One applicant and a child',2500,3000),T('One applicant and spouse',3000,3500),T('Family of three',3500,4000),T('Family of four',4000,4500),T('Family of five',4500,5000),T('Family of six',5000,5500)]},
      {id:'pgwp_bowp',name:'PGWP & BOWP',incl:INCL_FULLREP,
        tiers:[T('One applicant',1500,2000),T('One applicant and a child',2000,2500),T('One applicant and spouse',2500,3000),T('Family of three',3000,3500),T('Family of four',3500,4000),T('Family of five',4000,4500),T('Family of six',4500,5000)]},
    ],
    intake:CX_TEMP, post:POST_STD,
  },
  lmia:{
    name:'LMIA', includesIRCC:false, adults:true,
    catNote:'Employer costs. The LMIA application fee is the employer’s; the work permit is the worker’s.',
    streams:[
      {id:'lmia_combined',name:'LMIA Application — combined (Rep + EDSC)',incl:INCL_FULLREP,noRefusal:true,
        tiers:[T('Combined LMIA service (Rep fees + EDSC fee)',5000),T('Rep fees only',4000),T('EDSC fee only',1000)]},
      {id:'lmia_wp',name:'LMIA Work Permit (worker)',incl:INCL_FULLREP,
        tiers:[T('One applicant',2800,3550),T('One applicant and a child',3500,4250),T('One applicant and spouse',4200,4950),T('Family of three',4900,5650),T('Family of four',5600,6350),T('Family of five',6300,7050),T('Family of six',7000,7750)]},
    ],
    intake:CX_TEMP_NOREF, post:POST_STD,
  },
  trp:{
    name:'Temporary Resident Permit (TRP)', includesIRCC:true, adults:true,
    catNote:'Includes IRCC processing fees.',
    streams:[
      {id:'trp',name:'TRP alone',incl:INCL_FULLREP,noRefusal:true,
        tiers:[T('Single applicant',4000),T('Two applicants',5000)]},
    ],
    intake:[], post:POST_STD,
  },
  pr_ee:{
    name:'PR — Express Entry, PNP, AIP & RCIP', includesIRCC:false, adults:true,
    catNote:'Does NOT include IRCC or PNP processing fees.',
    streams:[
      {id:'ee_profile',name:'Step 1 — Express Entry profile creation',incl:INCL_PROFILE,noRefusal:true,
        tiers:[T('Single',850),T('Couple',1100),T('Two principal applicants (each gets a full profile)',1650)]},
      {id:'pnp_profile',name:'PNP profile / EOI only (OINP, AAIP, NBPNP, MBPNP, etc.)',incl:INCL_PROFILE,noRefusal:true,
        note:'EOI only, not full submission. NSPNP full submission is priced as full representation by family size (use Step 2).',
        tiers:[T('PNP profile / EOI only',500)]},
      {id:'post_ita',name:'Step 2 — Post-ITA (Provincial Nomination, EE, RCIP or AIP)',incl:INCL_FULLREP,refusalLab:'Previous PR refusal?',
        tiers:[T('Primary applicant',2500,3000),T('Family of 2 (child only, no spouse)',3000,3500),T('Family of 2 (couple, no children)',3500,4000),T('Family of 3',4000,4500),T('Family of 4',4500,5000),T('Family of 5',5000,5500),T('Family of 6',5500,6000)]},
      {id:'ita_after_pnp',name:'Step 3 — ITA after PNP nomination (clients we did the PNP for only)',incl:INCL_FULLREP,refusalLab:'Previous PR refusal?',
        note:'Bundle pricing. If we did not do the PNP, Step 2 fees apply.',
        tiers:[T('Single',1500,2000),T('Family of 2',2000,2500),T('Family of 3',2500,3000),T('Family of 4',3000,3500),T('Family of 5',3500,4000),T('Family of 6',4000,4500)]},
    ],
    intake:CX_PR, post:POST_PR,
  },
  pr_ss:{
    name:'PR — Sponsorship (Spousal & PGP)', includesIRCC:false, adults:true,
    catNote:'Does NOT include IRCC processing fees.',
    streams:[
      {id:'spousal',name:'Spousal Sponsorship',incl:INCL_FULLREP,
        tiers:[T('Spousal sponsorship',4000,4500)],
        extras:[
          {id:'ss_child',label:'Additional applicant (e.g. child)',fee:500,unit:'child',discountable:true},
          {id:'ss_aor',label:'Visiting Visa / Work Permit after AOR (per service)',fee:1300,unit:'service',discountable:false,noDiscountNote:true},
        ]},
      {id:'spousal_cx',name:'Spousal Sponsorship — out of status or complex',incl:INCL_FULLREP,
        tiers:[T('Spousal sponsorship (out of status or complex)',5500,6000)],
        extras:[
          {id:'ss_child',label:'Additional applicant (e.g. child)',fee:500,unit:'child',discountable:true},
          {id:'ss_aor',label:'Visiting Visa / Work Permit after AOR (per service)',fee:1300,unit:'service',discountable:false,noDiscountNote:true},
        ]},
      {id:'pgp',name:'Parents & Grandparents',incl:INCL_FULLREP,
        tiers:[T('Parents and grandparents',4000,4500)]},
      {id:'other_sponsor',name:'Other sponsorship (family — orphaned, adopted, etc.)',incl:INCL_FULLREP,
        tiers:[T('Other family sponsorship',4000,4500)]},
    ],
    intake:CX_TEMP, post:POST_STD,
  },
  review:{
    name:'Review Service, PFL & Reconsideration', includesIRCC:false, adults:true, noDiscount:true,
    catNote:'No discount applies to these services. Does NOT include IRCC or provincial processing fees.',
    streams:[
      {id:'review_std',name:'Application Review — WP, SP, VV, EE & EE-PNP PR',incl:INCL_REVIEW,
        tiers:[T('Single',1250,1500),T('Couple or two applicants',1750,2000),T('Family of 3',2000,2250),T('Family of 4',2250,2500),T('Family of 5',2500,2750),T('Family of 6',2750,3000)]},
      {id:'review_pnp',name:'Application Review — PNP to province, non-EE PNP, AIP, Caregiver, RCIP, Spousal, PGP',incl:INCL_REVIEW,
        tiers:[T('Single',1350,1600),T('Couple or two applicants',1850,2100),T('Family of 3',2100,2350),T('Family of 4',2350,2600),T('Family of 5',2600,2850),T('Family of 6',2850,3100)]},
      {id:'review_pgwp',name:'Application Review — PGWP',incl:INCL_REVIEW,
        tiers:[T('Single',850,1100),T('Couple or two applicants',1200,1450),T('Family of 3',1500,1750),T('Family of 4',1800,2050),T('Family of 5',2100,2350),T('Family of 6',2400,2650)]},
      {id:'profile_review',name:'Express Entry or PNP Profile Review (NSPNP not included)',incl:INCL_REVIEW,noRefusal:true,
        tiers:[T('Single',650),T('Couple',850)],
        extras:[{id:'addl_profile',label:'Additional profile (e.g. PNP EOI review, per applicant)',fee:250,unit:'profile',discountable:false}]},
      {id:'pfl_adr',name:'PFL / ADR Response',incl:INCL_RECON,noRefusal:true,noTier:true,flat:950,startingAt:true,
        note:'Starting at 950 CAD, plus 250 CAD per additional request or complexity.',
        extras:[{id:'pfl_addl',label:'Additional request or complexity',fee:250,unit:'',discountable:false}]},
      {id:'recon',name:'Reconsideration Request',incl:INCL_RECON,noRefusal:true,noTier:true,flat:2000,startingAt:true,
        note:'Starting at 2,000 CAD: 1,000 CAD to review (non-refundable) plus 1,000 CAD to proceed.'},
      {id:'emp_doc',name:'Employment Document Review',incl:INCL_REVIEW,noRefusal:true,noTier:true,flat:750,startingAt:true,
        note:'Starting at 750 CAD. 250 CAD per self-employment (max 3 employments); 100 CAD per additional employment.',
        extras:[
          {id:'emp_self',label:'Self-employment (max 3 employments)',fee:250,unit:'',discountable:false},
          {id:'emp_addl',label:'Additional employment',fee:100,unit:'',discountable:false},
        ]},
    ],
    intake:[], post:[],
  },
  pr_card:{
    name:'PR Card Renewal & PRTD', includesIRCC:false, adults:true,
    catNote:'Does NOT include IRCC processing fees.',
    streams:[
      {id:'pr_card',name:'PR Card Renewal',incl:INCL_FULLREP,noRefusal:true,
        tiers:[T('Single applicant',2000),T('Family of 2 (child)',2500),T('Family of 2 (couple)',2750),T('Family of 3',3000),T('Family of 4',3250),T('Family of 5',3500),T('Family of 6',3750)]},
      {id:'prtd',name:'PRTD (Permanent Resident Travel Document)',incl:INCL_FULLREP,noRefusal:true,
        tiers:[T('Single applicant',1500),T('Family of 2 (child)',2000),T('Family of 2 (couple)',2500),T('Family of 3',2750),T('Family of 4',3000),T('Family of 5',3250),T('Family of 6',3500)]},
    ],
    intake:CX_TEMP_NOREF, post:POST_STD,
  },
  citizenship:{
    name:'Citizenship', includesIRCC:true, adults:true,
    catNote:'Includes IRCC processing fees. Full representation is a paper-based application only.',
    streams:[
      {id:'cit_full',name:'Citizenship — Full Representation (paper based)',incl:INCL_FULLREP,noRefusal:true,
        tiers:[T('Single applicant',2000),T('Couple',3000)],
        extras:[{id:'cit_child',label:'Additional child',fee:250,unit:'child',discountable:true}]},
      {id:'cit_review',name:'Citizenship — Review Service',incl:INCL_REVIEW,noRefusal:true,
        tiers:[T('Single applicant',1000),T('Couple',1500)],
        extras:[{id:'cit_child',label:'Additional child',fee:125,unit:'child',discountable:true}]},
    ],
    intake:CX_CIT, post:POST_STD,
  },
};
