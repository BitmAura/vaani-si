export interface GeoDoctorOrTeamMember {
  name: string;
  role: string;
  qualification?: string;
  specialization?: string;
}

export interface GeoServiceItem {
  name: string;
  description: string;
  priceRange?: string;
}

export interface GeoFAQItem {
  question: string;
  answer: string;
}

export interface GeoEntityProfile {
  id: string;
  slug: string;
  /** Owning tenant when known — required for session-scoped kill-switch. */
  organizationId?: string;
  name: string;
  industry:
    | 'HEALTHCARE'
    | 'DENTAL'
    | 'REAL_ESTATE'
    | 'AUTOMOTIVE'
    | 'HOSPITALITY'
    | 'LEGAL'
    | 'EDUCATION'
    | 'WELLNESS'
    | 'AGENCY'
    | 'GENERAL';
  tagline: string;
  description: string;
  url: string;
  telephone: string;
  address: {
    street: string;
    locality: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  openingHours: string;
  priceRange: string;
  doctorsOrTeam: GeoDoctorOrTeamMember[];
  services: GeoServiceItem[];
  faqs: GeoFAQItem[];
  geoEnabled: boolean;
  voiceEnabled: boolean;
  subscriptionStatus: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'TRIAL' | 'PENDING_PAYMENT';
  updatedAt: string;
  pendingCheckout?: {
    orderId: string;
    amountPaise: number;
    createdAt: string;
    name?: string;
    email?: string;
    phone?: string;
  };
}
