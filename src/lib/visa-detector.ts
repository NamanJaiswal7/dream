import { VisaSponsorshipStatus } from '@/types';

/**
 * Visa Sponsorship Detector
 * 
 * Scans job description text and tags for visa sponsorship signals.
 * Returns 'yes', 'no', or 'unknown' based on keyword matching.
 */

// Positive signals — company offers visa sponsorship
const POSITIVE_PATTERNS: RegExp[] = [
    /visa\s+sponsorship\s+(available|provided|offered|included|possible)/i,
    /we\s+(sponsor|offer|provide)\s+(work\s+)?visas?/i,
    /work\s+permit\s+(provided|sponsored|assistance|support)/i,
    /relocation\s+(package|assistance|support)\s+(available|provided|included|offered)/i,
    /immigration\s+(support|assistance|sponsorship)/i,
    /visa\s+(support|assistance)\s+(available|provided|offered)/i,
    /sponsor(ing)?\s+(work\s+)?visa/i,
    /will\s+sponsor/i,
    /sponsorship\s+is\s+available/i,
    /open\s+to\s+(visa\s+)?sponsorship/i,
    /relocation\s+and\s+visa/i,
    /work\s+authorization\s+(will\s+be\s+)?sponsored/i,
    /eligible\s+for\s+visa\s+sponsorship/i,
    /visa_sponsorship/i,  // Common tag/field name
];

// Negative signals — company does NOT offer visa sponsorship
const NEGATIVE_PATTERNS: RegExp[] = [
    /no\s+visa\s+sponsorship/i,
    /visa\s+sponsorship\s+(is\s+)?not\s+(available|offered|provided)/i,
    /cannot\s+sponsor/i,
    /unable\s+to\s+sponsor/i,
    /do(es)?\s+not\s+sponsor/i,
    /won'?t\s+sponsor/i,
    /must\s+(be|already\s+be)\s+(legally\s+)?authorized\s+to\s+work/i,
    /must\s+have\s+(a\s+)?(valid\s+)?work\s+(permit|authorization|visa)/i,
    /no\s+(relocation|immigration)\s+(assistance|support|sponsorship)/i,
    /without\s+(visa\s+)?sponsorship/i,
    /not\s+eligible\s+for\s+(visa\s+)?sponsorship/i,
    /requires?\s+(existing\s+)?(work\s+)?authorization/i,
    /authorization\s+required/i,
    /no\s+sponsorship/i,
];

/**
 * Detect visa sponsorship status from job description and optional tags
 * 
 * Priority:
 * 1. Negative signals are checked first (more common and explicit)
 * 2. Positive signals checked next
 * 3. Falls back to 'unknown' if no signals found
 */
export function detectVisaSponsorship(
    description: string,
    tags?: string[]
): VisaSponsorshipStatus {
    const textToScan = [
        description,
        ...(tags || []),
    ].join(' ');

    if (!textToScan.trim()) {
        return 'unknown';
    }

    // Check for negative signals first (they are typically more explicit)
    for (const pattern of NEGATIVE_PATTERNS) {
        if (pattern.test(textToScan)) {
            return 'no';
        }
    }

    // Check for positive signals
    for (const pattern of POSITIVE_PATTERNS) {
        if (pattern.test(textToScan)) {
            return 'yes';
        }
    }

    return 'unknown';
}
