import { PhdSearchParams, RawPhdListing } from '@/types';
import { BasePhdAdapter } from './academic-portals';
import {
    classifyPhdType,
    expandTopicTerms,
    extractDeadline,
    extractFunding,
    looksLikePhdListing,
} from '@/lib/phd-classifier';

const BROWSER_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function cleanText(text: string): string {
    return text
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function parseLinkedInCards(html: string, fallbackLocation: string, researchArea?: string): RawPhdListing[] {
    const out: RawPhdListing[] = [];
    const cards = html.match(/<li[^>]*>[\s\S]*?<div[^>]*class="[^"]*base-card[^"]*"[\s\S]*?<\/li>/gi) || [];

    for (const card of cards) {
        const titleMatch = card.match(/<h3[^>]*class="[^"]*base-search-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i);
        const urlMatch = card.match(/href="(https:\/\/[^"]*linkedin\.com\/jobs\/view\/[^"]+)"/i);
        if (!titleMatch || !urlMatch) continue;

        const title = cleanText(titleMatch[1]);
        const url = urlMatch[1].split('?')[0];
        if (!title || !url) continue;

        const companyMatch =
            card.match(/<h4[^>]*class="[^"]*base-search-card__subtitle[^"]*"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i) ||
            card.match(/<h4[^>]*class="[^"]*base-search-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i);
        const institution = companyMatch ? cleanText(companyMatch[1]) : 'Unknown Institution';

        const locMatch = card.match(/<span[^>]*class="[^"]*job-search-card__location[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
        const location = locMatch ? cleanText(locMatch[1]) : fallbackLocation;

        const dateMatch = card.match(/<time[^>]*datetime="([^"]+)"/i);
        const postedAt = dateMatch ? new Date(dateMatch[1]) : new Date();

        const idMatch = url.match(/(\d{7,})/);
        const externalId = `li-phd-${idMatch ? idMatch[1] : Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        out.push({
            externalId,
            title,
            institution,
            phdType: classifyPhdType(title, institution, ''),
            description: '',
            location,
            url,
            researchArea,
            postedAt: isNaN(postedAt.getTime()) ? new Date() : postedAt,
            source: 'linkedin',
        });
    }

    return out;
}

/**
 * LinkedIn PhD Adapter — fetches BOTH Industrial PhDs and Academic/University PhDs directly
 * via LinkedIn's public guest search API WITHOUT forcing the remote filter (f_WT=2),
 * which previously filtered out almost every doctoral position.
 */
export class LinkedInPhdAdapter implements BasePhdAdapter {
    readonly name = 'linkedin';
    readonly baseUrl = 'https://www.linkedin.com';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const seenUrls = new Set<string>();
        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 60;

        // Split compound topics like "Immunology/Oncology" -> ["Immunology", "Oncology"]
        const topics = expandTopicTerms(params.topics).slice(0, 2);

        // Don't force "Remote" for PhDs — most PhDs are onsite at universities/companies
        const nonRemoteLocations = params.locations.filter(l => l.trim().toLowerCase() !== 'remote');
        const locations = nonRemoteLocations.length > 0
            ? nonRemoteLocations.slice(0, 3)
            : ['Europe', 'United States', 'United Kingdom'];

        const queryPlan: Array<{ keyword: string; area?: string }> = [];
        if (topics.length > 0) {
            for (const topic of topics) {
                queryPlan.push({ keyword: `PhD ${topic}`, area: topic });
                queryPlan.push({ keyword: `Industrial PhD ${topic}`, area: topic });
            }
        }
        // Always include broad industrial & doctoral queries so both tabs get real hits
        queryPlan.push({ keyword: 'Industrial PhD', area: topics[0] });
        queryPlan.push({ keyword: 'PhD candidate', area: topics[0] });

        for (const loc of locations) {
            for (const { keyword, area } of queryPlan) {
                if (results.length >= maxResults) break;

                try {
                    const searchParams = new URLSearchParams({
                        keywords: keyword,
                        location: loc,
                        start: '0',
                    });
                    const url = `${this.baseUrl}/jobs-guest/jobs/api/seeMoreJobPostings/search?${searchParams.toString()}`;
                    const response = await fetch(url, {
                        signal: AbortSignal.timeout(15000),
                        headers: {
                            'User-Agent': BROWSER_UA,
                            Accept: 'text/html,application/xhtml+xml',
                            'Accept-Language': 'en-US,en;q=0.9',
                        },
                    });

                    if (!response.ok) {
                        console.warn(`[LinkedIn-PhD] HTTP ${response.status} for "${keyword}" in ${loc}`);
                        continue;
                    }

                    const html = await response.text();
                    const cards = parseLinkedInCards(html, loc, area);
                    let added = 0;

                    for (const card of cards) {
                        if (results.length >= maxResults) break;
                        if (seenUrls.has(card.url)) continue;
                        if (!looksLikePhdListing(card.title, card.description)) continue;

                        if (params.phdTypes && params.phdTypes.length > 0 && card.phdType && !params.phdTypes.includes(card.phdType)) {
                            continue;
                        }

                        seenUrls.add(card.url);
                        results.push(card);
                        added++;
                    }
                    console.log(`[LinkedIn-PhD] "${keyword}" in ${loc}: ${added} PhDs kept (of ${cards.length} cards)`);
                } catch (error) {
                    console.warn(`[LinkedIn-PhD] Error for "${keyword}" in ${loc}:`, error instanceof Error ? error.message : error);
                }

                // Gentle pause between requests to avoid 429s
                await new Promise(r => setTimeout(r, 400));
            }
        }

        console.log(`[LinkedIn-PhD] Total PhD listings found: ${results.length}`);
        return results;
    }
}

/**
 * Arbeitnow Direct PhD Scan — reads the public JSON API directly for PhD/Doctoral/Doktorand roles
 * without ProfileExpander filtering them out.
 */
export class ArbeitnowPhdAdapter implements BasePhdAdapter {
    readonly name = 'arbeitnow';
    readonly baseUrl = 'https://www.arbeitnow.com';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const seen = new Set<string>();
        const topicTerms = expandTopicTerms(params.topics).map(t => t.toLowerCase());
        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 30;

        let nextUrl: string | null = `${this.baseUrl}/api/job-board-api`;
        for (let page = 1; page <= 4 && nextUrl && results.length < maxResults; page++) {
            try {
                const response = await fetch(nextUrl, {
                    signal: AbortSignal.timeout(15000),
                    headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
                });
                if (!response.ok) break;

                const data = (await response.json()) as {
                    data?: Array<{
                        slug: string;
                        company_name: string;
                        title: string;
                        description: string;
                        remote: boolean;
                        url: string;
                        location: string;
                        created_at: number;
                    }>;
                    links?: { next?: string | null };
                };

                const items = data.data || [];
                for (const item of items) {
                    if (results.length >= maxResults) break;
                    const desc = cleanText(item.description || '');
                    if (!looksLikePhdListing(item.title || '', desc)) continue;
                    if (seen.has(item.slug)) continue;

                    const phdType = classifyPhdType(item.title || '', item.company_name || '', desc);
                    if (params.phdTypes && params.phdTypes.length > 0 && !params.phdTypes.includes(phdType)) {
                        continue;
                    }

                    // Soft topic tag match (still keep industrial PhDs even if broad)
                    const textLower = `${item.title} ${desc}`.toLowerCase();
                    const matchedTopic = topicTerms.find(t => textLower.includes(t));

                    seen.add(item.slug);
                    results.push({
                        externalId: `arbeitnow-phd-${item.slug}`,
                        title: item.title,
                        institution: item.company_name || 'Unknown',
                        phdType,
                        description: desc.slice(0, 2000),
                        location: item.remote ? `${item.location || 'Europe'} (Remote)` : (item.location || 'Europe'),
                        url: item.url,
                        researchArea: matchedTopic || undefined,
                        funding: extractFunding(desc),
                        deadline: extractDeadline(desc),
                        postedAt: item.created_at ? new Date(item.created_at * 1000) : new Date(),
                        source: this.name,
                    });
                }

                nextUrl = data.links?.next || null;
            } catch (error) {
                console.warn(`[Arbeitnow-PhD] Page ${page} failed:`, error instanceof Error ? error.message : error);
                break;
            }
        }

        console.log(`[Arbeitnow-PhD] Found ${results.length} PhD listings`);
        return results;
    }
}

/**
 * Remotive Direct PhD Scan — lightweight check for remote PhD / Doctoral roles.
 */
export class RemotivePhdAdapter implements BasePhdAdapter {
    readonly name = 'remotive';
    readonly baseUrl = 'https://remotive.com';

    async isAvailable(): Promise<boolean> {
        return true;
    }

    async search(params: PhdSearchParams): Promise<RawPhdListing[]> {
        const results: RawPhdListing[] = [];
        const seen = new Set<string>();

        for (const query of ['PhD', 'doctoral']) {
            try {
                const url = `${this.baseUrl}/api/remote-jobs?search=${encodeURIComponent(query)}&limit=50`;
                const response = await fetch(url, {
                    signal: AbortSignal.timeout(12000),
                    headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
                });
                if (!response.ok) continue;

                const data = (await response.json()) as {
                    jobs?: Array<{
                        id: number;
                        url: string;
                        title: string;
                        company_name: string;
                        candidate_required_location: string;
                        publication_date: string;
                        salary: string;
                        description: string;
                    }>;
                };

                for (const job of data.jobs || []) {
                    const desc = cleanText(job.description || '');
                    if (!looksLikePhdListing(job.title || '', desc)) continue;
                    const id = `remotive-phd-${job.id}`;
                    if (seen.has(id)) continue;

                    const phdType = classifyPhdType(job.title || '', job.company_name || '', desc);
                    if (params.phdTypes && params.phdTypes.length > 0 && !params.phdTypes.includes(phdType)) {
                        continue;
                    }

                    seen.add(id);
                    results.push({
                        externalId: id,
                        title: job.title,
                        institution: job.company_name || 'Remote Organization',
                        phdType,
                        description: desc.slice(0, 2000),
                        location: job.candidate_required_location || 'Remote',
                        url: job.url,
                        funding: job.salary || extractFunding(desc),
                        deadline: extractDeadline(desc),
                        postedAt: job.publication_date ? new Date(job.publication_date) : new Date(),
                        source: this.name,
                    });
                }
            } catch (error) {
                console.warn(`[Remotive-PhD] "${query}" failed:`, error instanceof Error ? error.message : error);
            }
        }

        console.log(`[Remotive-PhD] Found ${results.length} PhD listings`);
        return results;
    }
}
