// Everything the buyer sees in the "Buy Pro" window comes from this file.
export const PRO_PLAN_NAME = 'Monthly';
export const PRO_PRICE_USD = 10;                 // shown big in the Buy Pro window
export const PRO_PERIOD = 'per month';
export const PRO_HIGHLIGHTS = ['AI Boost: moments, titles, hooks', '40+ dynamic caption styles', 'AI Auto Hook on every clip', 'Auto sound and visual effects', 'Custom framing and zoom', 'AI Auto-Reframing', 'Split / dual screen', '1440p and 4K export'];
export const PRO_DETAILS = [
  'AI Boost: AI-picked moments, titles, hooks, descriptions and translated captions',
  'Dynamic captions: 40+ animated styles, including the word behind the speaker',
  'AI Auto Hook: a hook title on every clip',
  'Auto sound and visual effects (SFX / VFX)',
  'Custom framing (your own zoom and position)',
  'AI Auto-Reframing: follows the speaker\'s face',
  'Split / dual screen layout',
  'Export sizes above 1080p (1440p and 4K)',
  'Works on this device. 30 days of access.',
];

// Card payments through Gumroad (the buyer gets a licence key and pastes it in the Buy Pro window).
export const GUMROAD_URL = 'https://tahawave85.gumroad.com/l/hsxljg';
// Second card option through Kelviq. Paste the Kelviq checkout link here; while it is empty the Kelviq button stays hidden.
export const KELVIQ_URL = 'https://www.kelviq.com/buy/f52f206e-e369-4038-8a7e-7c2ac0ab87df/?enabled=clip-forge-pro&plan_identifier=clip-forge-pro&charge_period=MONTHLY';

// Plans shown in the Buy Pro window. A yearly checkout link left empty ('') means "card checkout for this plan is not ready yet" (the buyer is told to use Easypaisa / crypto or the monthly plan).
// Gumroad card checkout switch: false while the Gumroad payout / bank details are not set up (the buyer sees "Currently not available"). Set to true when Gumroad can take payments.
export const GUMROAD_AVAILABLE = false;

export interface ProPlan { id: 'month' | 'year'; label: string; price: number; per: string; note: string; badge?: string; gumroadUrl: string; kelviqUrl: string }
export const PRO_PLANS: ProPlan[] = [
  { id: 'month', label: 'Monthly', price: 10, per: 'per month', note: 'Billed every month', gumroadUrl: GUMROAD_URL, kelviqUrl: KELVIQ_URL },
  { id: 'year', label: 'Yearly', price: 100, per: 'per year', note: 'Just $8.33 a month', badge: 'Save 17% ($20)', gumroadUrl: GUMROAD_URL, kelviqUrl: KELVIQ_URL.replace('charge_period=MONTHLY', 'charge_period=YEARLY') },
];

export interface PayMethod { id: string; name: string; kind: 'easypaisa' | 'crypto'; lines: { label: string; value: string }[]; note?: string }
export const PAY_METHODS: PayMethod[] = [
  { id: 'easypaisa', name: 'Easypaisa', kind: 'easypaisa',
    lines: [{ label: 'Account name', value: 'Rashida begum' }, { label: 'Easypaisa number', value: '03195094240' }],
    note: 'Send the equivalent amount in PKR.' },
  { id: 'crypto', name: 'Crypto (SOL)', kind: 'crypto',
    lines: [{ label: 'Coin', value: 'SOL (Solana)' }, { label: 'Wallet address', value: '8qSAHJsiy3A4MDFqqbz5XetW47NmQLmu4rk4JLPCfvPu' }],
    note: 'Send the equivalent amount in SOL on the Solana network only. Anything sent on another network is lost.' },
];

// Where the buyer sends the payment proof. Leave a link empty ('') to hide that button.
export const CONTACTS = {
  whatsapp: { label: 'WhatsApp', handle: '+92 317 0322042', url: 'https://wa.me/923170322042' },
  instagram: { label: 'Instagram', handle: '@taha.ai.editor', url: 'https://www.instagram.com/taha.ai.editor/' },
  discord: { label: 'Discord', handle: 'evil_technoblade', url: '' },     // a Discord username has no direct link: it is copied instead
};

// ---- Pro switches. PRO_ENFORCED is OFF: the whole app is free for everyone. ----
// PRO_ENFORCED = true  -> the Pro system starts: Pro tags, Buy Pro button, locking after the trial.
// TRIAL_ENABLED = true -> (needs PRO_ENFORCED) every device gets a 7-day trial that starts on its first launch of that build.
export const PRO_ENFORCED = false;   // OFF: ClipForge is completely free. No Pro tags, no Buy Pro button, no trial, nothing is locked. (The Pro / licence code stays in the app and on the backend; set to true to bring it back.)
export const TRIAL_ENABLED = false;
export const TRIAL_DAYS = 7;

// The features that need Pro (during the trial and with Pro they all work; after the trial they can be previewed but not rendered).
export const PRO_FEATURES: Record<string, string> = {
  dynamicCaptions: 'Dynamic captions',
  split: 'Split / dual screen',
  customFormat: 'Custom framing',
  autoHook: 'AI Auto Hook',
  fx: 'Sound & visual effects (SFX / VFX)',
  autoReframe: 'AI Auto-Reframing',
  ai: 'AI Boost',
  highRes: 'Export above 1080p',
};
