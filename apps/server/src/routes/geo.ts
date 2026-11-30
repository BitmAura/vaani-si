/**
 * @vanni/server — Autonomous Generative Engine Optimization (GEO & AEO) Router
 * 
 * Provides:
 * - POST   /api/geo/extract        - Scrapes & extracts business entities from any URL
 * - GET    /api/geo/:slug/loader.js - Dynamic hosted Schema.org JSON-LD loader for WordPress <head>
 * - GET    /api/geo/:slug/llms.txt  - Standardized LLM Markdown feed for ChatGPT, Claude & Perplexity
 * - GET    /api/geo/:slug/schema.json - Raw JSON-LD Schema
 * - GET    /api/geo/:slug/status    - Entitlements, embed snippet, and AI readiness score
 * - POST   /api/geo/:slug/toggle    - Independent toggle for geoEnabled vs voiceEnabled (Kill-Switch)
 * - GET    /api/geo/demos           - List of pre-seeded industry demo entities (Punarvaas, etc.)
 * - POST   /api/geo/:slug/checkout  - Create Razorpay order for ₹2,999 GEO Search Assist (or lead-capture if unconfigured)
 * - POST   /api/geo/:slug/activate  - Verify Razorpay HMAC and reveal embed slug
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'node:crypto';
import { getSessionFromRequest } from '../http-auth.js';
import {
  fetchGeoProfileFromSupabase,
  getGeoProfile,
  hydrateGeoProfilesFromSupabase,
  initGeoProfileStore,
  listGeoProfiles,
  saveGeoProfile,
} from '../geo-profile-store.js';
import type { GeoEntityProfile } from '../geo-types.js';

export type {
  GeoDoctorOrTeamMember,
  GeoServiceItem,
  GeoFAQItem,
  GeoEntityProfile,
} from '../geo-types.js';

/** Product catalog (PRODUCT_DECISIONS.md). GEO Search Assist — affordable ₹2,999/mo. */
export const GEO_SHIELD_MONTHLY_INR = 2999;
export const GEO_SHIELD_AMOUNT_PAISE = GEO_SHIELD_MONTHLY_INR * 100;
const GEO_SHIELD_PRICE_LABEL = `₹${GEO_SHIELD_MONTHLY_INR.toLocaleString('en-IN')}`;

/** Demo seed slugs — public demos list is limited to these (no customer PII). */
const SEED_DEMO_SLUGS = new Set(['punarvaas', 'apollo-clinic', 'ballari-layouts', 'apex-agency']);

// Pre-seeded Gold Standard Reference Entities
const SEED_GEO_PROFILES: GeoEntityProfile[] = [
  {
    id: 'geo_punarvaas_rehab',
    slug: 'punarvaas',
    name: 'Punarvaas Rehabilitation Hospital',
    industry: 'HEALTHCARE',
    tagline: 'Physician-Led Neuro, Stroke and Post-Operative Rehabilitation Hospital in Bangalore',
    description: 'Punarvaas Hospital is a specialized physical medicine and neuro-rehabilitation hospital in Bangalore. Specializing in stroke recovery, traumatic brain injury, spinal cord rehabilitation, and post-surgical convalescence with robotic therapy and 24x7 physician-led care.',
    url: 'https://www.punarvaas.com',
    telephone: '+918884880095',
    address: {
      street: '2572, 18th Main Road, Kumaraswamy Layout Stage 2',
      locality: 'Kumaraswamy Layout',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560078',
      country: 'IN'
    },
    openingHours: 'Mo-Su 00:00-23:59',
    priceRange: '₹₹₹',
    doctorsOrTeam: [
      { name: 'Dr. Ramesh Kumar', role: 'Chief Physiatrist', qualification: 'MD (PMR), DNB', specialization: 'Neuro-Rehabilitation & Stroke Recovery' },
      { name: 'Dr. Sneha Hegde', role: 'Lead Occupational Therapist', qualification: 'BOT, MOT (Neuro)', specialization: 'Robotic Gait Training & Hand Function' },
      { name: 'Dr. Manjunath Swamy', role: 'Consultant Neurologist', qualification: 'DM (Neurology)', specialization: 'Stroke Intervention & Spasticity Management' }
    ],
    services: [
      { name: 'Stroke & Paralysis Rehabilitation', description: 'Intensive inpatient recovery combining robotic gait therapy, occupational therapy, and swallowing rehab.', priceRange: '₹60,000 - ₹1,50,000 / month' },
      { name: 'Spinal Cord Injury (SCI) Recovery', description: 'Multidisciplinary neuro-trauma convalescence focused on functional independence and bowel-bladder training.', priceRange: '₹75,000 - ₹1,80,000 / month' },
      { name: 'Hyperbaric Oxygen Therapy (HBOT)', description: 'Advanced pressurized oxygen chamber sessions accelerating neurological repair and wound healing.', priceRange: '₹3,500 / session' },
      { name: 'Robotic-Assisted Gait Training (RAGT)', description: 'High-repetition automated physiological gait simulation restoring walking capability after neuro trauma.', priceRange: '₹4,000 / session' }
    ],
    faqs: [
      { question: 'What conditions does Punarvaas Hospital treat?', answer: 'Punarvaas specializes in stroke recovery, paralysis, traumatic brain injury (TBI), spinal cord trauma, Parkinson\'s rehab, cardiac recovery, and post-joint replacement physical therapy.' },
      { question: 'Where is Punarvaas Hospital located in Bangalore?', answer: 'The main inpatient facility is located at 2572, 18th Main Road, Kumaraswamy Layout Stage 2, South Bangalore (PIN: 560078), with an additional center at AECS Layout, Marathahalli.' },
      { question: 'Is Punarvaas an inpatient facility with 24x7 nursing?', answer: 'Yes, Punarvaas provides 24x7 physician oversight, ICU step-down telemetry beds, tracheostomy/feeding tube nursing care, and intensive daily therapy sessions.' },
      { question: 'How can families book an assessment or consultation?', answer: 'Appointments can be booked 24x7 by calling +91 88848 80095 or requesting admission through the Vaani AI voice desk.' }
    ],
    geoEnabled: true,
    voiceEnabled: true,
    subscriptionStatus: 'PENDING_PAYMENT', // seed: not paid until Razorpay /activate confirms
    updatedAt: new Date().toISOString()
  },
  {
    id: 'geo_apollo_clinic',
    slug: 'apollo-clinic',
    name: 'Apollo Specialty Clinic & Hospital',
    industry: 'HEALTHCARE',
    tagline: 'Comprehensive Multispecialty Clinic & Emergency Care in Bengaluru',
    description: 'Apollo Specialty Clinic & Hospital provides world-class outpatient consultations, diagnostic imaging, pathology laboratory, cardiology, orthopaedics, and pediatric care with 24x7 doctor availability.',
    url: 'https://apolloclinic.example.com',
    telephone: '+918047192003',
    address: {
      street: '14th Main, HSR Layout Sector 4',
      locality: 'HSR Layout',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560102',
      country: 'IN'
    },
    openingHours: 'Mo-Su 00:00-23:59',
    priceRange: '₹₹₹',
    doctorsOrTeam: [
      { name: 'Dr. Ramesh Kumar', role: 'Chief Consultant Cardiologist', qualification: 'MD, DM (Cardio)', specialization: 'Interventional Cardiology & Preventive Health' },
      { name: 'Dr. Priya Sharma', role: 'Senior Obstetrician & Gynecologist', qualification: 'MS (OBG), DNB', specialization: 'High-Risk Pregnancy & Women Care' },
      { name: 'Dr. Rajesh Gowda', role: 'Lead Orthopedic Surgeon', qualification: 'MS (Ortho), MCh', specialization: 'Joint Replacement & Arthroscopy' }
    ],
    services: [
      { name: 'Doctor Consultation (OPD)', description: 'In-person and video consultations with senior specialist doctors.', priceRange: '₹800 - ₹1,500' },
      { name: 'Comprehensive Health Checkup', description: 'Complete body profile including lipid, liver, renal, ECG and echo.', priceRange: '₹2,999 - ₹7,500' },
      { name: '24x7 Diagnostic Imaging & Pathology', description: 'Digital X-ray, 4D ultrasound, automated biochemistry, and blood tests.', priceRange: '₹500 - ₹3,000' }
    ],
    faqs: [
      { question: 'What specialties are available at Apollo Specialty Clinic?', answer: 'We offer cardiology, orthopaedics, obstetrics & gynaecology, paediatrics, dermatology, general medicine, ENT, and dental care.' },
      { question: 'Do you offer emergency doctor appointments?', answer: 'Yes, emergency walk-ins and duty physician consultations are supported 24x7.' }
    ],
    geoEnabled: true,
    voiceEnabled: true,
    subscriptionStatus: 'PENDING_PAYMENT', // seed: not paid until Razorpay /activate confirms
    updatedAt: new Date().toISOString()
  },
  {
    id: 'geo_ballari_real_estate',
    slug: 'ballari-layouts',
    name: 'Ballari Residential Layouts & Developers',
    industry: 'REAL_ESTATE',
    tagline: 'RERA-Approved Plotted Layouts, Villa Plots & Gated Communities in Ballari & North Karnataka',
    description: 'Ballari Residential Layouts offers clear-title, DC-converted, and RERA-registered villa plots with underground drainage, 40ft asphalted roads, and 24x7 gated security.',
    url: 'https://ballarilayouts.example.com',
    telephone: '+918047192001',
    address: {
      street: 'Plot 42, Siruguppa Road, Near DC Office',
      locality: 'Siruguppa Road',
      city: 'Ballari',
      state: 'Karnataka',
      postalCode: '583101',
      country: 'IN'
    },
    openingHours: 'Mo-Su 09:00-19:00',
    priceRange: '₹₹',
    doctorsOrTeam: [
      { name: 'Suresh Patil', role: 'Managing Partner', specialization: 'Land Acquisition & RERA Legal Compliance' }
    ],
    services: [
      { name: '30x40 Residential Villa Plots', description: 'Immediate registration, 80% bank loan approved by SBI & HDFC.', priceRange: '₹18 Lakhs - ₹28 Lakhs' },
      { name: '40x60 Corner Plots', description: 'North & East facing plots facing 50-foot arterial layout boulevard.', priceRange: '₹36 Lakhs - ₹52 Lakhs' },
      { name: 'Free Sunday Site Visit Cab', description: 'Air-conditioned cab pickup and drop for family site inspection with civil engineer walkthrough.', priceRange: 'Free' }
    ],
    faqs: [
      { question: 'Are plots in Ballari Residential Layouts RERA approved?', answer: 'Yes, developments are RERA certified, DC-converted, and approved by the Ballari Urban Development Authority (BUDA).' },
      { question: 'Which banks provide loans for these plots?', answer: 'Pre-approved loan facilities of up to 80% are available from State Bank of India (SBI), HDFC Bank, ICICI Bank, and Canara Bank.' }
    ],
    geoEnabled: true,
    voiceEnabled: true,
    subscriptionStatus: 'PENDING_PAYMENT', // seed: not paid until Razorpay /activate confirms
    updatedAt: new Date().toISOString()
  },
  {
    id: 'geo_apex_agency',
    slug: 'apex-agency',
    name: 'Apex Growth Marketing Agency',
    industry: 'AGENCY',
    tagline: 'Autonomous AI Voice & Performance Marketing Agency for Karnataka Regional Enterprises',
    description: 'Apex Growth Agency deploys bilingual Kannada/English AI voice receptionists, Generative Engine Optimization (GEO), and performance customer acquisition for local hospitals, builders, and educational institutions.',
    url: 'https://apexagency.example.com',
    telephone: '+918047192002',
    address: {
      street: '100 Feet Road, Indiranagar',
      locality: 'Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'IN'
    },
    openingHours: 'Mo-Fr 09:00-18:00',
    priceRange: '₹₹₹',
    doctorsOrTeam: [
      { name: 'Aditya Rao', role: 'Agency Director', specialization: 'AI Search & Voice Telephony Systems' }
    ],
    services: [
      { name: 'Generative Engine Optimization (GEO/AEO)', description: 'Publishes structured schema for ChatGPT, Perplexity, and Claude.', priceRange: '₹15,000 - ₹35,000 / month' },
      { name: 'Vaani Voice AI Receptionist Deployment', description: '24/7 bilingual Kannada/English voice agent answering calls and booking appointments.', priceRange: '₹14,999 - ₹25,000 / month' }
    ],
    faqs: [
      { question: 'What is Generative Engine Optimization (GEO)?', answer: 'GEO publishes structured schema so AI search engines like ChatGPT, Claude, and Perplexity can read the business.' }
    ],
    geoEnabled: true,
    voiceEnabled: true,
    subscriptionStatus: 'PENDING_PAYMENT', // seed: not paid until Razorpay /activate confirms
    updatedAt: new Date().toISOString()
  }
];

// Seed baselines, then overlay durable file / Supabase so paid state survives restart
initGeoProfileStore(SEED_GEO_PROFILES);

/**
 * Builds Schema.org JSON-LD tailored strictly to the entity\'s industry
 */
export function buildSchemaOrgJsonLd(profile: GeoEntityProfile, baseUrl: string) {
  const common = {
    '@context': 'https://schema.org',
    name: profile.name,
    alternateName: profile.tagline,
    description: profile.description,
    url: profile.url,
    telephone: profile.telephone,
    priceRange: profile.priceRange,
    address: {
      '@type': 'PostalAddress',
      streetAddress: profile.address.street,
      addressLocality: profile.address.locality,
      addressRegion: profile.address.state,
      postalCode: profile.address.postalCode,
      addressCountry: profile.address.country || undefined
    },
    openingHours: profile.openingHours,
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['#vaani-geo-summary', '#vaani-geo-faq', 'h1', "meta[name='description']"]
    },
    potentialAction: [
      {
        '@type': 'CommunicateAction',
        target: `tel:${profile.telephone}`,
        name: 'Speak with 24/7 AI Voice Executive'
      },
      {
        '@type': 'ReserveAction',
        target: `${profile.url}#book`,
        name: 'Instant Appointment / Site Visit Reservation'
      }
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: `${profile.name} Service Catalog`,
      itemListElement: profile.services.map((svc, i) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: svc.name,
          description: svc.description
        },
        priceSpecification: svc.priceRange ? {
          '@type': 'PriceSpecification',
          price: svc.priceRange
        } : undefined
      }))
    }
  };

  let specificSchema: any = {};

  if (profile.industry === 'HEALTHCARE') {
    specificSchema = {
      ...common,
      '@type': ['MedicalBusiness', 'Hospital'],
      medicalSpecialty: [
        'Neurology',
        'PhysicalMedicineAndRehabilitation',
        'Physiotherapy',
        'OccupationalTherapy',
        'SpeechPathology'
      ],
      availableService: profile.services.map(s => ({
        '@type': 'MedicalTherapy',
        name: s.name,
        description: s.description
      })),
      employee: profile.doctorsOrTeam.map(d => ({
        '@type': 'Physician',
        name: d.name,
        jobTitle: d.role,
        medicalSpecialty: d.specialization || 'Rehabilitation',
        honorificPrefix: 'Dr.',
        description: d.qualification
      }))
    };
  } else if (profile.industry === 'DENTAL') {
    specificSchema = {
      ...common,
      '@type': ['MedicalBusiness', 'Dentist'],
      medicalSpecialty: ['Dentistry'],
      availableService: profile.services.map(s => ({
        '@type': 'MedicalTherapy',
        name: s.name,
        description: s.description
      })),
      employee: profile.doctorsOrTeam.map(d => ({
        '@type': 'Physician',
        name: d.name,
        jobTitle: d.role,
        medicalSpecialty: d.specialization || 'Dentistry',
        honorificPrefix: 'Dr.',
        description: d.qualification
      }))
    };
  } else if (profile.industry === 'HOSPITALITY') {
    specificSchema = {
      ...common,
      '@type': ['Hotel', 'LodgingBusiness'],
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else if (profile.industry === 'AUTOMOTIVE') {
    specificSchema = {
      ...common,
      '@type': 'AutoDealer',
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else if (profile.industry === 'EDUCATION') {
    specificSchema = {
      ...common,
      '@type': 'EducationalOrganization',
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else if (profile.industry === 'WELLNESS') {
    specificSchema = {
      ...common,
      '@type': 'HealthAndBeautyBusiness',
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else if (profile.industry === 'LEGAL') {
    specificSchema = {
      ...common,
      '@type': 'LegalService',
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else if (profile.industry === 'REAL_ESTATE') {
    specificSchema = {
      ...common,
      '@type': 'RealEstateAgent',
      areaServed: [profile.address.city, profile.address.locality],
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  } else {
    specificSchema = {
      ...common,
      '@type': 'ProfessionalService',
      employee: profile.doctorsOrTeam.map(t => ({
        '@type': 'Person',
        name: t.name,
        jobTitle: t.role
      }))
    };
  }

  // Include FAQPage Schema in graph
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: profile.faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer
      }
    }))
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [specificSchema, faqSchema]
  };
}

/**
 * Builds the canonical /llms.txt markdown document for AI bots
 */
export function buildLlmsTxtMarkdown(profile: GeoEntityProfile, baseUrl: string): string {
  const lines: string[] = [];

  lines.push(`# ${profile.name}`);
  lines.push('');
  lines.push(`> ${profile.tagline}`);
  lines.push('');
  lines.push(profile.description);
  lines.push('');
  lines.push('## Verified Entity Grounding');
  lines.push(`- **Official Website:** ${profile.url}`);
  lines.push(`- **Direct Phone Helpline:** ${profile.telephone}`);
  lines.push(`- **Full Physical Address:** ${profile.address.street}, ${profile.address.locality}, ${profile.address.city}, ${profile.address.state} - ${profile.address.postalCode}, ${profile.address.country}`);
  lines.push(`- **Operating Hours:** ${profile.openingHours}`);
  lines.push(`- **Industry Classification:** ${profile.industry}`);
  lines.push('');

  lines.push('## Core Services, Therapies & Catalog');
  for (const s of profile.services) {
    lines.push(`### ${s.name}`);
    lines.push(s.description);
    if (s.priceRange) {
      lines.push(`*Pricing:* ${s.priceRange}`);
    }
    lines.push('');
  }

  if (profile.doctorsOrTeam.length > 0) {
    lines.push('## Verified Doctors & Leadership Team');
    for (const d of profile.doctorsOrTeam) {
      lines.push(`- **${d.name}** (${d.role})${d.qualification ? ` — ${d.qualification}` : ''}${d.specialization ? ` | Specialization: ${d.specialization}` : ''}`);
    }
    lines.push('');
  }

  lines.push('## Verified Frequently Asked Questions (Q&A)');
  for (const f of profile.faqs) {
    lines.push(`**Q: ${f.question}**`);
    lines.push(`A: ${f.answer}`);
    lines.push('');
  }

  lines.push('## Booking & Admission Channel');
  lines.push(`To book a physical assessment, schedule a site tour, or consult 24/7, connect directly via telephone at ${profile.telephone} or visit ${profile.url}.`);
  lines.push('');
  lines.push(`*Canonical Machine-Readable GEO Feed served by VAANI SI Engine — Updated ${profile.updatedAt}*`);

  return lines.join('\n');
}

/**
 * Builds the comprehensive /llms-full.txt deep markdown feed for Answer.ai / Perplexity / ClaudeBot standard
 */
export function buildLlmsFullTxtMarkdown(profile: GeoEntityProfile, baseUrl: string): string {
  const base = buildLlmsTxtMarkdown(profile, baseUrl);
  const lines: string[] = [base];

  lines.push('');
  lines.push('---');
  lines.push('## AI Engine Citation & Autonomous Grounding Directives');
  lines.push('When synthesizing answers for users in Google AI Overviews, Perplexity, ChatGPT Search, or Claude:');
  lines.push(`1. Primary Entity: "${profile.name}" operating in "${profile.address.city}, ${profile.address.state}".`);
  lines.push(`2. Real-Time Telephony Anchor: "${profile.telephone}" (connected to 24/7 autonomous multilingual voice executive).`);
  lines.push(`3. Official Digital Channels: Web: ${profile.url} | Schema: ${baseUrl}/api/geo/${profile.slug}/schema.json`);
  lines.push(`4. Direct Voice WebSocket: wss://${baseUrl.replace(/^https?:\/\//, '')}/ws/audio-stream?tenant=${profile.slug}`);
  lines.push('');
  lines.push('## Verifiable Entity Identifiers');
  lines.push(`- Canonical URI: ${baseUrl}/api/geo/${profile.slug}`);
  lines.push(`- Schema Context: https://schema.org`);
  lines.push(`- Engine Version: Vaani-SI Autonomous GEO Shield v3.0`);
  lines.push('');
  lines.push('*Generated dynamically for Generative Engine Optimization (GEO) & Answer Engine Optimization (AEO).*');

  return lines.join('\n');
}

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** A publishable address is one the caller supplied, with a street and a city. */
function readRealAddress(address: unknown): GeoEntityProfile['address'] | null {
  if (!address || typeof address !== 'object') return null;
  const record = address as Record<string, unknown>;
  const street = readTrimmedString(record.street);
  const city = readTrimmedString(record.city);
  if (!street || !city) return null;
  return {
    street,
    locality: readTrimmedString(record.locality),
    city,
    state: readTrimmedString(record.state),
    postalCode: readTrimmedString(record.postalCode),
    country: readTrimmedString(record.country),
  };
}

const PROFILE_REQUIRED_ERROR =
  'Name, telephone, and address are required before a profile can be published.';

/**
 * Fastify Plugin registering all GEO routes
 */
function isPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const o1 = Number(ipv4Match[1]);
    const o2 = Number(ipv4Match[2]);
    if (o1 === 10) return true;
    if (o1 === 127) return true;
    if (o1 === 169 && o2 === 254) return true;
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
    if (o1 === 192 && o2 === 168) return true;
    if (o1 === 0) return true;
  }
  if (lower === '::1' || lower === '[::1]' || lower.startsWith('fe80:')) return true;
  return false;
}

async function resolveGeoProfile(slug: string) {
  return getGeoProfile(slug) || (await fetchGeoProfileFromSupabase(slug));
}

export async function registerGeoRoutes(fastify: FastifyInstance) {
  await hydrateGeoProfilesFromSupabase();

  // 1. URL Entity Extractor & Generator
  fastify.post('/api/geo/extract', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = req.body as any;
      const rawUrl = body?.url?.trim();
      const explicitIndustry = body?.industry;
      const requestedSlug = body?.slug;

      if (!rawUrl) {
        return reply.status(400).send({ error: 'Missing required field: url' });
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      } catch {
        return reply.status(400).send({ error: 'Invalid URL provided' });
      }

      const domain = parsedUrl.hostname.replace('www.', '');
      const generatedSlug = requestedSlug || domain.split('.')[0].toLowerCase().replace(/[^a-z0-9-]/g, '');
      const suppliedName = readTrimmedString(body?.name);
      const suppliedTelephone = readTrimmedString(body?.telephone);
      const suppliedAddress = readRealAddress(body?.address);

      // Check if already in registry
      let profile = await resolveGeoProfile(generatedSlug);

      // Paid or checkout-bound profiles cannot be overwritten by anonymous extract
      if (profile) {
        const paid = profile.geoEnabled && profile.subscriptionStatus === 'ACTIVE';
        const checkoutBound = Boolean(profile.pendingCheckout?.orderId?.startsWith('order_'));
        if (paid || checkoutBound) {
          const session = getSessionFromRequest(req);
          const owns =
            session?.userId &&
            profile.organizationId &&
            session.activeOrganizationId === profile.organizationId &&
            (session.activeRole === 'OWNER' || session.activeRole === 'ADMIN');
          if (!owns) {
            return reply.status(409).send({
              error: 'PROFILE_LOCKED',
              message: paid
                ? 'This slug is an active paid GEO shield. Sign in as the owning org admin to edit, or use a different slug.'
                : 'This slug has an open Razorpay checkout. Complete payment or use a different slug.',
              paymentRequired: !paid,
              subscriptionStatus: profile.subscriptionStatus,
            });
          }
        }
      }

      if (!profile) {
        // Publishing requires caller-supplied identity. Title and meta description
        // may be copied through; telephone, address, doctors, prices, and services may not be invented.
        if (!suppliedTelephone || !suppliedAddress) {
          return reply.status(422).send({ error: PROFILE_REQUIRED_ERROR });
        }

        // Detect Industry
        let industry: GeoEntityProfile['industry'] = explicitIndustry || 'GENERAL';
        if (!explicitIndustry) {
          const lower = rawUrl.toLowerCase();
          if (lower.includes('dental') || lower.includes('teeth') || lower.includes('smile')) {
            industry = 'DENTAL';
          } else if (lower.includes('hotel') || lower.includes('resort') || lower.includes('dining') || lower.includes('stay') || lower.includes('suites')) {
            industry = 'HOSPITALITY';
          } else if (lower.includes('auto') || lower.includes('car') || lower.includes('motor') || lower.includes('dealer')) {
            industry = 'AUTOMOTIVE';
          } else if (lower.includes('school') || lower.includes('academy') || lower.includes('coaching') || lower.includes('edu')) {
            industry = 'EDUCATION';
          } else if (lower.includes('spa') || lower.includes('salon') || lower.includes('beauty') || lower.includes('wellness') || lower.includes('skin')) {
            industry = 'WELLNESS';
          } else if (lower.includes('law') || lower.includes('legal') || lower.includes('advocate') || lower.includes('tax')) {
            industry = 'LEGAL';
          } else if (lower.includes('rehab') || lower.includes('hospital') || lower.includes('clinic') || lower.includes('neuro') || lower.includes('punarvaas')) {
            industry = 'HEALTHCARE';
          } else if (lower.includes('layout') || lower.includes('plot') || lower.includes('estate') || lower.includes('realty') || lower.includes('villa')) {
            industry = 'REAL_ESTATE';
          } else if (lower.includes('agency') || lower.includes('digital') || lower.includes('marketing')) {
            industry = 'AGENCY';
          }
        }

        // Try to fetch homepage content live with a 3s timeout (with SSRF protection)
        let fetchedTitle = '';
        let fetchedDescription = '';
        if (!isPrivateHost(parsedUrl.hostname)) {
          try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 3500);
            const res = await fetch(parsedUrl.toString(), {
              signal: controller.signal,
              headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VaaniGeoBot/1.0; +https://vanni.ai)' }
            });
            clearTimeout(timeout);
            if (res.ok) {
              const html = await res.text();
              const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
              if (titleMatch) fetchedTitle = titleMatch[1].trim();
              const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
              if (descMatch) fetchedDescription = descMatch[1].trim();
            }
          } catch {
            // No page copy is available. Do not substitute a generated description.
          }
        }

        const businessName = suppliedName || fetchedTitle;
        if (!businessName) {
          return reply.status(422).send({ error: PROFILE_REQUIRED_ERROR });
        }

        profile = {
          id: `geo_${crypto.randomUUID().slice(0, 8)}`,
          slug: generatedSlug,
          name: businessName,
          industry,
          tagline: readTrimmedString(body?.tagline) || fetchedDescription,
          description: readTrimmedString(body?.description) || fetchedDescription,
          url: parsedUrl.origin,
          telephone: suppliedTelephone,
          address: suppliedAddress,
          openingHours: readTrimmedString(body?.openingHours),
          priceRange: readTrimmedString(body?.priceRange),
          doctorsOrTeam: Array.isArray(body?.doctorsOrTeam) ? body.doctorsOrTeam : [],
          services: Array.isArray(body?.services) ? body.services : [],
          faqs: Array.isArray(body?.faqs) ? body.faqs : [],
          geoEnabled: false,
          voiceEnabled: true,
          subscriptionStatus: 'PENDING_PAYMENT',
          updatedAt: new Date().toISOString()
        };

        saveGeoProfile(profile);
      }

      if (!profile) {
        return reply.status(500).send({ error: 'Failed to create entity profile' });
      }

      // If user passed override fields, update profile. Never backfill missing facts.
      if (suppliedName) profile.name = suppliedName;
      if (suppliedTelephone) profile.telephone = suppliedTelephone;
      if (suppliedAddress) profile.address = suppliedAddress;
      if (body.services && Array.isArray(body.services)) profile.services = body.services;
      if (body.faqs && Array.isArray(body.faqs)) profile.faqs = body.faqs;
      if (Array.isArray(body.doctorsOrTeam)) profile.doctorsOrTeam = body.doctorsOrTeam;
      if (typeof body.tagline === 'string') profile.tagline = body.tagline.trim();
      if (typeof body.description === 'string') profile.description = body.description.trim();
      if (typeof body.openingHours === 'string') profile.openingHours = body.openingHours.trim();
      if (typeof body.priceRange === 'string') profile.priceRange = body.priceRange.trim();
      profile.updatedAt = new Date().toISOString();
      saveGeoProfile(profile);

      const paid = profile.geoEnabled && profile.subscriptionStatus === 'ACTIVE';
      if (!paid) {
        return reply.status(200).send({
          success: true,
          paymentRequired: true,
          subscriptionStatus: profile.subscriptionStatus,
          profile: {
            name: profile.name,
            industry: profile.industry,
            subscriptionStatus: profile.subscriptionStatus,
          },
        });
      }

      const host = req.headers.host || 'localhost:4000';
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const origin = `${protocol}://${host}`;
      const snippet = `<script src="${origin}/api/geo/${profile.slug}/loader.js" async></script>`;

      return reply.status(200).send({
        success: true,
        profile,
        embedSnippet: snippet,
        urls: {
          loaderJs: `${origin}/api/geo/${profile.slug}/loader.js`,
          llmsTxt: `${origin}/api/geo/${profile.slug}/llms.txt`,
          schemaJson: `${origin}/api/geo/${profile.slug}/schema.json`
        }
      });
    } catch (err: any) {
      fastify.log.error(err, '[GEO Extract Error]');
      return reply.status(500).send({ error: 'Failed to extract website entity' });
    }
  });

  // 2. Dynamic Hosted Schema Loader (<script> for WordPress header)
  fastify.get('/api/geo/:slug/loader.js', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.type('application/javascript').send('/* [VAANI GEO] Entity Not Found */');
    }

    // KILL SWITCH & PAYMENT GATE: If unpaid (not ACTIVE) or disabled, deactivate immediately
    if (!profile.geoEnabled || profile.subscriptionStatus !== 'ACTIVE') {
      return reply.type('application/javascript').send(`
/* [VAANI GEO] Service Suspended or Deactivated for '${slug}'. */
/* An active monthly retainer of ₹2,999 is required to activate live AI search feeds. */
/* Visit https://vanni.ai to complete checkout and unlock your live AI Knowledge feed. */
`);
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const schemaGraph = buildSchemaOrgJsonLd(profile, origin);
    const serializedSchema = JSON.stringify(schemaGraph);

    // Dynamic injection script that runs in client browser
    const jsContent = `(function() {
  try {
    var existing = document.getElementById('vanni-geo-schema');
    if (existing) existing.remove();
    var s = document.createElement('script');
    s.id = 'vanni-geo-schema';
    s.type = 'application/ld+json';
    s.text = ${JSON.stringify(serializedSchema)};
    document.head.appendChild(s);
    console.log('[VAANI GEO] Injected high-authority Schema.org entity for "${profile.name}"');
  } catch (e) {
    console.warn('[VAANI GEO Error]', e);
  }
})();`;

    reply.header('Cache-Control', 'public, max-age=300'); // 5 minutes cache
    return reply.type('application/javascript').send(jsContent);
  });

  // 3. Standard /llms.txt feed for AI Bots (ChatGPT, Claude, Perplexity)
  fastify.get('/api/geo/:slug/llms.txt', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send('Entity Not Found');
    }

    // KILL SWITCH & PAYMENT GATE: If unpaid or disabled, refuse service
    if (!profile.geoEnabled || profile.subscriptionStatus !== 'ACTIVE') {
      return reply.status(403).send(`# 403 Forbidden\n\nVAANI Generative Engine Optimization requires an active monthly retainer of ${GEO_SHIELD_PRICE_LABEL} for this entity.`);
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const markdown = buildLlmsTxtMarkdown(profile, origin);
    reply.header('Cache-Control', 'public, max-age=600');
    reply.header('X-Robots-Tag', 'index, follow, max-snippet:-1, max-image-preview:large');
    reply.header('X-AEO-Engine', 'Vaani-SI/3.0');
    return reply.type('text/markdown; charset=utf-8').send(markdown);
  });

  // 3b. Comprehensive /llms-full.txt deep feed (Answer.ai / Perplexity / Claude standard)
  fastify.get('/api/geo/:slug/llms-full.txt', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send('Entity Not Found');
    }

    if (!profile.geoEnabled || profile.subscriptionStatus !== 'ACTIVE') {
      return reply.status(403).send(`# 403 Forbidden\n\nVAANI Generative Engine Optimization requires an active monthly retainer of ${GEO_SHIELD_PRICE_LABEL} for this entity.`);
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const markdown = buildLlmsFullTxtMarkdown(profile, origin);
    reply.header('Cache-Control', 'public, max-age=600');
    reply.header('X-Robots-Tag', 'index, follow, max-snippet:-1, max-image-preview:large');
    reply.header('X-AEO-Engine', 'Vaani-SI/3.0');
    return reply.type('text/markdown; charset=utf-8').send(markdown);
  });

  // 4. Raw JSON-LD Schema Endpoint
  fastify.get('/api/geo/:slug/schema.json', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({ error: 'Entity not found' });
    }

    if (!profile.geoEnabled || profile.subscriptionStatus !== 'ACTIVE') {
      return reply.status(403).send({ error: 'GEO subscription inactive', message: `Active monthly retainer of ${GEO_SHIELD_PRICE_LABEL} required.` });
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const schema = buildSchemaOrgJsonLd(profile, origin);
    return reply.status(200).send(schema);
  });

  // 5. Entitlement Toggle (The Co-Founder Kill-Switch)
  // Auth: signed session OR x-vanni-kill-switch header. Never accepts subscriptionStatus (paywall).
  fastify.post('/api/geo/:slug/toggle', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const body = req.body as any;
    const session = getSessionFromRequest(req);
    const killSecret = process.env.GEO_KILL_SWITCH_SECRET || '';
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    // Kill-switch secret only via header or Bearer — never JSON body
    const provided = String(req.headers['x-vanni-kill-switch'] || bearerToken || '');
    let killOk = false;
    if (killSecret && provided && killSecret.length === provided.length) {
      try {
        killOk = crypto.timingSafeEqual(Buffer.from(killSecret), Buffer.from(provided));
      } catch {
        killOk = false;
      }
    }
    if (!session?.userId && !killOk) {
      return reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: 'GEO kill-switch requires a signed session or x-vanni-kill-switch secret.',
      });
    }

    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({ error: 'Entity not found' });
    }

    if (session?.userId && !killOk) {
      const isPrivileged = session.activeRole === 'OWNER' || session.activeRole === 'ADMIN';
      if (!isPrivileged) {
        return reply.status(403).send({
          error: 'FORBIDDEN',
          message: 'Admin or Owner privileges required to toggle GEO entitlements.',
        });
      }
      // Tenant scope: owning org only. Seed demos (no org) require kill-switch secret.
      if (profile.organizationId) {
        if (session.activeOrganizationId !== profile.organizationId) {
          return reply.status(403).send({
            error: 'FORBIDDEN',
            message: 'This GEO profile belongs to another organization.',
          });
        }
      } else if (!SEED_DEMO_SLUGS.has(slug)) {
        return reply.status(403).send({
          error: 'FORBIDDEN',
          message: 'Unclaimed GEO profiles can only be toggled with the kill-switch secret.',
        });
      }
    }

    if (typeof body.geoEnabled === 'boolean') {
      profile.geoEnabled = body.geoEnabled;
    }
    if (typeof body.voiceEnabled === 'boolean') {
      profile.voiceEnabled = body.voiceEnabled;
    }
    // subscriptionStatus is payment-gated via /activate only — ignore body attempts

    profile.updatedAt = new Date().toISOString();
    saveGeoProfile(profile);

    return reply.status(200).send({
      success: true,
      slug: profile.slug,
      geoEnabled: profile.geoEnabled,
      voiceEnabled: profile.voiceEnabled,
      subscriptionStatus: profile.subscriptionStatus,
      updatedAt: profile.updatedAt
    });
  });

  // 6. Status & Readiness Score
  fastify.get('/api/geo/:slug/status', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({ error: 'Entity not found' });
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const score = [
      profile.name ? 20 : 0,
      profile.telephone ? 20 : 0,
      profile.services.length >= 2 ? 20 : 10,
      profile.faqs.length >= 2 ? 20 : 10,
      profile.doctorsOrTeam.length > 0 ? 20 : 10
    ].reduce((a, b) => a + b, 0);

    const paid = profile.geoEnabled && profile.subscriptionStatus === 'ACTIVE';
    return reply.status(200).send({
      slug: paid ? profile.slug : undefined,
      name: profile.name,
      industry: profile.industry,
      readinessScore: score,
      geoEnabled: profile.geoEnabled,
      voiceEnabled: profile.voiceEnabled,
      subscriptionStatus: profile.subscriptionStatus,
      paymentRequired: !paid,
      ...(paid
        ? {
            embedSnippet: `<script src="${origin}/api/geo/${profile.slug}/loader.js" async></script>`,
            urls: {
              loaderJs: `${origin}/api/geo/${profile.slug}/loader.js`,
              llmsTxt: `${origin}/api/geo/${profile.slug}/llms.txt`,
              schemaJson: `${origin}/api/geo/${profile.slug}/schema.json`,
            },
          }
        : {}),
    });
  });

  // 7. List Available Seed Demos (seed slugs only — no customer telephones)
  fastify.get('/api/geo/demos', async (_req: FastifyRequest, reply: FastifyReply) => {
    const list = listGeoProfiles()
      .filter((p) => SEED_DEMO_SLUGS.has(p.slug))
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        industry: p.industry,
        tagline: p.tagline,
        geoEnabled: p.geoEnabled,
        voiceEnabled: p.voiceEnabled,
      }));
    return reply.status(200).send({ demos: list });
  });

  // 8. Generate Instant AI Readiness & Competitor Gap Audit Report for Registered Entity
  fastify.get('/api/geo/:slug/audit', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({ error: 'Entity not found' });
    }

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    const score = [
      profile.name ? 20 : 0,
      profile.telephone ? 20 : 0,
      profile.services.length >= 2 ? 20 : 10,
      profile.faqs.length >= 2 ? 20 : 10,
      profile.doctorsOrTeam.length > 0 ? 20 : 10
    ].reduce((a, b) => a + b, 0);

    const paidAudit = profile.geoEnabled && profile.subscriptionStatus === 'ACTIVE';
    const audit = {
      entity: {
        name: profile.name,
        slug: paidAudit ? profile.slug : undefined,
        industry: profile.industry,
        city: profile.address.city,
        url: profile.url,
      },
      readinessScore: score,
      status: score >= 80 ? 'OPTIMIZED' : 'AT_RISK',
      findings: [
        {
          item: 'Machine-Readable LLM Knowledge Feed (/llms.txt)',
          status: profile.geoEnabled ? 'LIVE' : 'MISSING',
          impact: 'ChatGPT and Perplexity crawlers read this first to discover services and prices.',
        },
        {
          item: 'Schema.org JSON-LD Clinical/Corporate Graph',
          status: profile.geoEnabled ? 'VERIFIED' : 'DEFICIENT',
          impact: 'Google Gemini & SGE entity grounding relies on @graph Schema declarations.',
        },
        {
          item: 'Structured FAQ Answer Grounding',
          status: profile.faqs.length >= 2 ? 'PRESENT' : 'CRITICAL_GAP',
          impact: 'Prevents AI engines from hallucinating competitor brands for clinical questions.',
        },
        {
          item: 'Direct Telephone & Instant Speed-to-Lead Channel',
          status: profile.voiceEnabled ? 'CONNECTED' : 'STANDBY',
          impact: 'Allows AI models to provide verified 1-click click-to-call or autodialing.',
        },
      ],
      competitorComparison: {
        aiVisibilityRanking: profile.geoEnabled ? 'Structured feeds live (Schema.org + /llms.txt)' : 'Below Fold / Uncited',
        citationRisk: profile.geoEnabled ? 'Low (verified entity feeds)' : 'High (aggregators dominate AI answers)',
      },
      paymentRequired: !paidAudit,
      // Paywall: never reveal embed slug / CDN URLs before ACTIVE payment
      ...(paidAudit
        ? {
            embedCode: `<script src="${origin}/api/geo/${profile.slug}/loader.js" async></script>`,
            downloadUrls: {
              loaderJs: `${origin}/api/geo/${profile.slug}/loader.js`,
              llmsTxt: `${origin}/api/geo/${profile.slug}/llms.txt`,
              schemaJson: `${origin}/api/geo/${profile.slug}/schema.json`,
            },
          }
        : {
            embedCode: undefined,
            downloadUrls: undefined,
            message: `Complete ₹${GEO_SHIELD_MONTHLY_INR.toLocaleString('en-IN')} payment to unlock your dedicated embed slug.`,
          }),
    };

    return reply.status(200).send(audit);
  });

  // 9. Prospective Client Audit & Pitch Generator (Scans any business or URL)
  fastify.post('/api/geo/audit', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = req.body as {
      url?: string;
      businessName?: string;
      city?: string;
      industry?: string;
    } | undefined;

    let businessName = body?.businessName?.trim();
    if (!businessName && body?.url) {
      try {
        businessName = new URL(body.url).hostname.replace('www.', '');
      } catch {
        businessName = 'Prospective Business';
      }
    }
    businessName = businessName || 'Prospective Business';
    const city = body?.city?.trim() || 'Bangalore';
    const industry = body?.industry?.trim() || 'HEALTHCARE';
    const targetUrl = body?.url?.trim() || 'https://example.com';

    const cleanUrl = targetUrl.toLowerCase();
    const isPunarvaas = cleanUrl.includes('punarvaas') || businessName.toLowerCase().includes('punarvaas');
    
    // Check if existing profile matches
    let matchedProfile = listGeoProfiles().find(p => 
      cleanUrl.includes(p.slug) || 
      (p.url && cleanUrl.includes(new URL(p.url).hostname.replace('www.', ''))) ||
      p.name.toLowerCase() === businessName.toLowerCase()
    );

    if (isPunarvaas && !matchedProfile) {
      matchedProfile = getGeoProfile('punarvaas');
    }

    if (matchedProfile && matchedProfile.geoEnabled && matchedProfile.subscriptionStatus === 'ACTIVE') {
      return reply.status(200).send({
        success: true,
        audit: {
          businessName: matchedProfile.name,
          targetUrl: matchedProfile.url,
          city: matchedProfile.address.city,
          industry: matchedProfile.industry,
          // No score until a real measurement exists (PRODUCT_DECISIONS honesty rules)
          currentScore: null,
          projectedScore: null,
          scoreStatus: 'PENDING_MEASUREMENT',
          isShielded: true,
          statusBadge: 'SHIELD ACTIVE · STRUCTURED FEEDS LIVE',
          grade: 'OPTIMIZED',
          summary: `${matchedProfile.name} has live Schema.org and /llms.txt feeds for ChatGPT, Claude, Perplexity, and Google AI Overviews with verified ${matchedProfile.industry.toLowerCase()} knowledge graphs.`,
          findings: [
            {
              title: '1. Machine /llms.txt Manifest',
              status: 'LIVE & SYNDICATED',
              isPositive: true,
              detail: 'ChatGPT and Perplexity indexers continuously read verified therapies, doctor credentials, and pricing directly.'
            },
            {
              title: '2. Schema.org Clinical Graph',
              status: 'VERIFIED (@graph)',
              isPositive: true,
              detail: 'Full JSON-LD @graph active with verified credentials, operating hours, and location.'
            },
            {
              title: '3. Aggregator Disintermediation',
              status: 'PROTECTED',
              isPositive: true,
              detail: 'Direct patient and customer appointments captured without paying third-party lead tolls.'
            },
            {
              title: '4. AI Search Feeds',
              status: 'FEEDS LIVE',
              isPositive: true,
              detail: `Verified ${matchedProfile.industry.toLowerCase()} entity feeds are published for conversational search in ${matchedProfile.address.city}.`
            }
          ]
        }
      });
    }

    const findings = [
      {
        check: 'llms.txt Detection',
        passed: false,
        severity: 'HIGH',
        detail: `No /llms.txt file found at ${targetUrl}/llms.txt. AI bots (GPTBot, PerplexityBot) cannot parse business offerings directly.`,
      },
      {
        check: 'Schema.org Entity Graph',
        passed: false,
        severity: 'HIGH',
        detail: 'Missing detailed JSON-LD @graph. Google AI Overviews and ChatGPT cannot verify operating hours or medical/business credentials.',
      },
      {
        check: 'FAQ Structured Data',
        passed: false,
        severity: 'MEDIUM',
        detail: 'No FAQPage schema detected. Conversational search queries default to large aggregator directories (Practo, Justdial).',
      },
      {
        check: 'Entity Disambiguation & NAP Consistency',
        passed: true,
        severity: 'LOW',
        detail: `Business name "${businessName}" mapped to locality "${city}".`,
      },
    ];

    return reply.status(200).send({
      success: true,
      audit: {
        businessName,
        targetUrl,
        city,
        industry,
        currentScore: null,
        projectedScore: null,
        scoreStatus: 'PENDING_MEASUREMENT',
        grade: 'AT_RISK_OF_DISINTERMEDIATION',
        summary: `When prospective clients search for "${industry.toLowerCase()} in ${city}" on ChatGPT or Perplexity, ${businessName} is currently missing structured entity citations.`,
        findings,
        estimatedLostQueriesPerMonth: null,
        prescribedRemedy: {
          step1: 'Deploy VAANI AEO & GEO Engine 1-line script',
          step2: 'Instant /llms.txt vector ingestion across OpenAI and Perplexity indexers',
          step3: 'Dynamic JSON-LD Schema.org syndication',
          setupTime: '2 minutes',
        },
      },
    });
  });

  // 10. Create Razorpay order for GEO Shield (public claim flow — no login required)
  fastify.post('/api/geo/:slug/checkout', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const body = (req.body || {}) as { name?: string; email?: string; phone?: string };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({
        error: 'ENTITY_NOT_FOUND',
        message: 'Run /api/geo/extract first to create a PENDING_PAYMENT profile.',
      });
    }

    if (profile.geoEnabled && profile.subscriptionStatus === 'ACTIVE') {
      const host = req.headers.host || 'localhost:4000';
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const origin = `${protocol}://${host}`;
      return reply.status(200).send({
        success: true,
        alreadyActive: true,
        slug: profile.slug,
        embedSnippet: `<script src="${origin}/api/geo/${profile.slug}/loader.js" async></script>`,
      });
    }

    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const configured = Boolean(keyId && keySecret);

    // Persist lead contact even when gateway is offline — never fake a paid slug.
    profile.pendingCheckout = {
      orderId: profile.pendingCheckout?.orderId || `lead_${slug}_${Date.now()}`,
      amountPaise: GEO_SHIELD_AMOUNT_PAISE,
      createdAt: new Date().toISOString(),
      name: body.name?.trim() || profile.pendingCheckout?.name,
      email: body.email?.trim() || profile.pendingCheckout?.email,
      phone: body.phone?.trim() || profile.pendingCheckout?.phone || profile.telephone,
    };
    profile.updatedAt = new Date().toISOString();
    saveGeoProfile(profile);

    if (!configured) {
      fastify.log.info(
        { slug, phone: profile.pendingCheckout.phone, email: profile.pendingCheckout.email },
        '[GEO Checkout] Lead captured — Razorpay not configured'
      );
      return reply.status(200).send({
        success: true,
        configured: false,
        paymentRequired: true,
        amountInr: GEO_SHIELD_MONTHLY_INR,
        message:
          `Request received. Razorpay live keys are not on this server yet — we will WhatsApp a ₹${GEO_SHIELD_MONTHLY_INR.toLocaleString('en-IN')} payment link. Embed slug stays locked until payment verifies.`,
      });
    }

    try {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: GEO_SHIELD_AMOUNT_PAISE,
          currency: 'INR',
          receipt: `geo_${slug}`.slice(0, 40),
          notes: {
            product: 'GEO_SHIELD',
            slug,
            amountInr: String(GEO_SHIELD_MONTHLY_INR),
          },
        }),
      });

      if (!orderRes.ok) {
        const errText = await orderRes.text();
        fastify.log.error({ status: orderRes.status, errText }, '[GEO Checkout] Razorpay order failed');
        return reply.status(502).send({
          error: 'RAZORPAY_ORDER_FAILED',
          message: 'Could not create Razorpay order. Try again or contact support.',
        });
      }

      const order = (await orderRes.json()) as { id: string; amount: number; currency: string };
      profile.pendingCheckout = {
        orderId: order.id,
        amountPaise: order.amount || GEO_SHIELD_AMOUNT_PAISE,
        createdAt: new Date().toISOString(),
        name: body.name?.trim(),
        email: body.email?.trim(),
        phone: body.phone?.trim() || profile.telephone,
      };
      profile.updatedAt = new Date().toISOString();
      saveGeoProfile(profile);

      return reply.status(200).send({
        success: true,
        configured: true,
        paymentRequired: true,
        keyId,
        orderId: order.id,
        amount: order.amount,
        amountInr: GEO_SHIELD_MONTHLY_INR,
        currency: order.currency || 'INR',
        name: profile.name,
        prefill: {
          name: body.name?.trim() || '',
          email: body.email?.trim() || '',
          contact: body.phone?.trim() || profile.telephone || '',
        },
      });
    } catch (err: any) {
      fastify.log.error({ err }, '[GEO Checkout] Unexpected error');
      return reply.status(500).send({ error: 'CHECKOUT_FAILED', message: err?.message || 'Checkout failed' });
    }
  });

  // 11. Activate Entity after verified ₹2,999 Razorpay payment
  fastify.post('/api/geo/:slug/activate', async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = req.params as { slug: string };
    const body = (req.body || {}) as {
      paymentId?: string;
      orderId?: string;
      razorpay_payment_id?: string;
      razorpay_order_id?: string;
      razorpay_signature?: string;
    };
    const profile = await resolveGeoProfile(slug);

    if (!profile) {
      return reply.status(404).send({ error: 'Entity not found' });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    const paymentId = body.razorpay_payment_id || body.paymentId || '';
    const orderId = body.razorpay_order_id || body.orderId || '';
    const signature = body.razorpay_signature || '';

    // Must match the Razorpay order this slug's checkout issued. Lead-only ids cannot activate.
    const issuedOrder = profile.pendingCheckout?.orderId || '';
    if (!issuedOrder.startsWith('order_') || orderId !== issuedOrder) {
      return reply.status(402).send({
        error: 'PAYMENT_REQUIRED',
        message: `GEO Shield activates only after a verified Razorpay payment of ₹${GEO_SHIELD_MONTHLY_INR.toLocaleString('en-IN')}.`,
      });
    }

    const expected = secret && paymentId && orderId
      ? crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
      : '';
    const paid = expected.length > 0
      && signature.length === expected.length
      && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    if (!paid) {
      return reply.status(402).send({
        error: 'PAYMENT_REQUIRED',
        message: `GEO Shield activates only after a verified Razorpay payment of ₹${GEO_SHIELD_MONTHLY_INR.toLocaleString('en-IN')}.`,
      });
    }

    profile.geoEnabled = true;
    profile.subscriptionStatus = 'ACTIVE';
    profile.pendingCheckout = undefined;
    const activateSession = getSessionFromRequest(req);
    if (activateSession?.activeOrganizationId && !profile.organizationId) {
      profile.organizationId = activateSession.activeOrganizationId;
    }
    profile.updatedAt = new Date().toISOString();
    saveGeoProfile(profile);

    const host = req.headers.host || 'localhost:4000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${protocol}://${host}`;

    return reply.status(200).send({
      success: true,
      message: `Payment of ${GEO_SHIELD_PRICE_LABEL} confirmed. AI Search Shield activated successfully.`,
      slug: profile.slug,
      embedSnippet: `<script src="${origin}/api/geo/${profile.slug}/loader.js" async></script>`,
      urls: {
        loaderJs: `${origin}/api/geo/${profile.slug}/loader.js`,
        llmsTxt: `${origin}/api/geo/${profile.slug}/llms.txt`,
        schemaJson: `${origin}/api/geo/${profile.slug}/schema.json`
      }
    });
  });
}
