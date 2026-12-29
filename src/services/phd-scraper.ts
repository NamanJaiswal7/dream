import { getAllPhdAdapters } from '@/adapters/phd';
import { storageService } from '@/services/storage';
import { PhdPosition, PhdSearchParams, RawPhdListing } from '@/types';
import { normalizeLocation } from '@/lib/utils';
import { generateJobHash } from '@/lib/server-utils';
import { classifyPhdType } from '@/lib/phd-classifier';

export interface FetchPhdsResult {
    totalFetched: number;
    newPhds: number;
    duplicatesSkipped: number;
    errors: string[];
    bySource: Record<string, { fetched: number; new: number }>;
}

function rawToPhd(raw: RawPhdListing, hash: string): Omit<PhdPosition, 'id' | 'createdAt' | 'updatedAt'> {
    const location = normalizeLocation(raw.location || 'Global');
    const phdType = raw.phdType || classifyPhdType(raw.title, raw.institution, raw.description);

    return {
        externalId: raw.externalId,
        title: raw.title,
        institution: raw.institution,
        partnerCompany: raw.partnerCompany,
        phdType,
        description: raw.description || '',
        location,
        source: raw.source,
        sourceUrl: raw.url,
        supervisor: raw.supervisor,
        supervisorEmail: raw.supervisorEmail,
        researchArea: raw.researchArea,
        funding: raw.funding,
        duration: raw.duration,
        deadline: raw.deadline,
        postedAt: raw.postedAt || new Date(),
        fetchedAt: new Date(),
        deduplicationHash: hash,
        status: 'active',
    };
}

export async function fetchPhdsFromAllSources(
    params: PhdSearchParams
): Promise<FetchPhdsResult> {
    const result: FetchPhdsResult = {
        totalFetched: 0,
        newPhds: 0,
        duplicatesSkipped: 0,
        errors: [],
        bySource: {},
    };

    const adapters = getAllPhdAdapters();
    const existingHashes = await storageService.getExistingPhdHashes();

    for (const adapter of adapters) {
        try {
            if (!(await adapter.isAvailable())) continue;
            console.log(`[PhDScraper] Fetching from ${adapter.name}...`);
            const rawList = await adapter.search(params);

            result.bySource[adapter.name] = { fetched: rawList.length, new: 0 };
            result.totalFetched += rawList.length;

            const toCreate: Omit<PhdPosition, 'id' | 'createdAt' | 'updatedAt'>[] = [];
            for (const raw of rawList) {
                if (params.phdTypes && params.phdTypes.length > 0) {
                    const effectiveType = raw.phdType || classifyPhdType(raw.title, raw.institution, raw.description);
                    if (!params.phdTypes.includes(effectiveType)) continue;
                }

                const hash = generateJobHash(raw.title, raw.institution, raw.description || raw.url);
                if (existingHashes.has(hash)) {
                    result.duplicatesSkipped++;
                    continue;
                }
                existingHashes.add(hash);
                toCreate.push(rawToPhd(raw, hash));
            }

            if (toCreate.length > 0) {
                await storageService.createPhds(toCreate);
                result.newPhds += toCreate.length;
                result.bySource[adapter.name].new = toCreate.length;
            }
        } catch (error) {
            const msg = `Error fetching PhDs from ${adapter.name}: ${error instanceof Error ? error.message : String(error)}`;
            console.error(`[PhDScraper] ${msg}`);
            result.errors.push(msg);
        }
    }

    return result;
}
