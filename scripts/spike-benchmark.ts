/**
 * KHUJI 48-Hour Technical Spike Runner (Blueprint Section 1):
 * 1. Benchmarks normalizeBnText() on 50 real Bengali & Banglish Dhaka queries.
 * 2. Tests 25 messy Dhaka addresses (Banani, Dhanmondi, Mirpur, Tongi) against static 42-thana polygons.
 * 3. Optionally probes a deployed sin1 URL for cold-start latency & x-vercel-cache: HIT.
 *
 * Usage:
 *   npx tsx scripts/spike-benchmark.ts
 *   DEPLOY_URL=https://khuji.vercel.app npx tsx scripts/spike-benchmark.ts
 */

import { normalizeBnText } from "../src/modules/directory/normalize-bn";
import { detectDhakaThana } from "../src/modules/location/service";

const QUERIES_50 = [
  "kachi biriyani dmd", "কাচ্চি ভাই ধানমন্ডি", "bonani coffee shop", "গুলশান ২ ক্যাফে",
  "tehari purandhaka", "পুরান ঢাকা তেহারি", "uttora burger", "উত্তরা বার্গার",
  "mirpur ১০ fuchka", "মিরপুর চটপটি", "baily road grill naan", "বেইলি রোড কাবাব",
  "khilgaon khichuri", "খিলগাঁও ভর্তা", "bashundhara pizza", "বসুন্ধরা কফি",
  "dhanmondi 27 salon", "ধানমন্ডি পার্লার", "gulshan clinic daktar", "গুলশান ক্লিনিক",
  "banani road ১১ restaurant", "বনানী হোটেল", "mohammadpur halim", "মোহাম্মদপুর হালিম",
  "mdpur morog polao", "ওয়ারী মিষ্টি", "wari mishti doi", "lalbagh kabab",
  "লালবাগ কাবাব", "tongi pharmacy oushod", "টঙ্গী ফার্মেসি", "farmgate cha",
  "ফার্মগেট চা", "tejgaon office lunch", "তেজগাঁও ভাত হোটেল", "rampura bakery",
  "রামপুরা পিজ্জা", "badda bhalo kacchi", "বাড্ডা বিরিয়ানি", "motijheel khicuri",
  "মতিঝিল খিচুড়ি", "paltan samosa shingara", "পল্টন শিঙ্গারা", "shahbagh pitha",
  "শাহবাগ পিঠা", "panthapath clinic", "kalabagan cafe", "newmarket saree jama",
  "elephant road shoes juta", "baridhara coffee lounge"
];

const MESSY_DHAKA_COORDS_25: Array<{ label: string; lat: number; lng: number }> = [
  { label: "Banani Road 11", lat: 23.7937, lng: 90.4066 },
  { label: "Gulshan 2 Circle", lat: 23.7946, lng: 90.4143 },
  { label: "Gulshan 1 DCC", lat: 23.7808, lng: 90.4169 },
  { label: "Dhanmondi Satmasjid Rd", lat: 23.7465, lng: 90.3742 },
  { label: "Dhanmondi 27", lat: 23.7541, lng: 90.3765 },
  { label: "Mirpur 10 Roundabout", lat: 23.8069, lng: 90.3687 },
  { label: "Mirpur 1", lat: 23.7956, lng: 90.3537 },
  { label: "Mirpur 12 Pallabi", lat: 23.8285, lng: 90.3642 },
  { label: "Uttara Sector 7", lat: 23.8691, lng: 90.4002 },
  { label: "Uttara Sector 11", lat: 23.8748, lng: 90.3885 },
  { label: "Tongi Station Rd", lat: 23.8925, lng: 90.4023 },
  { label: "Tongi College Gate", lat: 23.9041, lng: 90.3982 },
  { label: "Mohammadpur Town Hall", lat: 23.7654, lng: 90.3622 },
  { label: "Bashundhara Gate", lat: 23.8135, lng: 90.4314 },
  { label: "Badda Link Rd", lat: 23.7802, lng: 90.4268 },
  { label: "Khilgaon Taltola", lat: 23.7512, lng: 90.4256 },
  { label: "Rampura Bridge", lat: 23.7641, lng: 90.4201 },
  { label: "Baily Road Natok Sarani", lat: 23.7420, lng: 90.4105 },
  { label: "Farmgate Ananda Cinema", lat: 23.7568, lng: 90.3892 },
  { label: "Motijheel Shapla Chattar", lat: 23.7272, lng: 90.4216 },
  { label: "Wari Rankin Street", lat: 23.7176, lng: 90.4188 },
  { label: "Lalbagh Fort Area", lat: 23.7192, lng: 90.3882 },
  { label: "New Market Gate", lat: 23.7335, lng: 90.3837 },
  { label: "Shahbagh Intersection", lat: 23.7389, lng: 90.3958 },
  { label: "Kalabagan Bus Stand", lat: 23.7495, lng: 90.3812 },
];

async function run() {
  console.log("=== KHUJI 48-HOUR SPIKE BENCHMARK ===");

  // 1. Normalize 50 queries
  const t0 = performance.now();
  const normalized = QUERIES_50.map((q) => ({ q, out: normalizeBnText(q) }));
  const t1 = performance.now();
  console.log(`[1] Normalized 50 Bengali/Banglish queries in ${(t1 - t0).toFixed(2)}ms`);
  console.log("    Sample:", normalized.slice(0, 5));

  // 2. Test 25 messy Dhaka coordinates against zero-call 42-thana polygons
  let matched = 0;
  for (const pt of MESSY_DHAKA_COORDS_25) {
    const res = await detectDhakaThana(pt.lat, pt.lng);
    if (res) matched += 1;
    else console.warn(`    MISS: ${pt.label}`);
  }
  console.log(`[2] Zero-Call Dhaka Thana Coverage: ${matched}/${MESSY_DHAKA_COORDS_25.length} matched.`);

  // 3. Optional live sin1 deployment latency & CDN cache header check
  const deployUrl = process.env.DEPLOY_URL?.replace(/\/$/, "");
  if (deployUrl) {
    for (const path of ["/", "/api/health", "/api/health?deep=1", "/dhaka/dhanmondi/cafes"]) {
      const s = performance.now();
      const resp = await fetch(`${deployUrl}${path}`);
      const ms = Math.round(performance.now() - s);
      console.log(
        `[3] GET ${path} -> ${resp.status} (${ms}ms) | x-vercel-cache=${resp.headers.get("x-vercel-cache") ?? "n/a"} | cf-cache-status=${resp.headers.get("cf-cache-status") ?? "n/a"}`
      );
    }
  } else {
    console.log("[3] Set DEPLOY_URL=https://your-app.vercel.app to measure live Dhaka -> sin1 latency & cache HIT.");
  }
}

void run();
