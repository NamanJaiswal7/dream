import crypto from 'crypto';

/**
 * Generate a deduplication hash for a job (server-only, uses Node crypto).
 */
export function generateJobHash(title: string, company: string, description: string): string {
    const normalizedTitle = title.toLowerCase().trim();
    const normalizedCompany = company.toLowerCase().trim();
    // Use first 500 chars of description to avoid minor changes causing different hashes
    const normalizedDescription = description.toLowerCase().trim().slice(0, 500);

    const content = `${normalizedTitle}|${normalizedCompany}|${normalizedDescription}`;
    return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}

/**
 * Normalize a PEM private key from environment variables.
 * Handles Windows CRLF line endings, surrounding quotes, and literal `\n` escapes.
 */
export function normalizePrivateKey(raw?: string): string | undefined {
    if (!raw) return undefined;
    let key = raw.trim();
    if (
        (key.startsWith('"') && key.endsWith('"')) ||
        (key.startsWith("'") && key.endsWith("'"))
    ) {
        key = key.slice(1, -1);
    }
    return key.replace(/\r\n/g, '\n').replace(/\\n/g, '\n');
}
