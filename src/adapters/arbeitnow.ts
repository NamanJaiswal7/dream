import { BaseJobAdapter } from './base';
import { JobSearchParams, RawJobListing } from '@/types';
import { ProfileExpander } from '@/services/profile-expander';

/**
 * Arbeitnow API Adapter
 * 
 * Free API for European tech jobs. No authentication required.
 * Endpoint: https://www.arbeitnow.com/api/job-board-api
 * 
 * Key advantage: Native `visa_sponsorship` boolean field — the strongest
 * and most reliable visa sponsorship signal across all adapters.
 * 
 * Supports pagination via `links.next`.
 */

interface ArbeitnowJob {
    slug: string;
    company_name: string;
    title: string;
    description: string;
    remote: boolean;
    url: string;
    tags: string[];
    job_types: string[];
    location: string;
    created_at: number; // Unix timestamp
    visa_sponsorship: boolean;
}

interface ArbeitnowResponse {
    data: ArbeitnowJob[];
    links: {
        first: string;
        last: string;
        prev: string | null;
        next: string | null;
    };
    meta: {
        current_page: number;
        from: number;
        last_page: number;
        path: string;
        per_page: number;
        to: number;
        total: number;
        terms: string;
        info: string;
    };
}

export class ArbeitnowAdapter extends BaseJobAdapter {
    readonly name = 'arbeitnow';
    readonly baseUrl = 'https://www.arbeitnow.com';
    protected override readonly rateLimitRequests = 3;
    protected override readonly rateLimitPerSeconds = 5;

    async isAvailable(): Promise<boolean> {
        return true; // Free, no API key needed
    }

    async search(params: JobSearchParams): Promise<RawJobListing[]> {
        const jobs: RawJobListing[] = [];
        const seenIds = new Set<string>();

        console.log(`[Arbeitnow] Starting European job search for: ${params.titles.join(', ')}`);

        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 200;
        const maxPages = 10; // Safety limit to avoid infinite pagination

        let nextUrl: string | null = `${this.baseUrl}/api/job-board-api`;
        let pageCount = 0;

        try {
            while (nextUrl && pageCount < maxPages && jobs.length < maxResults) {
                pageCount++;
                console.log(`[Arbeitnow] Fetching page ${pageCount}: ${nextUrl}`);

                const response = await this.rateLimitedFetch(nextUrl, {
                    headers: {
                        'Accept': 'application/json',
                    },
                });

                if (!response.ok) {
                    console.warn(`[Arbeitnow] HTTP ${response.status} on page ${pageCount}`);
                    break;
                }

                const data = await response.json() as ArbeitnowResponse;

                if (!data.data || !Array.isArray(data.data)) {
                    console.warn(`[Arbeitnow] No data array in response on page ${pageCount}`);
                    break;
                }

                console.log(`[Arbeitnow] Page ${pageCount}: ${data.data.length} raw jobs (total in API: ${data.meta?.total})`);

                let matchedOnPage = 0;
                for (const rawJob of data.data) {
                    if (jobs.length >= maxResults) break;

                    const externalId = `arbeitnow-${rawJob.slug}`;
                    if (seenIds.has(externalId)) continue;

                    // Check if job title matches any of the search titles
                    const matchesAnyTitle = params.titles.some(title =>
                        ProfileExpander.matches(rawJob.title, title)
                    );
                    if (!matchesAnyTitle) continue;

                    // Check location filter if specified
                    const jobLocation = rawJob.location || '';
                    if (params.locations.length > 0) {
                        const locationMatch = params.locations.some(loc => {
                            const locLower = loc.toLowerCase();
                            return (
                                jobLocation.toLowerCase().includes(locLower) ||
                                (locLower === 'remote' && rawJob.remote) ||
                                locLower.includes('europe') ||
                                locLower.includes('eu')
                            );
                        });
                        if (!locationMatch && !rawJob.remote) continue;
                    }

                    // Clean description
                    const cleanDesc = this.cleanDescription(rawJob.description || '');
                    const parsedDate = rawJob.created_at ? new Date(rawJob.created_at * 1000) : new Date();

                    seenIds.add(externalId);
                    matchedOnPage++;
                    jobs.push({
                        externalId,
                        title: rawJob.title,
                        company: rawJob.company_name,
                        description: cleanDesc.substring(0, 2000),
                        location: rawJob.remote ? `${jobLocation} (Remote)`.trim() : jobLocation,
                        url: rawJob.url,
                        postedAt: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
                        source: this.name,
                        // Native visa sponsorship flag — most reliable signal
                        visaSponsorship: rawJob.visa_sponsorship ? 'yes' : 'unknown',
                    });
                }

                console.log(`[Arbeitnow] Page ${pageCount}: ${matchedOnPage} matched (total: ${jobs.length})`);

                // Follow pagination
                nextUrl = data.links?.next || null;

                // Pause between pages
                await new Promise(r => setTimeout(r, 800));
            }
        } catch (error) {
            console.error(`[Arbeitnow] Error during fetch:`, error);
        }

        console.log(`[Arbeitnow] Search complete. Total unique jobs: ${jobs.length}`);
        return jobs;
    }
}
