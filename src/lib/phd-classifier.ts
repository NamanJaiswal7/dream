import { PhdType } from '@/types';

/**
 * Classifies a PhD opportunity as either 'industrial_phd' or 'academic_phd'
 * based on title, institution, and description signals.
 */

const INDUSTRIAL_PATTERNS: RegExp[] = [
    /\bindustrial\s+ph\.?d\.?/i,
    /\bindustry\s+ph\.?d\.?/i,
    /\bindustrial\s+doctorat(e|al)/i,
    /\bcompany[-\s]sponsored\s+ph\.?d/i,
    /\bcifre\b/i,
    /\bmsca\s+(dn|itn|cofund)/i,
    /\bmarie\s+(sk[łl]odowska[-\s])?curie\b/i,
    /\bjoint\s+ph\.?d\b/i,
    /\bcorporate\s+ph\.?d\b/i,
    /\bph\.?d\.?\s+(in\s+)?industry\b/i,
    /\bin\s+collaboration\s+with\s+(industry|a\s+company|corporate)/i,
    /\bdual\s+doctorat/i,
    /\bapplied\s+research\s+ph\.?d/i,
    /\bph\.?d\.?\s+(intern|fellowship|scientist|researcher)\s+at\s+(?!university|college|institute|school)/i,
    /\b(pharma|biotech|gmbh|ag|inc\.?|ltd\.?|corp\.?|labs\s+inc|novartis|roche|pfizer|sanofi|astrazeneca|bayer|merck|siemens|bosch|philips|ericsson|nokia|google|meta|microsoft|amazon|apple|nvidia|ibm|intel|asml)\b/i,
];

const ACADEMIC_INSTITUTION_PATTERNS: RegExp[] = [
    /\buniversity\b/i,
    /\buniversit[äaéèey]/i,
    /\buniv\b/i,
    /\bcollege\b/i,
    /\binstitute\b/i,
    /\binstitut\b/i,
    /\bmax\s+planck\b/i,
    /\bfraunhofer\b/i,
    /\bcnrs\b/i,
    /\binria\b/i,
    /\bepfl\b/i,
    /\beth\s+z[üu]rich\b/i,
    /\bschool\s+of\b/i,
    /\bfaculty\s+of\b/i,
    /\bdepartment\s+of\b/i,
    /\bmedical\s+center\b/i,
    /\bmedical\s+centre\b/i,
    /\bumc\b/i,
    /\bhospital\b/i,
    /\bacademy\b/i,
    /\bpolytechnic\b/i,
    /\bhochschule\b/i,
    /\bklinikum\b/i,
    /\bhelmholtz\b/i,
    /\bkarolinska\b/i,
    /\binserm\b/i,
    /\bphd\s+studentship\b/i,
];

export function classifyPhdType(
    title: string,
    institution: string,
    description: string = ''
): PhdType {
    const titleAndDesc = `${title} ${description}`;

    // Strong explicit industrial PhD phrases in title/description
    for (let i = 0; i < INDUSTRIAL_PATTERNS.length - 1; i++) {
        if (INDUSTRIAL_PATTERNS[i].test(titleAndDesc)) {
            return 'industrial_phd';
        }
    }

    const looksAcademic = ACADEMIC_INSTITUTION_PATTERNS.some(p => p.test(institution));
    const looksCorporate = INDUSTRIAL_PATTERNS[INDUSTRIAL_PATTERNS.length - 1].test(institution);

    if (looksCorporate && !looksAcademic) {
        return 'industrial_phd';
    }
    if (!looksAcademic && institution && institution !== 'See listing for University' && /\bph\.?d\.?|doctoral|doktorand/i.test(title)) {
        return 'industrial_phd';
    }

    return 'academic_phd';
}

export function looksLikePhdListing(title: string, description: string = ''): boolean {
    const t = title.toLowerCase();
    const d = description.toLowerCase();
    return (
        /\bph\.?d\.?\b/.test(t) ||
        /\bdoctoral\b/.test(t) ||
        /\bdoctorate\b/.test(t) ||
        /\bdoktorand/i.test(t) ||
        /\bpromovendus\b/i.test(t) ||
        /\bphd[-\s]?kandidaat\b/i.test(t) ||
        /\bstudentship\b/.test(t) ||
        /\bth[èe]se\b/i.test(t) ||
        /\bdoctorat\b/i.test(t) ||
        /\bdr\.\s*rer\.\s*nat\b/i.test(t) ||
        /\bearly[\s-]stage\s+researcher\b/.test(t) ||
        /\bindustrial\s+ph\.?d\b/.test(d) ||
        /\bdoctoral\s+(candidate|position|researcher|fellow)\b/.test(d) ||
        /\bmsca\s+(dn|itn)\b/.test(d)
    );
}

/**
 * Splits compound topics like "Immunology/Oncology" or "AI, ML & Robotics"
 * into clean individual search terms so external search APIs don't choke on slashes.
 */
export function expandTopicTerms(topics: string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of topics) {
        const parts = raw
            .split(/[\/,;&|]+/)
            .map(s => s.trim())
            .filter(s => s.length >= 2 && s.toLowerCase() !== 'and');
        for (const part of parts) {
            const key = part.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                out.push(part);
            }
        }
    }
    return out;
}

export function extractDeadline(text: string): string | undefined {
    if (!text) return undefined;
    const match = text.match(
        /(?:application\s+)?(?:deadline|closes)[:\s]+([A-Za-z0-9,./\-\s]{4,30})/i
    );
    if (!match) return undefined;
    const raw = match[1].trim().split(/[.\n;]/)[0].trim();
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
    }
    return raw.length <= 28 ? raw : undefined;
}

export function extractFunding(text: string): string | undefined {
    if (!text) return undefined;
    if (/\bfully\s+funded\b/i.test(text)) return 'Fully funded';
    const stipendMatch = text.match(
        /(?:stipend|salary|funding|remuneration)[:\s]+([^.\n;]{3,60})/i
    );
    if (stipendMatch) return stipendMatch[1].trim();
    return undefined;
}
