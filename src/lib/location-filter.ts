import type { Internship } from "@/types";

// The list is grouped in this order: jobs near the student first,
// then remote roles, then on-site roles in other US states, then
// everything worldwide. "Near" comes from the preferred locations
// the student defines on their profile (filled in from their resume).
export type LocationBucket = "near" | "remote" | "states" | "world";

export const BUCKET_ORDER: LocationBucket[] = [
  "near",
  "remote",
  "states",
  "world",
];

export const BUCKET_LABELS: Record<LocationBucket, string> = {
  near: "Near you",
  remote: "Remote",
  states: "Other states",
  world: "Worldwide",
};

const US_STATE_ABBR = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID",
  "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS",
  "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK",
  "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV",
  "WI", "WY", "DC",
]);

const US_STATE_NAMES = new Map<string, string>([
  ["alabama", "AL"], ["alaska", "AK"], ["arizona", "AZ"], ["arkansas", "AR"],
  ["california", "CA"], ["colorado", "CO"], ["connecticut", "CT"],
  ["delaware", "DE"], ["florida", "FL"], ["georgia", "GA"],
  ["hawaii", "HI"], ["idaho", "ID"], ["illinois", "IL"],
  ["indiana", "IN"], ["iowa", "IA"], ["kansas", "KS"], ["kentucky", "KY"],
  ["louisiana", "LA"], ["maine", "ME"], ["maryland", "MD"],
  ["massachusetts", "MA"], ["michigan", "MI"], ["minnesota", "MN"],
  ["mississippi", "MS"], ["missouri", "MO"], ["montana", "MT"],
  ["nebraska", "NE"], ["nevada", "NV"], ["new hampshire", "NH"],
  ["new jersey", "NJ"], ["new mexico", "NM"], ["new york", "NY"],
  ["north carolina", "NC"], ["north dakota", "ND"], ["ohio", "OH"],
  ["oklahoma", "OK"], ["oregon", "OR"], ["pennsylvania", "PA"],
  ["rhode island", "RI"], ["south carolina", "SC"], ["south dakota", "SD"],
  ["tennessee", "TN"], ["texas", "TX"], ["utah", "UT"], ["vermont", "VT"],
  ["virginia", "VA"], ["washington", "WA"], ["west virginia", "WV"],
  ["wisconsin", "WI"], ["wyoming", "WY"],
]);

// Country / region names as they show up in feed location strings.
// Anything matching one of these (and no US marker) is treated as
// outside the United States.
const NON_US_PLACES = [
  "france", "paris", "germany", "berlin", "united kingdom", "london",
  "england", "scotland", "ireland", "dublin", "spain", "madrid",
  "italy", "rome", "milan", "portugal", "lisbon", "netherlands",
  "amsterdam", "belgium", "switzerland", "zurich", "austria", "vienna",
  "poland", "warsaw", "sweden", "stockholm", "norway", "oslo",
  "denmark", "copenhagen", "finland", "helsinki", "greece", "athens",
  "canada", "toronto", "vancouver", "montreal", "ottawa", "mexico",
  "brazil", "india", "bangalore", "bengaluru", "hyderabad", "mumbai",
  "delhi", "china", "beijing", "shanghai", "japan", "tokyo", "korea",
  "seoul", "singapore", "australia", "sydney", "melbourne",
  "new zealand", "auckland", "south africa", "cape town", "israel",
  "tel aviv", "uae", "dubai", "europe", "emea", "apac", "latam",
  "argentina", "chile", "colombia", "peru", "philippines", "manila",
  "indonesia", "jakarta", "vietnam", "thailand", "bangkok", "turkey",
  "istanbul", "egypt", "cairo", "nigeria", "lagos", "kenya", "nairobi",
  "pakistan", "karachi", "bangladesh", "dhaka", "sri lanka", "nepal",
  "romania", "bucharest", "czech", "prague", "hungary", "budapest",
  "ukraine", "kyiv", "russia", "moscow",
];

type ParsedLocation = {
  state?: string;
  namesNonUS: boolean;
  namesUS: boolean;
  isRemote: boolean;
};

function parseLocation(location: string): ParsedLocation {
  const lower = location.toLowerCase();
  const result: ParsedLocation = {
    namesNonUS: false,
    namesUS: false,
    isRemote: /\bremote\b/.test(lower),
  };
  // ", XX" suffix that is a US state code.
  const suffix = lower.match(/,\s*([a-z]{2})\s*$/);
  if (suffix && US_STATE_ABBR.has(suffix[1].toUpperCase())) {
    result.state = suffix[1].toUpperCase();
    result.namesUS = true;
  }
  // "City, ST" mid-string ("New York, NY / Remote").
  if (!result.state) {
    for (const part of lower.split(/[/|•·]/)) {
      const m = part.match(/,\s*([a-z]{2})\s*$/);
      if (m && US_STATE_ABBR.has(m[1].toUpperCase())) {
        result.state = m[1].toUpperCase();
        result.namesUS = true;
        break;
      }
    }
  }
  for (const [name, abbr] of US_STATE_NAMES) {
    if (lower.includes(name)) {
      result.state = result.state ?? abbr;
      result.namesUS = true;
      break;
    }
  }
  if (
    lower.includes("united states") ||
    /\busa\b/.test(lower) ||
    /\bu\.s\./.test(lower) ||
    lower.includes("multiple us locations") ||
    lower.includes("us remote") ||
    lower.includes("remote - us") ||
    lower.includes("remote (us)") ||
    lower === "us"
  ) {
    result.namesUS = true;
  }
  for (const place of NON_US_PLACES) {
    if (lower.includes(place)) {
      result.namesNonUS = true;
      break;
    }
  }
  return result;
}

/** States + cities the student listed as preferred locations. */
export function preferredPlaceHints(preferredLocations: string[]): {
  states: Set<string>;
  cities: Set<string>;
} {
  const states = new Set<string>();
  const cities = new Set<string>();
  for (const loc of preferredLocations) {
    const parts = loc.split(",").map((p) => p.trim());
    if (parts[0]) cities.add(parts[0].toLowerCase());
    if (parts[1]) {
      const abbr = parts[1].toUpperCase().replace(/[^A-Z]/g, "");
      if (US_STATE_ABBR.has(abbr)) states.add(abbr);
      else if (US_STATE_NAMES.has(parts[1].toLowerCase())) {
        states.add(US_STATE_NAMES.get(parts[1].toLowerCase())!);
      }
    }
    const parsed = parseLocation(loc);
    if (parsed.state) states.add(parsed.state);
  }
  return { states, cities };
}

export function bucketForJob(
  job: Internship,
  preferredLocations: string[]
): LocationBucket {
  const parsed = parseLocation(job.location);
  const isOutsideUS = parsed.namesNonUS && !parsed.namesUS;
  if (isOutsideUS) return "world";
  const hints = preferredPlaceHints(preferredLocations);
  const lower = job.location.toLowerCase();
  if (parsed.state && hints.states.has(parsed.state)) return "near";
  for (const city of hints.cities) {
    if (city && lower.includes(city)) return "near";
  }
  if (job.remote || parsed.isRemote) return "remote";
  return "states";
}

/** Groups jobs into the near → remote → states → worldwide order,
 *  keeping each group's internal (match-score) order. Empty groups
 *  are dropped. */
export function groupJobsByLocationBucket<T extends Internship>(
  jobs: T[],
  preferredLocations: string[]
): { bucket: LocationBucket; jobs: T[] }[] {
  const groups = new Map<LocationBucket, T[]>(
    BUCKET_ORDER.map((b) => [b, []])
  );
  for (const job of jobs) {
    groups.get(bucketForJob(job, preferredLocations))!.push(job);
  }
  return BUCKET_ORDER.map((bucket) => ({
    bucket,
    jobs: groups.get(bucket)!,
  })).filter((g) => g.jobs.length > 0);
}
