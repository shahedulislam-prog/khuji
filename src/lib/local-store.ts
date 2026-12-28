import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import { computeTier, generateCardCode, segmentCustomer } from "@/modules/loyalty/service";
import { normalizeBnText } from "@/modules/directory/normalize-bn";

export function isLocalDemoMode(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) return true;
  if (url.includes("ep-xxxx") || url.includes("user:pass@")) return true;
  return false;
}

export interface LocalBusiness {
  id: string;
  organizationId: string | null;
  slug: string;
  nameEn: string;
  nameBn: string | null;
  categorySlug: string;
  areaSlug: string;
  addressEn: string | null;
  addressBn: string | null;
  isOnlineOnly: boolean;
  lat: number | null;
  lng: number | null;
  ratingSum: number;
  ratingCount: number;
  verifiedRatingSum: number;
  verifiedRatingCount: number;
  reviewSubmissionState: string;
  googleMapsUrl: string | null;
}

export interface LocalUser {
  id: string;
  email: string;
  displayName: string;
  role: "consumer" | "merchant" | "admin";
  organizationId: string | null;
}

export interface LocalSession {
  token: string;
  userId: string;
  expiresAt: string;
}

export interface LocalOtp {
  identifier: string;
  value: string;
  expiresAt: string;
  attempts: number;
}

export interface LocalLoyaltyProgram {
  id: string;
  organizationId: string;
  businessId: string | null;
  name: string;
  cardType: "stamp" | "points" | "tier";
  stampsRequired: number;
  pointsPer100Bdt: number;
  rewardTitle: string;
  accentColor: string;
  isActive: boolean;
  createdAt: string;
}

export interface LocalLoyaltyCard {
  id: string;
  programId: string;
  organizationId: string;
  userId: string;
  cardCode: string;
  stampsBalance: number;
  pointsBalance: number;
  lifetimeVisits: number;
  lifetimeSpendBdt: number;
  rewardsRedeemed: number;
  tier: "member" | "silver" | "gold";
  lastActivityAt: string;
  createdAt: string;
}

export interface LocalLoyaltyTx {
  id: string;
  cardId: string;
  organizationId: string;
  businessId: string | null;
  actorUserId: string | null;
  txType: "earn" | "redeem";
  stampsDelta: number;
  pointsDelta: number;
  spendBdt: number;
  note: string | null;
  createdAt: string;
}

export interface LocalOffer {
  id: string;
  organizationId: string;
  businessId: string;
  title: string;
  description: string;
  badgeLabel: string;
  offerType: "discount" | "b1g1" | "loyalty_reward" | "return_visit";
  promoCode: string | null;
  validUntil: string | null;
  isActive: boolean;
  redemptionCount: number;
  createdAt: string;
}

export interface LocalReview {
  id: string;
  businessId: string;
  authorDisplaySnapshot: string;
  overallRating: number;
  bodyText: string | null;
  verificationTier: string;
  createdAt: string;
}

export interface LocalTicket {
  id: string;
  businessId: string;
  organizationId: string;
  reviewId: string | null;
  status: "open" | "replied" | "resolved";
  channel: string;
  customerSummary: string;
  merchantReplyText: string | null;
  createdAt: string;
}

export interface LocalShift {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
}

export interface LocalStoreState {
  organizations: Array<{ id: string; brandName: string }>;
  businesses: LocalBusiness[];
  users: LocalUser[];
  sessions: LocalSession[];
  otps: LocalOtp[];
  programs: LocalLoyaltyProgram[];
  cards: LocalLoyaltyCard[];
  transactions: LocalLoyaltyTx[];
  offers: LocalOffer[];
  reviews: LocalReview[];
  tickets?: LocalTicket[];
  branchHours?: Record<string, LocalShift[]>;
}

const STORE_PATH = path.join(os.tmpdir(), "khuji-local-store-v2.json");

const ORG_SUNDAY_ID = "01940000-0000-7000-8000-000000000001";
const ORG_NORTHEND_ID = "01940000-0000-7000-8000-000000000002";
const ORG_KACCHI_ID = "01940000-0000-7000-8000-000000000003";

function b(
  idSuffix: string,
  slug: string,
  nameEn: string,
  nameBn: string,
  categorySlug: string,
  areaSlug: string,
  addressEn: string,
  lat: number,
  lng: number,
  ratingCount: number,
  ratingAvg: number,
  verifiedCount: number,
  organizationId: string | null = null
): LocalBusiness {
  const ratingSum = Math.round(ratingCount * ratingAvg);
  const verifiedRatingSum = Math.round(verifiedCount * ratingAvg);
  return {
    id: `01940000-0000-7000-8000-1000000000${idSuffix}`,
    organizationId,
    slug,
    nameEn,
    nameBn,
    categorySlug,
    areaSlug,
    addressEn,
    addressBn: null,
    isOnlineOnly: false,
    lat,
    lng,
    ratingSum,
    ratingCount,
    verifiedRatingSum,
    verifiedRatingCount: verifiedCount,
    reviewSubmissionState: "open",
    googleMapsUrl: null,
  };
}

function createInitialState(): LocalStoreState {
  const now = new Date().toISOString();
  const in14Days = new Date(Date.now() + 14 * 86400_000).toISOString();

  const businesses: LocalBusiness[] = [
    // Cafes across Dhaka
    b("01", "sunday-coffee-banani", "Sunday Coffee", "সানডে কফি", "cafes", "banani", "Road 11, Block F, Banani, Dhaka", 23.7937, 90.4066, 48, 4.9, 34, ORG_SUNDAY_ID),
    b("02", "north-end-gulshan-2", "North End Coffee Roasters", "নর্থ এন্ড কফি রোস্টার্স", "cafes", "gulshan", "Road 71, Gulshan 2, Dhaka", 23.7945, 90.4152, 92, 4.8, 68, ORG_NORTHEND_ID),
    b("03", "crimson-cup-dhanmondi", "Crimson Cup Coffee", "ক্রিমসন কাপ কফি", "cafes", "dhanmondi", "Satmasjid Road, Dhanmondi 27, Dhaka", 23.7511, 90.3712, 64, 4.7, 41, null),
    b("04", "chapter-and-cup-dhanmondi", "Chapter & Cup", "চ্যাপ্টার অ্যান্ড কাপ", "cafes", "dhanmondi", "Road 9/A, Dhanmondi, Dhaka", 23.7465, 90.3735, 39, 4.8, 28, ORG_SUNDAY_ID),
    b("05", "tabaq-coffee-gulshan", "Tabaq Coffee", "তাবাক কফি", "cafes", "gulshan", "Gulshan Avenue, Gulshan 1, Dhaka", 23.7808, 90.4168, 53, 4.6, 32, null),
    b("06", "leaf-and-latte-dhanmondi", "Leaf & Latte", "লিফ অ্যান্ড লাটে", "cafes", "dhanmondi", "Road 5, Dhanmondi, Dhaka", 23.7429, 90.3782, 27, 4.7, 19, null),
    b("07", "gloria-jeans-banani", "Gloria Jean's Coffees", "গ্লোরিয়া জিন্স কফি", "cafes", "banani", "Kamal Ataturk Ave, Banani, Dhaka", 23.7931, 90.4043, 71, 4.5, 45, null),
    b("08", "coffee-world-uttara-east", "Coffee World", "কফি ওয়ার্ল্ড", "cafes", "uttara-east", "Sector 3, Jashimuddin Ave, Uttara, Dhaka", 23.8617, 90.4003, 33, 4.6, 21, null),
    b("09", "beans-and-aroma-uttara-west", "Beans & Aroma", "বিনস অ্যান্ড অ্যারোমা", "cafes", "uttara-west", "Garib-E-Newaz Ave, Sector 11, Uttara", 23.8742, 90.3887, 29, 4.7, 20, null),
    b("10", "the-forest-lounge-gulshan", "The Forest Lounge", "দ্য ফরেস্ট লাউঞ্জ", "cafes", "gulshan", "Road 90, Gulshan 2, Dhaka", 23.7962, 90.4188, 41, 4.8, 26, null),
    b("11", "george-cafe-banani", "George's Cafe", "জর্জস ক্যাফে", "cafes", "banani", "Road 17, Banani, Dhaka", 23.7912, 90.4029, 36, 4.6, 24, null),
    b("12", "mug-shot-uttara-east", "Mug Shot Roastery", "মাগ শট রোস্টারি", "cafes", "uttara-east", "Sector 7, Lake Drive Road, Uttara", 23.8689, 90.3982, 22, 4.7, 15, null),

    // Dining & Restaurants
    b("13", "kacchi-bhai-dhanmondi", "Kacchi Bhai", "কাচ্চি ভাই", "dining", "dhanmondi", "Satmasjid Road, Dhanmondi, Dhaka", 23.7495, 90.3718, 120, 4.8, 84, ORG_KACCHI_ID),
    b("14", "the-little-table-gulshan", "The Little Table", "দ্য লিটল টেবিল", "dining", "gulshan", "Road 55, Gulshan 2, Dhaka", 23.7921, 90.4141, 58, 4.9, 44, ORG_SUNDAY_ID),
    b("15", "sultans-dine-banani", "Sultan's Dine", "সুলতানস ডাইন", "dining", "banani", "Road 12, Banani, Dhaka", 23.7941, 90.4074, 105, 4.7, 73, null),
    b("16", "above-the-city-gulshan", "Above the City", "অ্যাবাভ দ্য সিটি", "dining", "gulshan", "Gulshan 2 Circle, Dhaka", 23.7949, 90.4148, 44, 4.8, 31, null),

    // Retail & Bakeries
    b("17", "nook-studio-banani", "Nook Studio", "নুক স্টুডিও", "retail", "banani", "Road 11, Banani, Dhaka", 23.7934, 90.4055, 31, 4.8, 22, null),
    b("18", "bengal-books-dhanmondi", "Bengal Books", "বেঙ্গল বুকস", "retail", "dhanmondi", "Road 27, Dhanmondi, Dhaka", 23.7519, 90.3731, 47, 4.9, 36, null),
    b("19", "coopers-bakery-uttara-west", "Cooper's Bakery", "কুপার্স বেকারি", "bakery", "uttara-west", "Sonargaon Janapath, Sector 12, Uttara", 23.8761, 90.3865, 38, 4.6, 25, null),

    // Clinics
    b("20", "praava-health-banani", "Praava Health", "প্রাভা হেলথ", "clinics", "banani", "Road 17, Block C, Banani, Dhaka", 23.7905, 90.4059, 62, 4.8, 48, null),
    b("21", "labaid-dhanmondi", "Labaid Diagnostics", "ল্যাবএইড ডায়াগনস্টিকস", "clinics", "dhanmondi", "Road 4, Dhanmondi, Dhaka", 23.7422, 90.3827, 81, 4.5, 52, null),
  ];

  const demoMerchantUser: LocalUser = {
    id: "01940000-0000-7000-8000-200000000001",
    email: "merchant@sundaycoffee.bd",
    displayName: "Sunday Coffee Owner",
    role: "merchant",
    organizationId: ORG_SUNDAY_ID,
  };

  const demoConsumerUser: LocalUser = {
    id: "01940000-0000-7000-8000-200000000002",
    email: "ayesha@dhaka.bd",
    displayName: "Ayesha Rahman",
    role: "consumer",
    organizationId: null,
  };

  const extraCustomers: LocalUser[] = [
    {
      id: "01940000-0000-7000-8000-200000000003",
      email: "rafi@banani.bd",
      displayName: "Rafi Ahmed",
      role: "consumer",
      organizationId: null,
    },
    {
      id: "01940000-0000-7000-8000-200000000004",
      email: "maya@dhanmondi.bd",
      displayName: "Maya Chowdhury",
      role: "consumer",
      organizationId: null,
    },
    {
      id: "01940000-0000-7000-8000-200000000005",
      email: "nabil@gulshan.bd",
      displayName: "Nabil Hasan",
      role: "consumer",
      organizationId: null,
    },
  ];

  const programs: LocalLoyaltyProgram[] = [
    {
      id: "01940000-0000-7000-8000-300000000001",
      organizationId: ORG_SUNDAY_ID,
      businessId: businesses[0]!.id,
      name: "Sunday Coffee Club",
      cardType: "stamp",
      stampsRequired: 6,
      pointsPer100Bdt: 10,
      rewardTitle: "Free regular flat white or iced latte",
      accentColor: "#D0E870",
      isActive: true,
      createdAt: now,
    },
    {
      id: "01940000-0000-7000-8000-300000000002",
      organizationId: ORG_NORTHEND_ID,
      businessId: businesses[1]!.id,
      name: "North End Roasters Pass",
      cardType: "points",
      stampsRequired: 8,
      pointsPer100Bdt: 15,
      rewardTitle: "250g single-origin house roast bag",
      accentColor: "#E8F0E0",
      isActive: true,
      createdAt: now,
    },
    {
      id: "01940000-0000-7000-8000-300000000003",
      organizationId: ORG_KACCHI_ID,
      businessId: businesses[12]!.id,
      name: "Kacchi Bhai Feast Card",
      cardType: "stamp",
      stampsRequired: 5,
      pointsPer100Bdt: 10,
      rewardTitle: "Complimentary Borhani & Shahi Firni",
      accentColor: "#EADFD1",
      isActive: true,
      createdAt: now,
    },
  ];

  const daysAgoIso = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

  const cards: LocalLoyaltyCard[] = [
    {
      id: "01940000-0000-7000-8000-400000000001",
      programId: programs[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      userId: demoConsumerUser.id,
      cardCode: "KJ-884210",
      stampsBalance: 5,
      pointsBalance: 320,
      lifetimeVisits: 5,
      lifetimeSpendBdt: 2450,
      rewardsRedeemed: 0,
      tier: "silver",
      lastActivityAt: daysAgoIso(3),
      createdAt: daysAgoIso(45),
    },
    {
      id: "01940000-0000-7000-8000-400000000002",
      programId: programs[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      userId: extraCustomers[0]!.id,
      cardCode: "KJ-771904",
      stampsBalance: 4,
      pointsBalance: 890,
      lifetimeVisits: 12,
      lifetimeSpendBdt: 7800,
      rewardsRedeemed: 1,
      tier: "gold",
      lastActivityAt: daysAgoIso(2),
      createdAt: daysAgoIso(90),
    },
    {
      id: "01940000-0000-7000-8000-400000000003",
      programId: programs[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      userId: extraCustomers[1]!.id,
      cardCode: "KJ-550132",
      stampsBalance: 2,
      pointsBalance: 180,
      lifetimeVisits: 4,
      lifetimeSpendBdt: 1950,
      rewardsRedeemed: 0,
      tier: "silver",
      lastActivityAt: daysAgoIso(38),
      createdAt: daysAgoIso(75),
    },
    {
      id: "01940000-0000-7000-8000-400000000004",
      programId: programs[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      userId: extraCustomers[2]!.id,
      cardCode: "KJ-310944",
      stampsBalance: 1,
      pointsBalance: 60,
      lifetimeVisits: 1,
      lifetimeSpendBdt: 420,
      rewardsRedeemed: 0,
      tier: "member",
      lastActivityAt: daysAgoIso(1),
      createdAt: daysAgoIso(1),
    },
  ];

  const transactions: LocalLoyaltyTx[] = [
    {
      id: "01940000-0000-7000-8000-500000000001",
      cardId: cards[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      businessId: businesses[0]!.id,
      actorUserId: demoMerchantUser.id,
      txType: "earn",
      stampsDelta: 1,
      pointsDelta: 55,
      spendBdt: 450,
      note: "Iced Spanish Latte",
      createdAt: now,
    },
  ];

  const offers: LocalOffer[] = [
    {
      id: "01940000-0000-7000-8000-600000000001",
      organizationId: ORG_SUNDAY_ID,
      businessId: businesses[0]!.id,
      title: "Coffee tastes better with perks — 20% off morning brews",
      description: "Valid Sunday–Thursday 8 AM to 12 PM on all espresso & pour-over drinks.",
      badgeLabel: "20% OFF",
      offerType: "discount",
      promoCode: "MORNING20",
      validUntil: in14Days,
      isActive: true,
      redemptionCount: 18,
      createdAt: now,
    },
    {
      id: "01940000-0000-7000-8000-600000000002",
      organizationId: ORG_SUNDAY_ID,
      businessId: businesses[13]!.id,
      title: "Make room for a good meal — Buy 1 Get 1 Lunch",
      description: "Order any signature pasta or rice bowl and get a second one on the house.",
      badgeLabel: "BUY 1 GET 1",
      offerType: "b1g1",
      promoCode: "TABLEB1G1",
      validUntil: in14Days,
      isActive: true,
      redemptionCount: 24,
      createdAt: now,
    },
    {
      id: "01940000-0000-7000-8000-600000000003",
      organizationId: ORG_NORTHEND_ID,
      businessId: businesses[1]!.id,
      title: "Return visit perk — 15% off whole bean bags",
      description: "Show your KHUJI North End card on your second visit to save 15% on coffee beans.",
      badgeLabel: "15% OFF",
      offerType: "return_visit",
      promoCode: "ROAST15",
      validUntil: in14Days,
      isActive: true,
      redemptionCount: 11,
      createdAt: now,
    },
  ];

  const reviews: LocalReview[] = [
    {
      id: "01940000-0000-7000-8000-700000000001",
      businessId: businesses[0]!.id,
      authorDisplaySnapshot: "Ayesha R.",
      overallRating: 5,
      bodyText: "Consistent flat white and quiet seating on Road 11. Scanned my counter QR after paying via bKash.",
      verificationTier: "bkash_trx",
      createdAt: now,
    },
    {
      id: "01940000-0000-7000-8000-700000000002",
      businessId: businesses[1]!.id,
      authorDisplaySnapshot: "Tanvir H.",
      overallRating: 5,
      bodyText: "Best single-origin pour-over in Gulshan 2. Fast Wi-Fi in the morning.",
      verificationTier: "receipt_photo",
      createdAt: now,
    },
  ];

  const tickets: LocalTicket[] = [
    {
      id: "01940000-0000-7000-8000-800000000001",
      businessId: businesses[0]!.id,
      organizationId: ORG_SUNDAY_ID,
      reviewId: null,
      status: "open",
      channel: "qr_private",
      customerSummary: "Espresso shot tasted slightly bitter around 4 PM rush.",
      merchantReplyText: null,
      createdAt: daysAgoIso(1),
    },
    {
      id: "01940000-0000-7000-8000-800000000002",
      businessId: businesses[13]!.id,
      organizationId: ORG_SUNDAY_ID,
      reviewId: null,
      status: "replied",
      channel: "qr_private",
      customerSummary: "Wait time was 25 minutes on Friday evening.",
      merchantReplyText: "Thank you for flagging this — we added an extra table runner for Friday evenings.",
      createdAt: daysAgoIso(4),
    },
  ];

  const defaultShifts: LocalShift[] = [
    { dayOfWeek: 0, openTime: "09:00", closeTime: "22:00" },
    { dayOfWeek: 1, openTime: "09:00", closeTime: "22:00" },
    { dayOfWeek: 2, openTime: "09:00", closeTime: "22:00" },
    { dayOfWeek: 3, openTime: "09:00", closeTime: "22:00" },
    { dayOfWeek: 4, openTime: "09:00", closeTime: "22:00" },
    { dayOfWeek: 5, openTime: "09:00", closeTime: "12:30" },
    { dayOfWeek: 5, openTime: "14:30", closeTime: "22:00" },
    { dayOfWeek: 6, openTime: "09:00", closeTime: "23:00" },
  ];

  return {
    organizations: [
      { id: ORG_SUNDAY_ID, brandName: "Sunday Hospitality Group" },
      { id: ORG_NORTHEND_ID, brandName: "North End Coffee Roasters" },
      { id: ORG_KACCHI_ID, brandName: "Kacchi Bhai" },
    ],
    businesses,
    users: [demoMerchantUser, demoConsumerUser, ...extraCustomers],
    sessions: [],
    otps: [],
    programs,
    cards,
    transactions,
    offers,
    reviews,
    tickets,
    branchHours: {
      [businesses[0]!.id]: defaultShifts,
      [businesses[3]!.id]: defaultShifts,
      [businesses[13]!.id]: defaultShifts,
    },
  };
}

export function readLocalStore(): LocalStoreState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      return JSON.parse(raw) as LocalStoreState;
    }
  } catch {
    // Fall back to fresh seeded state if corrupted
  }
  const initial = createInitialState();
  writeLocalStore(initial);
  return initial;
}

export function writeLocalStore(state: LocalStoreState): void {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore write failures on read-only filesystems
  }
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function localSearchBusinesses(input: {
  query?: string;
  areaSlug?: string;
  categorySlug?: string;
  lat?: number;
  lng?: number;
  limit?: number;
}) {
  const store = readLocalStore();
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const q = input.query ? normalizeBnText(input.query) : "";
  const hasGeo = typeof input.lat === "number" && typeof input.lng === "number";

  const filtered = store.businesses.filter((biz) => {
    if (input.areaSlug && biz.areaSlug !== input.areaSlug.toLowerCase()) return false;
    if (input.categorySlug && biz.categorySlug !== input.categorySlug.toLowerCase()) return false;
    if (q) {
      const hay = normalizeBnText(`${biz.nameEn} ${biz.nameBn ?? ""} ${biz.categorySlug} ${biz.areaSlug} ${biz.addressEn ?? ""}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const mapped = filtered.map((biz) => {
    const distanceMeters =
      hasGeo && biz.lat !== null && biz.lng !== null
        ? Math.round(haversineMeters(input.lat!, input.lng!, biz.lat, biz.lng))
        : null;
    const ratingAvg = biz.ratingCount > 0 ? Number((biz.ratingSum / biz.ratingCount).toFixed(2)) : 0;
    const bayesianScore =
      biz.ratingCount > 0
        ? Number(((biz.ratingSum + 3 * 3.8) / (biz.ratingCount + 3)).toFixed(2))
        : 0;
    return {
      id: biz.id,
      slug: biz.slug,
      nameEn: biz.nameEn,
      nameBn: biz.nameBn,
      categorySlug: biz.categorySlug,
      areaSlug: biz.areaSlug,
      addressEn: biz.addressEn,
      addressBn: biz.addressBn,
      isOnlineOnly: biz.isOnlineOnly,
      lat: biz.lat,
      lng: biz.lng,
      distanceMeters,
      ratingAvg,
      ratingCount: biz.ratingCount,
      verifiedRatingCount: biz.verifiedRatingCount,
      bayesianScore,
      reviewSubmissionState: biz.reviewSubmissionState,
      googleMapsUrl: biz.googleMapsUrl,
    };
  });

  mapped.sort((a, c) => {
    if (hasGeo && a.distanceMeters !== null && c.distanceMeters !== null) {
      return a.distanceMeters - c.distanceMeters;
    }
    return c.bayesianScore - a.bayesianScore || c.ratingCount - a.ratingCount;
  });

  return {
    radiusUsedMeters: hasGeo ? 5000 : null,
    items: mapped.slice(0, limit),
  };
}

export function localGetBusinessBySlug(slug: string) {
  const store = readLocalStore();
  const biz = store.businesses.find((b) => b.slug === slug);
  if (!biz) return { kind: "not_found" as const };
  const bayesianScore =
    biz.ratingCount > 0
      ? Number(((biz.ratingSum + 3 * 3.8) / (biz.ratingCount + 3)).toFixed(2))
      : 0;
  const reviews = store.reviews.filter((r) => r.businessId === biz.id);
  return {
    kind: "found" as const,
    business: biz,
    bayesianScore,
    reviews,
  };
}

export function localCreateSessionForUser(user: LocalUser) {
  const store = readLocalStore();
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  store.sessions = store.sessions.filter((s) => s.userId !== user.id);
  store.sessions.push({ token, userId: user.id, expiresAt: expiresAt.toISOString() });
  writeLocalStore(store);
  return { sessionToken: token, expiresAt };
}

export function localGetSessionByToken(token: string | undefined): LocalUser | null {
  if (!token) return null;
  const store = readLocalStore();
  const session = store.sessions.find(
    (s) => s.token === token && new Date(s.expiresAt).getTime() > Date.now()
  );
  if (!session) return null;
  return store.users.find((u) => u.id === session.userId) ?? null;
}

export function localDeleteSessionByToken(token: string | undefined): void {
  if (!token) return;
  const store = readLocalStore();
  store.sessions = store.sessions.filter((s) => s.token !== token);
  writeLocalStore(store);
}

export function localGetMerchantInsights(orgId: string) {
  const store = readLocalStore();
  const now = new Date();
  const rows = store.cards
    .filter((c) => c.organizationId === orgId)
    .map((card) => {
      const prog = store.programs.find((p) => p.id === card.programId);
      const user = store.users.find((u) => u.id === card.userId);
      const intel = segmentCustomer({
        lifetimeVisits: card.lifetimeVisits,
        lifetimeSpendBdt: card.lifetimeSpendBdt,
        lastActivityAt: new Date(card.lastActivityAt),
        now,
      });
      return {
        cardId: card.id,
        cardCode: card.cardCode,
        programName: prog?.name ?? "Loyalty Card",
        stampsBalance: card.stampsBalance,
        stampsRequired: prog?.stampsRequired ?? 6,
        pointsBalance: card.pointsBalance,
        lifetimeVisits: card.lifetimeVisits,
        lifetimeSpendBdt: card.lifetimeSpendBdt,
        rewardsRedeemed: card.rewardsRedeemed,
        tier: card.tier,
        lastActivityAt: new Date(card.lastActivityAt),
        displayName: user?.displayName ?? "Guest",
        email: user?.email ?? "guest@khuji.bd",
        ...intel,
      };
    });

  const segmentCounts = {
    VIP: rows.filter((c) => c.segment === "VIP").length,
    Loyal: rows.filter((c) => c.segment === "Loyal").length,
    "At Risk": rows.filter((c) => c.segment === "At Risk").length,
    New: rows.filter((c) => c.segment === "New").length,
  };

  return {
    summary: {
      totalMembers: rows.length,
      totalClvBdt: rows.reduce((sum, c) => sum + c.estimatedClvBdt, 0),
      atRiskCount: segmentCounts["At Risk"],
      vipCount: segmentCounts.VIP,
      segmentCounts,
    },
    customers: rows,
    recommendations: [
      {
        id: "new-convert",
        title: "Convert first-time visitors into regulars",
        detail: "Offer a Buy 1 Get 1 or complimentary add-on on their 2nd visit.",
        presetOffer: {
          title: "2nd Visit Welcome Perk",
          badgeLabel: "LOYALTY REWARD",
          offerType: "loyalty_reward" as const,
          description: "Join our KHUJI loyalty card and unlock a bonus stamp on your second visit.",
        },
      },
    ],
  };
}

export function localIssueStampOrRedeem(params: {
  orgId: string;
  actorUserId: string;
  programId?: string;
  businessId?: string | null;
  cardCode?: string;
  customerEmail?: string;
  action: "earn" | "redeem";
  stamps?: number;
  spendBdt?: number;
  note?: string;
}) {
  const store = readLocalStore();
  let card = params.cardCode
    ? store.cards.find(
        (c) =>
          c.organizationId === params.orgId &&
          c.cardCode.toUpperCase() === params.cardCode!.trim().toUpperCase()
      )
    : undefined;

  if (!card && params.customerEmail && params.programId) {
    const emailLower = params.customerEmail.trim().toLowerCase();
    let user = store.users.find((u) => u.email.toLowerCase() === emailLower);
    if (!user) {
      throw new Error("No KHUJI customer account found for that email.");
    }
    card = store.cards.find((c) => c.programId === params.programId && c.userId === user!.id);
    if (!card && params.action === "earn") {
      card = {
        id: crypto.randomUUID(),
        programId: params.programId,
        organizationId: params.orgId,
        userId: user.id,
        cardCode: generateCardCode(),
        stampsBalance: 0,
        pointsBalance: 0,
        lifetimeVisits: 0,
        lifetimeSpendBdt: 0,
        rewardsRedeemed: 0,
        tier: "member",
        lastActivityAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      store.cards.push(card);
    }
  }

  if (!card) {
    throw new Error("Loyalty card not found. Verify the card code or customer email.");
  }

  const prog = store.programs.find((p) => p.id === card!.programId);
  const stampsRequired = prog?.stampsRequired ?? 6;
  const pointsPer100 = prog?.pointsPer100Bdt ?? 10;
  const spendBdt = Math.max(0, Math.round(params.spendBdt ?? 0));

  let stampsDelta = 0;
  let pointsDelta = 0;
  if (params.action === "earn") {
    stampsDelta = Math.min(Math.max(params.stamps ?? 1, 1), 10);
    pointsDelta = Math.round((spendBdt / 100) * pointsPer100) + stampsDelta * 10;
    card.lifetimeVisits += 1;
    card.lifetimeSpendBdt += spendBdt;
  } else {
    if (card.stampsBalance < stampsRequired) {
      throw new Error(`Not enough stamps to redeem (${card.stampsBalance}/${stampsRequired}).`);
    }
    stampsDelta = -stampsRequired;
    card.rewardsRedeemed += 1;
  }

  card.stampsBalance += stampsDelta;
  card.pointsBalance += pointsDelta;
  card.tier = computeTier(card.lifetimeVisits, card.lifetimeSpendBdt);
  card.lastActivityAt = new Date().toISOString();

  const tx: LocalLoyaltyTx = {
    id: crypto.randomUUID(),
    cardId: card.id,
    organizationId: params.orgId,
    businessId: params.businessId || null,
    actorUserId: params.actorUserId,
    txType: params.action,
    stampsDelta,
    pointsDelta,
    spendBdt,
    note: params.note?.trim() || null,
    createdAt: new Date().toISOString(),
  };
  store.transactions.unshift(tx);
  writeLocalStore(store);

  return { card, transaction: tx };
}
