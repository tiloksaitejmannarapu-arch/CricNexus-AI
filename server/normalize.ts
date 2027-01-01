export interface TeamMeta {
  team_id: string;
  canonical_name: string;
  short_name: string;
  primary_color: string;
  is_active: number;
  aliases: string[];
  notes: string;
}

/**
 * Historical franchise registry.
 * Rebrands of the SAME legal franchise are unified under one canonical_name while preserving raw names on every match record.
 * DISTINCT historical franchises (e.g., Deccan Chargers vs Sunrisers Hyderabad, Gujarat Lions vs Gujarat Titans,
 * Pune Warriors vs Rising Pune Supergiant, Kochi Tuskers Kerala) are strictly kept SEPARATE.
 */
export const TEAM_REGISTRY: TeamMeta[] = [
  {
    team_id: 'MI',
    canonical_name: 'Mumbai Indians',
    short_name: 'MI',
    primary_color: '#004BA0',
    is_active: 1,
    aliases: ['Mumbai Indians'],
    notes: 'Founding franchise (2008–present).',
  },
  {
    team_id: 'CSK',
    canonical_name: 'Chennai Super Kings',
    short_name: 'CSK',
    primary_color: '#D97706',
    is_active: 1,
    aliases: ['Chennai Super Kings'],
    notes: 'Founding franchise (2008–2015, 2018–present; suspended 2016–2017).',
  },
  {
    team_id: 'RCB',
    canonical_name: 'Royal Challengers Bengaluru',
    short_name: 'RCB',
    primary_color: '#B91C1C',
    is_active: 1,
    aliases: ['Royal Challengers Bangalore', 'Royal Challengers Bengaluru'],
    notes: 'Founding franchise; officially renamed from Bangalore to Bengaluru ahead of IPL 2024.',
  },
  {
    team_id: 'KKR',
    canonical_name: 'Kolkata Knight Riders',
    short_name: 'KKR',
    primary_color: '#4C1D95',
    is_active: 1,
    aliases: ['Kolkata Knight Riders'],
    notes: 'Founding franchise (2008–present).',
  },
  {
    team_id: 'RR',
    canonical_name: 'Rajasthan Royals',
    short_name: 'RR',
    primary_color: '#BE185D',
    is_active: 1,
    aliases: ['Rajasthan Royals'],
    notes: 'Founding franchise (2008–2015, 2018–present; suspended 2016–2017).',
  },
  {
    team_id: 'DC',
    canonical_name: 'Delhi Capitals',
    short_name: 'DC',
    primary_color: '#1D4ED8',
    is_active: 1,
    aliases: ['Delhi Daredevils', 'Delhi Capitals'],
    notes: 'Founding franchise; officially rebranded from Delhi Daredevils to Delhi Capitals ahead of IPL 2019.',
  },
  {
    team_id: 'PBKS',
    canonical_name: 'Punjab Kings',
    short_name: 'PBKS',
    primary_color: '#DC2626',
    is_active: 1,
    aliases: ['Kings XI Punjab', 'Punjab Kings'],
    notes: 'Founding franchise; officially rebranded from Kings XI Punjab to Punjab Kings ahead of IPL 2021.',
  },
  {
    team_id: 'SRH',
    canonical_name: 'Sunrisers Hyderabad',
    short_name: 'SRH',
    primary_color: '#EA580C',
    is_active: 1,
    aliases: ['Sunrisers Hyderabad'],
    notes: 'Expansion franchise (2013–present). Distinct from defunct Deccan Chargers.',
  },
  {
    team_id: 'GT',
    canonical_name: 'Gujarat Titans',
    short_name: 'GT',
    primary_color: '#0F172A',
    is_active: 1,
    aliases: ['Gujarat Titans'],
    notes: 'Expansion franchise (2022–present). Distinct from defunct Gujarat Lions.',
  },
  {
    team_id: 'LSG',
    canonical_name: 'Lucknow Super Giants',
    short_name: 'LSG',
    primary_color: '#0284C7',
    is_active: 1,
    aliases: ['Lucknow Super Giants'],
    notes: 'Expansion franchise (2022–present).',
  },
  {
    team_id: 'DEC',
    canonical_name: 'Deccan Chargers',
    short_name: 'DEC',
    primary_color: '#475569',
    is_active: 0,
    aliases: ['Deccan Chargers'],
    notes: 'Defunct founding franchise (2008–2012). Kept separate from Sunrisers Hyderabad.',
  },
  {
    team_id: 'PW',
    canonical_name: 'Pune Warriors',
    short_name: 'PW',
    primary_color: '#0E7490',
    is_active: 0,
    aliases: ['Pune Warriors', 'Pune Warriors India'],
    notes: 'Defunct franchise (2011–2013). Kept separate from Rising Pune Supergiant.',
  },
  {
    team_id: 'GL',
    canonical_name: 'Gujarat Lions',
    short_name: 'GL',
    primary_color: '#C2410C',
    is_active: 0,
    aliases: ['Gujarat Lions'],
    notes: 'Defunct temporary franchise (2016–2017). Kept separate from Gujarat Titans.',
  },
  {
    team_id: 'RPS',
    canonical_name: 'Rising Pune Supergiant',
    short_name: 'RPS',
    primary_color: '#6D28D9',
    is_active: 0,
    aliases: ['Rising Pune Supergiants', 'Rising Pune Supergiant'],
    notes: 'Defunct temporary franchise (2016–2017); plural dropped in 2017.',
  },
  {
    team_id: 'KTK',
    canonical_name: 'Kochi Tuskers Kerala',
    short_name: 'KTK',
    primary_color: '#9333EA',
    is_active: 0,
    aliases: ['Kochi Tuskers Kerala'],
    notes: 'Defunct franchise (2011 season only).',
  },
];

const TEAM_BY_ALIAS = new Map<string, TeamMeta>();
for (const meta of TEAM_REGISTRY) {
  for (const alias of meta.aliases) {
    TEAM_BY_ALIAS.set(alias.toLowerCase(), meta);
  }
}

export function normalizeTeam(rawName: string): TeamMeta {
  const cleaned = (rawName || '').trim();
  const found = TEAM_BY_ALIAS.get(cleaned.toLowerCase());
  if (found) return found;
  const fallbackId = cleaned
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 6) || 'UNK';
  return {
    team_id: fallbackId,
    canonical_name: cleaned || 'Unknown Team',
    short_name: fallbackId,
    primary_color: '#64748B',
    is_active: 0,
    aliases: [cleaned],
    notes: 'Unmapped team observed during ingestion.',
  };
}

export function normalizeSeason(rawSeason: string | number): number {
  const s = String(rawSeason || '').trim();
  if (s === '2007/08') return 2008;
  if (s === '2009/10') return 2010;
  if (s === '2020/21') return 2020;
  const match = s.match(/(\d{4})/);
  if (match) return parseInt(match[1], 10);
  return 0;
}

const VENUE_MAP: Record<string, { canonical: string; city: string; country: string }> = {
  'feroz shah kotla, delhi': { canonical: 'Arun Jaitley Stadium, Delhi', city: 'Delhi', country: 'India' },
  'arun jaitley stadium': { canonical: 'Arun Jaitley Stadium, Delhi', city: 'Delhi', country: 'India' },
  'arun jaitley stadium, delhi': { canonical: 'Arun Jaitley Stadium, Delhi', city: 'Delhi', country: 'India' },
  'sardar patel stadium, motera, ahmedabad': { canonical: 'Narendra Modi Stadium, Ahmedabad', city: 'Ahmedabad', country: 'India' },
  'narendra modi stadium, ahmedabad': { canonical: 'Narendra Modi Stadium, Ahmedabad', city: 'Ahmedabad', country: 'India' },
  'm chinnaswamy stadium, bangalore': { canonical: 'M Chinnaswamy Stadium, Bengaluru', city: 'Bengaluru', country: 'India' },
  'm chinnaswamy stadium, bengaluru': { canonical: 'M Chinnaswamy Stadium, Bengaluru', city: 'Bengaluru', country: 'India' },
  'ma chidambaram stadium': { canonical: 'MA Chidambaram Stadium, Chennai', city: 'Chennai', country: 'India' },
  'ma chidambaram stadium, chepauk, chennai': { canonical: 'MA Chidambaram Stadium, Chennai', city: 'Chennai', country: 'India' },
  'punjab cricket association stadium, mohali, chandigarh': {
    canonical: 'Punjab Cricket Association IS Bindra Stadium, Mohali',
    city: 'Mohali',
    country: 'India',
  },
  'punjab cricket association is bindra stadium, mohali, chandigarh': {
    canonical: 'Punjab Cricket Association IS Bindra Stadium, Mohali',
    city: 'Mohali',
    country: 'India',
  },
  'subrata roy sahara stadium, pune': {
    canonical: 'Maharashtra Cricket Association Stadium, Pune',
    city: 'Pune',
    country: 'India',
  },
  'maharashtra cricket association stadium, pune': {
    canonical: 'Maharashtra Cricket Association Stadium, Pune',
    city: 'Pune',
    country: 'India',
  },
  'rajiv gandhi international stadium, uppal': {
    canonical: 'Rajiv Gandhi International Stadium, Hyderabad',
    city: 'Hyderabad',
    country: 'India',
  },
  'dubai international cricket stadium': {
    canonical: 'Dubai International Cricket Stadium',
    city: 'Dubai',
    country: 'UAE',
  },
  'sharjah cricket stadium': {
    canonical: 'Sharjah Cricket Stadium',
    city: 'Sharjah',
    country: 'UAE',
  },
  'sheikh zayed stadium, abu dhabi': {
    canonical: 'Sheikh Zayed Stadium, Abu Dhabi',
    city: 'Abu Dhabi',
    country: 'UAE',
  },
  'dr dy patil sports academy, navi mumbai': {
    canonical: 'Dr DY Patil Sports Academy, Navi Mumbai',
    city: 'Navi Mumbai',
    country: 'India',
  },
  'andhra cricket association-visakhapatnam district cricket association stadium, visakhapatnam': {
    canonical: 'ACA-VDCA Cricket Stadium, Visakhapatnam',
    city: 'Visakhapatnam',
    country: 'India',
  },
  'bharat ratna shri atal bihari vajpayee ekana cricket stadium, lucknow': {
    canonical: 'Ekana Cricket Stadium, Lucknow',
    city: 'Lucknow',
    country: 'India',
  },
  'maharaja yadavindra singh international cricket stadium, new chandigarh': {
    canonical: 'Maharaja Yadavindra Singh Stadium, Mullanpur',
    city: 'New Chandigarh',
    country: 'India',
  },
  'kingsmead, durban': { canonical: 'Kingsmead, Durban', city: 'Durban', country: 'South Africa' },
  'supersport park, centurion': { canonical: 'SuperSport Park, Centurion', city: 'Centurion', country: 'South Africa' },
  'newlands, cape town': { canonical: 'Newlands, Cape Town', city: 'Cape Town', country: 'South Africa' },
  'wanderers stadium, johannesburg': { canonical: 'Wanderers Stadium, Johannesburg', city: 'Johannesburg', country: 'South Africa' },
  "st george's park, port elizabeth": { canonical: "St George's Park, Port Elizabeth", city: 'Port Elizabeth', country: 'South Africa' },
  'buffalo park, east london': { canonical: 'Buffalo Park, East London', city: 'East London', country: 'South Africa' },
  'diamond oval, kimberley': { canonical: 'Diamond Oval, Kimberley', city: 'Kimberley', country: 'South Africa' },
  'mangaung oval, bloemfontein': { canonical: 'Mangaung Oval, Bloemfontein', city: 'Bloemfontein', country: 'South Africa' },
};

export function normalizeVenue(rawVenue: string, rawCity?: string): {
  canonical: string;
  city: string;
  country: string;
} {
  const key = (rawVenue || '').trim().toLowerCase();
  const mapped = VENUE_MAP[key];
  if (mapped) return mapped;
  const cleanedCity = (rawCity || '').trim() === 'Bangalore' ? 'Bengaluru' : (rawCity || '').trim();
  const country = /cape town|durban|centurion|johannesburg|port elizabeth|east london|kimberley|bloemfontein/i.test(
    cleanedCity + ' ' + rawVenue
  )
    ? 'South Africa'
    : /dubai|sharjah|abu dhabi/i.test(cleanedCity + ' ' + rawVenue)
      ? 'UAE'
      : 'India';
  return {
    canonical: (rawVenue || 'Unknown Venue').trim(),
    city: cleanedCity || 'Unknown',
    country,
  };
}

/**
 * Reference count of officially scheduled fixtures per IPL season (used strictly in the Data Quality report
 * to explain fixtures abandoned without a ball bowled, which ball-by-ball archives naturally exclude).
 */
export const SCHEDULED_SEASON_REFERENCE: Record<number, { scheduled: number; note?: string }> = {
  2008: { scheduled: 59, note: '1 league match abandoned without a ball bowled.' },
  2009: { scheduled: 59, note: '2 league matches abandoned without a ball bowled (South Africa edition).' },
  2010: { scheduled: 60 },
  2011: { scheduled: 74, note: '1 league match abandoned without a ball bowled.' },
  2012: { scheduled: 76, note: '2 league matches abandoned without a ball bowled.' },
  2013: { scheduled: 76 },
  2014: { scheduled: 60 },
  2015: { scheduled: 60, note: '1 league match abandoned without a ball bowled.' },
  2016: { scheduled: 60 },
  2017: { scheduled: 60, note: '1 league match abandoned without a ball bowled.' },
  2018: { scheduled: 60 },
  2019: { scheduled: 60 },
  2020: { scheduled: 60, note: 'Played in UAE due to COVID-19.' },
  2021: { scheduled: 60, note: 'Split across India and UAE.' },
  2022: { scheduled: 74 },
  2023: { scheduled: 74 },
  2024: { scheduled: 74, note: '3 league matches abandoned without a toss or delivery.' },
  2025: { scheduled: 74 },
  2026: { scheduled: 74 },
};
