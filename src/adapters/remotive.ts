import { BaseJobAdapter } from './base';
import { JobSearchParams, RawJobListing } from '@/types';
import { detectVisaSponsorship } from '@/lib/visa-detector';
import { ProfileExpander } from '@/services/profile-expander';

/**
 * Remotive API Adapter
 * 
 * Free API for remote tech jobs. No authentication required.
 * Endpoint: https://remotive.com/api/remote-jobs
 * 
 * Great for discovering remote-first positions globally.
 */

interface RemotiveJob {
    id: number;
    url: string;
    title: string;
    company_name: string;
    company_logo: string;
    category: string;
    tags: string[];
    job_type: string;
    publication_date: string;
    candidate_required_location: string;
    salary: string;
    description: string;
}

interface RemotiveResponse {
    'job-count': number;
    jobs: RemotiveJob[];
}

export class RemotiveAdapter extends BaseJobAdapter {
    readonly name = 'remotive';
    readonly baseUrl = 'https://remotive.com';
    protected override readonly rateLimitRequests = 3;
    protected override readonly rateLimitPerSeconds = 5;

    async isAvailable(): Promise<boolean> {
        return true; // Free, no API key needed
    }

    async search(params: JobSearchParams): Promise<RawJobListing[]> {
        const jobs: RawJobListing[] = [];
        const seenIds = new Set<string>();

        console.log(`[Remotive] Starting remote job search for: ${params.titles.join(', ')}`);

        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 200;

        for (const title of params.titles) {
            if (jobs.length >= maxResults) break;

            try {
                // Search with the title keyword
                const searchUrl = this.buildSearchUrl(title);
                console.log(`[Remotive] Fetching: ${title}`);

                const response = await this.rateLimitedFetch(searchUrl, {
                    headers: {
                        'Accept': 'application/json',
                    },
                });

                if (!response.ok) {
                    console.warn(`[Remotive] HTTP ${response.status} for "${title}"`);
                    continue;
                }

                const data = await response.json() as RemotiveResponse;

                if (!data.jobs || !Array.isArray(data.jobs)) {
                    console.warn(`[Remotive] No jobs array in response for "${title}"`);
                    continue;
                }

                console.log(`[Remotive] Got ${data.jobs.length} raw results for "${title}"`);

                // Filter jobs that match the profile
                for (const rawJob of data.jobs) {
                    if (jobs.length >= maxResults) break;

                    const externalId = `remotive-${rawJob.id}`;
                    if (seenIds.has(externalId)) continue;

                    // Check if job title matches expanded profile
                    if (!ProfileExpander.matches(rawJob.title, title)) continue;

                    // Check location filter if specified
                    const requiredLocation = rawJob.candidate_required_location || '';
                    if (params.locations.length > 0 && !params.remoteOnly) {
                        const locationMatch = params.locations.some(loc =>
                            requiredLocation.toLowerCase().includes(loc.toLowerCase()) ||
                            loc.toLowerCase() === 'remote'
                        );
                        if (!locationMatch) continue;
                    }

                    // Clean description for visa detection (strip HTML)
                    const cleanDesc = this.cleanDescription(rawJob.description || '');
                    const parsedDate = rawJob.publication_date ? new Date(rawJob.publication_date) : new Date();

                    seenIds.add(externalId);
                    jobs.push({
                        externalId,
                        title: rawJob.title,
                        company: rawJob.company_name,
                        description: cleanDesc.substring(0, 2000),
                        location: requiredLocation || 'Remote',
                        url: rawJob.url,
                        postedAt: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
                        salary: rawJob.salary || undefined,
                        source: this.name,
                        visaSponsorship: detectVisaSponsorship(cleanDesc, rawJob.tags),
                    });
                }

                console.log(`[Remotive] After filtering "${title}": ${jobs.length} total jobs`);

            } catch (error) {
                console.error(`[Remotive] Error fetching "${title}":`, error);
            }

            // Pause between searches
            await new Promise(r => setTimeout(r, 1000));
        }

        console.log(`[Remotive] Search complete. Total unique jobs: ${jobs.length}`);
        return jobs;
    }

    private buildSearchUrl(keyword: string): string {
        const params = new URLSearchParams({
            search: keyword,
            limit: '100',
        });

        return `${this.baseUrl}/api/remote-jobs?${params.toString()}`;
    }
}
