// Parses a Google (Firecrawl) search result for a linkedin.com/in profile
// into a row matching the "LinkedIn Database(Chatgpt)" sheet schema:
//   Name | Role/Education | City | Background/University | Certifications | LinkedIn URL | Contact | Status
//
// Everything is derived from the SERP title + snippet, because LinkedIn
// profile pages themselves cannot be scraped (login-walled / bot-blocked).

export const SHEET_COLUMNS = [
  "Name",
  "Role/Education",
  "City",
  "Background/University",
  "Certifications",
  "LinkedIn URL",
  "Contact",
  "Status",
] as const;

export type Row = {
  name: string;
  role: string;
  city: string;
  background: string;
  certifications: string;
  url: string;
  contact: string;
  status: string;
};

export type SearchResult = { url: string; title: string; description: string };

// Known S&C / sports-science certifications, matched as whole tokens in text.
const CERTS = [
  "CSCS", "RSCC", "CPSS", "TSAC-F", "NSCA-CPT", "NSCA",
  "ASCA", "IUSCA", "UKSCA",
  "ACSM", "ACSM-CPT",
  "ISAK", "EXOS", "USAW", "ESSA",
  "PES", "CES", "CPT", "NASM", "ISSA", "ACE",
  "DPT", "K11", "FMS", "SFMA", "SAI",
];

// Degree / education tokens that signal an academic background.
const DEGREE_RE =
  /\b(B\.?Sc|M\.?Sc|BPES|MPES|MPEd|MPE|BPEd|BPE|B\.?P\.?Ed|M\.?P\.?Ed|PhD|Ph\.?D|MBA|BPT|MPT|DPT|Bachelor|Master|Diploma|PG\s?Diploma)\b[^.,|·•()\n]{0,60}/gi;

// A pragmatic list of Indian cities/regions we may spot in a snippet.
const CITIES = [
  "Mumbai", "Delhi", "New Delhi", "Bengaluru", "Bangalore", "Hyderabad",
  "Chennai", "Kolkata", "Pune", "Ahmedabad", "Surat", "Jaipur", "Lucknow",
  "Kanpur", "Nagpur", "Indore", "Bhopal", "Visakhapatnam", "Vizag",
  "Patna", "Vadodara", "Ghaziabad", "Ludhiana", "Coimbatore", "Kochi",
  "Cochin", "Chandigarh", "Gurugram", "Gurgaon", "Noida", "Bhubaneswar",
  "Guwahati", "Thiruvananthapuram", "Mysuru", "Mysore", "Mangalore",
  "Mangaluru", "Nashik", "Goa", "Assam", "Kerala", "Punjab", "Gujarat",
  "Rajasthan", "Manipur", "Haryana",
];

// LinkedIn country subdomain -> country label, used as a fallback for City.
const SUBDOMAIN_COUNTRY: Record<string, string> = {
  in: "India",
  ae: "UAE",
  au: "Australia",
  uk: "UK",
  gb: "UK",
  us: "USA",
  ca: "Canada",
  sg: "Singapore",
  qa: "Qatar",
};

function cleanUrl(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.origin}${u.pathname}`.replace(/\/$/, "");
  } catch {
    return raw.trim();
  }
}

function subdomainCountry(url: string): string {
  const m = url.match(/^https?:\/\/([a-z]{2})\.linkedin\.com/i);
  return m ? SUBDOMAIN_COUNTRY[m[1].toLowerCase()] ?? "" : "";
}

// Title looks like: "Firstname Lastname - Headline - Company | LinkedIn"
// sometimes "Firstname Lastname | Headline" or "Name - email@x.com - LinkedIn".
// Name is whatever precedes the FIRST separator ( - , – , — , | or · ).
function splitTitle(title: string): { name: string; headline: string } {
  const cleaned = title
    .replace(/\s*[|\-–—]\s*LinkedIn\s*$/i, "")
    .replace(/\s*\.{3}$/, "")
    .trim();
  const sep = cleaned.match(/\s+[-–—|·]\s+/);
  if (!sep || sep.index === undefined) return { name: cleaned, headline: "" };
  const name = cleaned.slice(0, sep.index).trim();
  const headline = cleaned.slice(sep.index + sep[0].length).trim();
  return { name, headline };
}

function findCerts(text: string): string {
  const found: string[] = [];
  for (const c of CERTS) {
    const re = new RegExp(`(?<![A-Za-z0-9])${c.replace(/[-]/g, "\\-")}(?![A-Za-z0-9])`, "i");
    if (re.test(text) && !found.some((f) => f.toUpperCase() === c.toUpperCase())) {
      found.push(c);
    }
  }
  return found.join(", ");
}

function findBackground(text: string): string {
  const eduMatch = text.match(/Education:\s*([^·•|\n]+)/i);
  if (eduMatch) return eduMatch[1].trim().replace(/\s+/g, " ").slice(0, 120);
  const degrees = text.match(DEGREE_RE);
  if (degrees) {
    return Array.from(new Set(degrees.map((d) => d.trim().replace(/\s+/g, " "))))
      .slice(0, 2)
      .join("; ")
      .slice(0, 120);
  }
  return "";
}

function findCity(text: string): string {
  for (const city of CITIES) {
    const re = new RegExp(`\\b${city}\\b`, "i");
    if (re.test(text)) return city;
  }
  return "";
}

function findContact(text: string): string {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  if (email) return email[0];
  const phone = text.match(/(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/);
  if (phone) return phone[0].trim();
  return "";
}

export function parseResult(r: SearchResult): Row {
  const url = cleanUrl(r.url);
  const { name, headline } = splitTitle(r.title || "");
  const text = `${r.title} ${r.description}`;

  // Role/Education: headline from the title, falling back to the first
  // sentence of the snippet.
  let role = headline;
  if (!role && r.description) {
    role = r.description.split(/[.·•]/)[0].trim();
  }
  role = role.replace(/\s+/g, " ").slice(0, 160);

  const city = findCity(text) || subdomainCountry(url);

  return {
    name: name || "(unknown)",
    role,
    city,
    background: findBackground(r.description) || findBackground(text),
    certifications: findCerts(text),
    url,
    contact: findContact(r.title), // only trust contact info leaked into the title
    status: "",
  };
}

export function rowToArray(row: Row): string[] {
  return [
    row.name,
    row.role,
    row.city,
    row.background,
    row.certifications,
    row.url,
    row.contact,
    row.status,
  ];
}

// Normalized key for de-duplication: the linkedin vanity/handle path.
export function urlKey(url: string): string {
  const m = url.match(/linkedin\.com\/in\/([^/?#]+)/i);
  return m ? m[1].toLowerCase() : cleanUrl(url).toLowerCase();
}
