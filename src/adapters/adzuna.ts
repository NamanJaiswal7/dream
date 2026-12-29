import { BaseJobAdapter } from './base';
import { JobSearchParams, RawJobListing } from '@/types';
import { detectVisaSponsorship } from '@/lib/visa-detector';
import { ProfileExpander } from '@/services/profile-expander';

/**
 * Adzuna API Adapter
 * 
 * Large European job aggregator covering 10+ EU countries.
 * Requires free API credentials: ADZUNA_APP_ID and ADZUNA_APP_KEY
 * Sign up at: https://developer.adzuna.com/
 * 
 * Searches multiple European country endpoints for comprehensive coverage.
 */

interface AdzunaJob {
    id: string;
    title: string;
    description: string;
    redirect_url: string;
    created: string;
    company: {
        display_name: string;
    };
    location: {
        display_name: string;
        area: string[];
    };
    salary_min?: number;
    salary_max?: number;
    contract_time?: string;
    contract_type?: string;
    category?: {
        label: string;
        tag: string;
    };
}

interface AdzunaResponse {
    results: AdzunaJob[];
    count: number;
    mean: number;
}

// European country codes supported by Adzuna
const ADZUNA_COUNTRIES: Record<string, string> = {
    'gb': 'United Kingdom',
    'de': 'Germany',
    'fr': 'France',
    'nl': 'Netherlands',
    'at': 'Austria',
    'ch': 'Switzerland',
    'pl': 'Poland',
    'it': 'Italy',
    'es': 'Spain',
    'se': 'Sweden',
    'be': 'Belgium',
};

// Map location names to Adzuna country codes
const LOCATION_TO_COUNTRY_CODE: Record<string, string> = {
    'uk': 'gb',
    'united kingdom': 'gb',
    'england': 'gb',
    'germany': 'de',
    'france': 'fr',
    'netherlands': 'nl',
    'holland': 'nl',
    'austria': 'at',
    'switzerland': 'ch',
    'poland': 'pl',
    'italy': 'it',
    'spain': 'es',
    'sweden': 'se',
    'belgium': 'be',
    'europe': 'all',
    'european union': 'all',
    'eu': 'all',
    'remote': 'gb', // Default to GB for remote searches
    'lithuania': 'pl', // Closest available Adzuna market
};

export class AdzunaAdapter extends BaseJobAdapter {
    readonly name = 'adzuna';
    readonly baseUrl = 'https://api.adzuna.com/v1/api';
    protected override readonly rateLimitRequests = 5;
    protected override readonly rateLimitPerSeconds = 10;

    private appId: string = '';
    private appKey: string = '';

    async isAvailable(): Promise<boolean> {
        this.appId = process.env.ADZUNA_APP_ID || '';
        this.appKey = process.env.ADZUNA_APP_KEY || '';
        return !!(this.appId && this.appKey);
    }

    async search(params: JobSearchParams): Promise<RawJobListing[]> {
        const jobs: RawJobListing[] = [];
        const seenIds = new Set<string>();

        // Ensure credentials are loaded
        this.appId = process.env.ADZUNA_APP_ID || '';
        this.appKey = process.env.ADZUNA_APP_KEY || '';

        if (!this.appId || !this.appKey) {
            console.warn('[Adzuna] Missing API credentials (ADZUNA_APP_ID / ADZUNA_APP_KEY)');
            return jobs;
        }

        console.log(`[Adzuna] Starting European job search for: ${params.titles.join(', ')}`);

        const maxResults = params.maxResults && params.maxResults > 0 ? params.maxResults : 200;

        // Determine which countries to search
        const countryCodes = this.resolveCountryCodes(params.locations);

        for (const title of params.titles) {
            for (const countryCode of countryCodes) {
                if (jobs.length >= maxResults) break;

                const countryName = ADZUNA_COUNTRIES[countryCode] || countryCode;
                const maxPages = 3; // Up to 3 pages per country per title

                for (let page = 1; page <= maxPages; page++) {
                    if (jobs.length >= maxResults) break;

                    try {
                        const searchUrl = this.buildSearchUrl(countryCode, title, page);
                        console.log(`[Adzuna] Fetching ${countryName} page ${page}: "${title}"`);

                        const response = await this.rateLimitedFetch(searchUrl, {
                            headers: {
                                'Accept': 'application/json',
                            },
                        });

                        if (!response.ok) {
                            console.warn(`[Adzuna] ${countryName}: HTTP ${response.status}`);
                            break;
                        }

                        const data = await response.json() as AdzunaResponse;

                        if (!data.results || data.results.length === 0) {
                            console.log(`[Adzuna] ${countryName}: No more results on page ${page}`);
                            break;
                        }

                        let matchedOnPage = 0;
                        for (const rawJob of data.results) {
                            if (jobs.length >= maxResults) break;

                            const externalId = `adzuna-${countryCode}-${rawJob.id}`;
                            if (seenIds.has(externalId)) continue;

                            // Profile matching
                            if (!ProfileExpander.matches(rawJob.title, title)) continue;

                            const cleanDesc = this.cleanDescription(rawJob.description || '');
                            const parsedDate = rawJob.created ? new Date(rawJob.created) : new Date();

                            // Build salary string if available
                            let salary: string | undefined;
                            if (rawJob.salary_min || rawJob.salary_max) {
                                const parts: string[] = [];
                                if (rawJob.salary_min) parts.push(`${rawJob.salary_min}`);
                                if (rawJob.salary_max) parts.push(`${rawJob.salary_max}`);
                                salary = parts.join(' - ');
                            }

                            seenIds.add(externalId);
                            matchedOnPage++;
                            jobs.push({
                                externalId,
                                title: rawJob.title,
                                company: rawJob.company?.display_name || 'Unknown',
                                description: cleanDesc.substring(0, 2000),
                                location: rawJob.location?.display_name || countryName,
                                url: rawJob.redirect_url,
                                postedAt: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
                                salary,
                                source: this.name,
                                visaSponsorship: detectVisaSponsorship(cleanDesc),
                            });
                        }

                        console.log(`[Adzuna] ${countryName} page ${page}: ${matchedOnPage} matched (total: ${jobs.length})`);

                        // If fewer results than expected, no more pages
                        if (data.results.length < 50) break;

                    } catch (error) {
                        console.error(`[Adzuna] Error for "${title}" in ${countryName}:`, error);
                        break;
                    }

                    // Pause between pages
                    await new Promise(r => setTimeout(r, 500));
                }

                // Pause between countries
                await new Promise(r => setTimeout(r, 300));
            }
        }

        console.log(`[Adzuna] Search complete. Total unique jobs: ${jobs.length}`);
        return jobs;
    }

    private buildSearchUrl(countryCode: string, keyword: string, page: number): string {
        const params = new URLSearchParams({
            app_id: this.appId,
            app_key: this.appKey,
            what: keyword,
            results_per_page: '50',
            content_type: 'application/json',
            sort_by: 'date',
        });

        return `${this.baseUrl}/jobs/${countryCode}/search/${page}?${params.toString()}`;
    }

    /**
     * Resolve user-specified locations to Adzuna country codes
     */
    private resolveCountryCodes(locations: string[]): string[] {
        if (locations.length === 0) {
            // Default: search major European markets
            return ['gb', 'de', 'nl', 'fr', 'pl', 'se'];
        }

        const codes = new Set<string>();

        for (const location of locations) {
            const locLower = location.toLowerCase().trim();
            const code = LOCATION_TO_COUNTRY_CODE[locLower];

            if (code === 'all') {
                // Search all available countries
                return Object.keys(ADZUNA_COUNTRIES);
            }

            if (code) {
                codes.add(code);
            } else {
                // Try matching by country name in the ADZUNA_COUNTRIES map
                for (const [countryCode, countryName] of Object.entries(ADZUNA_COUNTRIES)) {
                    if (countryName.toLowerCase().includes(locLower) || locLower.includes(countryName.toLowerCase())) {
                        codes.add(countryCode);
                    }
                }
            }
        }

        // If no matches found, default to major markets
        if (codes.size === 0) {
            return ['gb', 'de', 'nl', 'fr'];
        }

        return Array.from(codes);
    }
}
