import { PhdSearchParams, RawPhdListing } from '@/types';
import {
    classifyPhdType,
    expandTopicTerms,
    extractDeadline,
    extractFunding,
    looksLikePhdListing,
} from '@/lib/phd-classifier';

export interface BasePhdAdapter {
    readonly name: string;
    readonly baseUrl: string;
    isAvailable(): Promise<boolean>;
    search(params: PhdSearchParams): Promise<RawPhdListing[]>;
}

const BROWSER_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function stripHtml(html: string): string {
    return html
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * jobs.ac.uk HTML Search Adapter — verified live source for UK & international PhD studentships.
 */
export class JobsAcUkPhdAdapter implements BasePhdAdapter {
    readonly name = 'jobs-ac-uk';
    readonly baseUrl = 'https://www.jobs.ac.uk';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const seen = new Set<string>();
        const terms = expandTopicTerms(params.topics).slice(0, 3);
        const queries = terms.length > 0 ? terms.map(t => `phd ${t}`) : ['phd studentship'];
        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 40;

        for (const q of queries) {
            if (results.length >= maxResults) break;
            try {
                const url = `${this.baseUrl}/search/?keywords=${encodeURIComponent(q)}&jobType=phds`;
                const response = await fetch(url, {
                    signal: AbortSignal.timeout(20000),
                    headers: {
                        'User-Agent': BROWSER_UA,
                        Accept: 'text/html,application/xhtml+xml',
                        'Accept-Language': 'en-US,en;q=0.9',
                    },
                });

                if (!response.ok) {
                    console.warn(`[jobs.ac.uk] HTTP ${response.status} for "${q}"`);
                    continue;
                }

                const html = await response.text();
                const chunks = html.split('<div class="j-search-result__result');

                for (let i = 1; i < chunks.length; i++) {
                    if (results.length >= maxResults) break;
                    const block = chunks[i];

                    const linkMatch = block.match(/<a[^>]*href="(\/job\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
                    if (!linkMatch) continue;

                    const href = `${this.baseUrl}${linkMatch[1]}`;
                    const title = stripHtml(linkMatch[2]);
                    if (!title || seen.has(href)) continue;

                    // Keep only actual PhD / doctoral listings
                    if (!looksLikePhdListing(title, '')) continue;

                    const empMatch = block.match(/j-search-result__employer[^>]*>([\s\S]*?)<\/div>/i);
                    const institution = empMatch ? stripHtml(empMatch[1]) : 'University';

                    const deptMatch = block.match(/j-search-result__department[^>]*>([\s\S]*?)<\/div>/i);
                    const department = deptMatch ? stripHtml(deptMatch[1]) : '';

                    const locMatch = block.match(/Location:\s*([^<]+)/i);
                    const location = locMatch ? stripHtml(locMatch[1]) : 'United Kingdom';

                    const salaryMatch = block.match(/<strong>Salary:\s*<\/strong>([\s\S]*?)<\/div>/i);
                    const funding = salaryMatch ? stripHtml(salaryMatch[1]) : undefined;

                    const closeMatch = block.match(/Closes<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/i);
                    const deadlineRaw = closeMatch ? stripHtml(closeMatch[1]) : undefined;

                    let deadline = deadlineRaw;
                    if (deadlineRaw) {
                        const withYear = `${deadlineRaw} ${new Date().getFullYear()}`;
                        const parsed = new Date(withYear);
                        if (!isNaN(parsed.getTime())) {
                            // If date already passed this year, assume next year
                            if (parsed.getTime() < Date.now() - 86400000 * 60) {
                                parsed.setFullYear(parsed.getFullYear() + 1);
                            }
                            deadline = parsed.toISOString().split('T')[0];
                        }
                    }

                    seen.add(href);
                    results.push({
                        externalId: `jobsacuk-${linkMatch[1].split('/')[2] || Date.now()}`,
                        title,
                        institution,
                        phdType: classifyPhdType(title, institution, department),
                        description: department ? `Department: ${department}` : '',
                        location,
                        url: href,
                        researchArea: q.replace(/^phd\s+/i, '') || undefined,
                        funding,
                        deadline,
                        postedAt: new Date(),
                        source: this.name,
                    });
                }
            } catch (error) {
                console.warn(`[jobs.ac.uk] Error for "${q}":`, error instanceof Error ? error.message : error);
            }
        }

        console.log(`[jobs.ac.uk] Found ${results.length} PhD listings`);
        return results;
    }
}

/**
 * AcademicTransfer Adapter — official Netherlands university & research institute PhD portal.
 */
export class AcademicTransferPhdAdapter implements BasePhdAdapter {
    readonly name = 'academictransfer';
    readonly baseUrl = 'https://www.academictransfer.com';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const seen = new Set<string>();
        const terms = expandTopicTerms(params.topics).slice(0, 3);
        const queries = terms.length > 0 ? terms.map(t => `phd ${t}`) : ['phd'];
        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 40;

        for (const q of queries) {
            if (results.length >= maxResults) break;
            try {
                const url = `${this.baseUrl}/en/jobs/?q=${encodeURIComponent(q)}`;
                const response = await fetch(url, {
                    signal: AbortSignal.timeout(20000),
                    headers: {
                        'User-Agent': BROWSER_UA,
                        Accept: 'text/html,application/xhtml+xml',
                    },
                });

                if (!response.ok) {
                    console.warn(`[AcademicTransfer] HTTP ${response.status} for "${q}"`);
                    continue;
                }

                const html = await response.text();
                const articles = html.match(/<article[^>]*>[\s\S]*?<\/article>/gi) || [];

                for (const block of articles) {
                    if (results.length >= maxResults) break;

                    const linkMatch = block.match(/href="(\/en\/jobs\/\d+\/[^"]+)"/i);
                    const titleMatch = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
                    if (!linkMatch || !titleMatch) continue;

                    const href = `${this.baseUrl}${linkMatch[1]}`;
                    const title = stripHtml(titleMatch[1]);
                    if (!title || seen.has(href)) continue;

                    const descMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
                    const description = descMatch ? stripHtml(descMatch[1]) : '';
                    if (!looksLikePhdListing(title, description)) continue;

                    // Try to pull employer name from alt text or footer span
                    const imgAlt = block.match(/alt="([^"]+)"/i);
                    const institution = imgAlt && imgAlt[1].trim().length > 2
                        ? stripHtml(imgAlt[1])
                        : 'Dutch University / Research Institute';

                    seen.add(href);
                    results.push({
                        externalId: `at-${linkMatch[1].split('/')[3] || Date.now()}`,
                        title,
                        institution,
                        phdType: classifyPhdType(title, institution, description),
                        description: description.slice(0, 2000),
                        location: 'Netherlands',
                        url: href,
                        researchArea: q.replace(/^phd\s+/i, '') || undefined,
                        funding: extractFunding(description),
                        deadline: extractDeadline(description),
                        postedAt: new Date(),
                        source: this.name,
                    });
                }
            } catch (error) {
                console.warn(`[AcademicTransfer] Error for "${q}":`, error instanceof Error ? error.message : error);
            }
        }

        console.log(`[AcademicTransfer] Found ${results.length} PhD listings`);
        return results;
    }
}

/**
 * EURAXESS Adapter (best-effort; site occasionally blocks automated fetches with 403).
 */
export class EuraxessPhdAdapter implements BasePhdAdapter {
    readonly name = 'euraxess';
    readonly baseUrl = 'https://euraxess.ec.europa.eu';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const terms = expandTopicTerms(params.topics).slice(0, 2);
        const query = terms[0] ? `${terms[0]} PhD` : 'PhD';

        try {
            const url = `${this.baseUrl}/jobs/search?keywords=${encodeURIComponent(query)}`;
            const response = await fetch(url, {
                signal: AbortSignal.timeout(12000),
                headers: {
                    'User-Agent': BROWSER_UA,
                    Accept: 'text/html,application/xhtml+xml',
                },
            });
            if (!response.ok) {
                console.warn(`[EURAXESS] Skipped (HTTP ${response.status} — bot protection)`);
                return results;
            }
            const html = await response.text();
            const articles = html.match(/<article[^>]*>[\s\S]*?<\/article>/gi) || [];
            for (const block of articles.slice(0, 25)) {
                const linkMatch = block.match(/<a[^>]*href="([^"]*\/jobs\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
                if (!linkMatch) continue;
                const href = linkMatch[1].startsWith('http') ? linkMatch[1] : `${this.baseUrl}${linkMatch[1]}`;
                const title = stripHtml(linkMatch[2]);
                if (!title) continue;
                const orgMatch = block.match(/ecl-content-block__primary-meta-item[^>]*>([\s\S]*?)<\/li>/i);
                const institution = orgMatch ? stripHtml(orgMatch[1]) : 'European Research Institution';
                const descMatch = block.match(/ecl-content-block__description[^>]*>([\s\S]*?)<\/div>/i);
                const description = descMatch ? stripHtml(descMatch[1]) : '';
                results.push({
                    externalId: `euraxess-${href.split('/').pop() || Date.now()}`,
                    title,
                    institution,
                    phdType: classifyPhdType(title, institution, description),
                    description: description.slice(0, 2000),
                    location: 'Europe',
                    url: href,
                    researchArea: terms[0],
                    funding: extractFunding(description),
                    deadline: extractDeadline(block),
                    postedAt: new Date(),
                    source: this.name,
                });
            }
        } catch (error) {
            console.warn(`[EURAXESS] Skipped:`, error instanceof Error ? error.message : error);
        }

        return results;
    }
}
