import { getDb, isFirebaseConfigured } from '@/lib/firebase/admin';
import { sheetsStorage } from '@/lib/sheets';
import { localStore } from '@/lib/local-store';
import {
    Job,
    UserJob,
    UserProfile,
    JobFilters,
    PaginatedResponse,
    DateOrTimestamp,
    LatexResume,
    VisaSponsorshipStatus,
    AppSettings,
    PhdPosition,
    UserPhd,
    PhdFilters,
    SavedDocumentRecord,
} from '@/types';
import { generateId } from '@/lib/utils';
import { normalizePrivateKey } from '@/lib/server-utils';

/**
 * Storage Service
 * - Uses Firebase Firestore when real Firebase Admin credentials are configured
 *   (with optional Google Sheets fallback if quota is exceeded).
 * - Automatically falls back to zero-config local JSON storage (`data/db.json`)
 *   when Firebase is not configured, so anyone can run the app locally right away.
 */

const COLLECTIONS = {
    jobs: 'jobs',
    userJobs: 'userJobs',
    profiles: 'profiles',
    users: 'users',
    latexResumes: 'latexResumes',
    documents: 'documents',
    settings: 'settings',
    phdPositions: 'phdPositions',
    userPhds: 'userPhds',
};

function toDate(value: DateOrTimestamp | undefined): Date {
    if (!value) return new Date();
    if (value instanceof Date) return value;
    if (typeof value === 'string') {
        const d = new Date(value);
        return isNaN(d.getTime()) ? new Date() : d;
    }
    if ('_seconds' in value) {
        return new Date(value._seconds * 1000);
    }
    if ('toDate' in value && typeof value.toDate === 'function') {
        return value.toDate();
    }
    return new Date();
}

function docToJob(id: string, data: Record<string, unknown>): Job {
    return {
        id,
        externalId: data.externalId as string,
        title: data.title as string,
        company: data.company as string,
        description: data.description as string,
        location: data.location as Job['location'],
        source: data.source as string,
        sourceUrl: data.sourceUrl as string,
        postedAt: toDate(data.postedAt as DateOrTimestamp),
        fetchedAt: toDate(data.fetchedAt as DateOrTimestamp),
        salary: data.salary as Job['salary'],
        requirements: data.requirements as string[],
        benefits: data.benefits as string[],
        companyInfo: data.companyInfo as Job['companyInfo'],
        deduplicationHash: data.deduplicationHash as string,
        status: data.status as Job['status'],
        visaSponsorship: (data.visaSponsorship as VisaSponsorshipStatus) || 'unknown',
        createdAt: toDate(data.createdAt as DateOrTimestamp),
        updatedAt: toDate(data.updatedAt as DateOrTimestamp),
    };
}

function docToUserJob(id: string, data: Record<string, unknown>): UserJob {
    return {
        id,
        userId: data.userId as string,
        jobId: data.jobId as string,
        matchScore: (data.matchScore as number) || 0,
        matchReasoning: (data.matchReasoning as string) || '',
        strengths: (data.strengths as string[]) || [],
        gaps: (data.gaps as string[]) || [],
        generatedResume: data.generatedResume as string,
        generatedCoverLetter: data.generatedCoverLetter as string,
        applicationStatus: (data.applicationStatus as UserJob['applicationStatus']) || 'not_applied',
        appliedAt: data.appliedAt ? toDate(data.appliedAt as DateOrTimestamp) : undefined,
        notes: data.notes as string,
        favorite: Boolean(data.favorite),
        hidden: Boolean(data.hidden),
        createdAt: toDate(data.createdAt as DateOrTimestamp),
        updatedAt: toDate(data.updatedAt as DateOrTimestamp),
    };
}

function docToProfile(id: string, data: Record<string, unknown>): UserProfile {
    return {
        id,
        userId: data.userId as string,
        personalDetails: data.personalDetails as UserProfile['personalDetails'],
        summary: (data.summary as string) || '',
        skills: (data.skills as string[]) || [],
        experience: (data.experience as UserProfile['experience']) || [],
        education: (data.education as UserProfile['education']) || [],
        projects: (data.projects as UserProfile['projects']) || [],
        certifications: (data.certifications as UserProfile['certifications']) || [],
        researchInterests: (data.researchInterests as string[]) || [],
        publications: (data.publications as UserProfile['publications']) || [],
        theses: (data.theses as UserProfile['theses']) || [],
        academicReferences: (data.academicReferences as UserProfile['academicReferences']) || [],
        preferences: (data.preferences as UserProfile['preferences']) || {
            roles: [],
            locations: [],
            remoteOnly: false,
        },
        version: (data.version as number) || 1,
        createdAt: toDate(data.createdAt as DateOrTimestamp),
        updatedAt: toDate(data.updatedAt as DateOrTimestamp),
    };
}

function docToPhd(id: string, data: Record<string, unknown>): PhdPosition {
    return {
        id,
        externalId: data.externalId as string,
        title: data.title as string,
        institution: data.institution as string,
        partnerCompany: data.partnerCompany as string | undefined,
        phdType: (data.phdType as PhdPosition['phdType']) || 'academic_phd',
        description: (data.description as string) || '',
        location: (data.location as PhdPosition['location']) || { type: 'onsite' },
        source: data.source as string,
        sourceUrl: data.sourceUrl as string,
        supervisor: data.supervisor as string | undefined,
        supervisorEmail: data.supervisorEmail as string | undefined,
        researchArea: data.researchArea as string | undefined,
        funding: data.funding as string | undefined,
        duration: data.duration as string | undefined,
        deadline: data.deadline as string | undefined,
        postedAt: toDate(data.postedAt as DateOrTimestamp),
        fetchedAt: toDate(data.fetchedAt as DateOrTimestamp),
        deduplicationHash: data.deduplicationHash as string,
        status: (data.status as PhdPosition['status']) || 'active',
        createdAt: toDate(data.createdAt as DateOrTimestamp),
        updatedAt: toDate(data.updatedAt as DateOrTimestamp),
    };
}

function docToUserPhd(id: string, data: Record<string, unknown>): UserPhd {
    return {
        id,
        userId: data.userId as string,
        phdId: data.phdId as string,
        matchScore: (data.matchScore as number) || 0,
        matchReasoning: (data.matchReasoning as string) || '',
        strengths: (data.strengths as string[]) || [],
        gaps: (data.gaps as string[]) || [],
        applicationStatus: (data.applicationStatus as UserPhd['applicationStatus']) || 'not_applied',
        appliedAt: data.appliedAt ? toDate(data.appliedAt as DateOrTimestamp) : undefined,
        contactedPiAt: data.contactedPiAt ? toDate(data.contactedPiAt as DateOrTimestamp) : undefined,
        notes: data.notes as string | undefined,
        favorite: Boolean(data.favorite),
        hidden: Boolean(data.hidden),
        documents: (data.documents as UserPhd['documents']) || {},
        createdAt: toDate(data.createdAt as DateOrTimestamp),
        updatedAt: toDate(data.updatedAt as DateOrTimestamp),
    };
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v === undefined) continue;
        if (v instanceof Date || v === null || typeof v !== 'object') {
            out[k] = v;
        } else if (Array.isArray(v)) {
            out[k] = v.map(item =>
                item && typeof item === 'object' && !(item instanceof Date) && !Array.isArray(item)
                    ? stripUndefined(item as Record<string, unknown>)
                    : item
            );
        } else {
            out[k] = stripUndefined(v as Record<string, unknown>);
        }
    }
    return out;
}

class StorageService {
    private useSheetsFallback = false;

    public getBackendName(): 'firebase' | 'local' {
        return isFirebaseConfigured() ? 'firebase' : 'local';
    }

    private isSheetsConfigured(): boolean {
        return Boolean(
            process.env.GOOGLE_SHEETS_CLIENT_EMAIL &&
            process.env.GOOGLE_SHEETS_PRIVATE_KEY &&
            process.env.GOOGLE_SHEETS_SPREADSHEET_ID
        );
    }

    private filterAndPaginateJobs(jobs: Job[], filters: JobFilters): PaginatedResponse<Job> {
        let filtered = [...jobs];

        if (filters.search) {
            const search = filters.search.toLowerCase();
            filtered = filtered.filter(
                j =>
                    (j.title || '').toLowerCase().includes(search) ||
                    (j.company || '').toLowerCase().includes(search)
            );
        }

        if (filters.remote !== undefined) {
            filtered = filtered.filter(j => (j.location?.type === 'remote') === filters.remote);
        }

        if (filters.location) {
            const loc = filters.location.toLowerCase();
            filtered = filtered.filter(
                j =>
                    j.location?.country?.toLowerCase().includes(loc) ||
                    j.location?.city?.toLowerCase().includes(loc)
            );
        }

        if (filters.source) {
            filtered = filtered.filter(j => j.source === filters.source);
        }

        if (filters.visaSponsorship) {
            filtered = filtered.filter(j => j.visaSponsorship === filters.visaSponsorship);
        }

        if (filters.sortBy) {
            filtered.sort((a, b) => {
                let comparison = 0;
                switch (filters.sortBy) {
                    case 'date':
                        comparison = b.postedAt.getTime() - a.postedAt.getTime();
                        break;
                    case 'company':
                        comparison = (a.company || '').localeCompare(b.company || '');
                        break;
                    case 'title':
                        comparison = (a.title || '').localeCompare(b.title || '');
                        break;
                }
                return filters.sortOrder === 'asc' ? -comparison : comparison;
            });
        } else {
            filtered.sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime());
        }

        const page = Math.max(1, filters.page || 1);
        const limit = Math.max(1, Math.min(2000, filters.limit || 20));
        const total = filtered.length;
        const start = (page - 1) * limit;

        return {
            data: filtered.slice(start, start + limit),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    private filterAndPaginatePhds(phds: PhdPosition[], filters: PhdFilters): PaginatedResponse<PhdPosition> {
        let filtered = [...phds];

        if (filters.search) {
            const search = filters.search.toLowerCase();
            filtered = filtered.filter(
                p =>
                    (p.title || '').toLowerCase().includes(search) ||
                    (p.institution || '').toLowerCase().includes(search) ||
                    (p.partnerCompany || '').toLowerCase().includes(search) ||
                    (p.researchArea || '').toLowerCase().includes(search) ||
                    (p.supervisor || '').toLowerCase().includes(search)
            );
        }

        if (filters.phdType && filters.phdType !== 'all') {
            filtered = filtered.filter(p => p.phdType === filters.phdType);
        }

        if (filters.location) {
            const loc = filters.location.toLowerCase();
            filtered = filtered.filter(
                p =>
                    p.location?.country?.toLowerCase().includes(loc) ||
                    p.location?.city?.toLowerCase().includes(loc)
            );
        }

        if (filters.researchArea) {
            const area = filters.researchArea.toLowerCase();
            filtered = filtered.filter(
                p =>
                    (p.researchArea || '').toLowerCase().includes(area) ||
                    (p.title || '').toLowerCase().includes(area) ||
                    (p.description || '').toLowerCase().includes(area)
            );
        }

        if (filters.source) {
            filtered = filtered.filter(p => p.source === filters.source);
        }

        filtered.sort((a, b) => {
            let comparison = 0;
            switch (filters.sortBy) {
                case 'deadline': {
                    const ad = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
                    const bd = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
                    comparison = (isNaN(ad) ? Number.MAX_SAFE_INTEGER : ad) - (isNaN(bd) ? Number.MAX_SAFE_INTEGER : bd);
                    break;
                }
                case 'institution':
                    comparison = (a.institution || '').localeCompare(b.institution || '');
                    break;
                case 'title':
                    comparison = (a.title || '').localeCompare(b.title || '');
                    break;
                case 'date':
                default:
                    comparison = b.postedAt.getTime() - a.postedAt.getTime();
                    break;
            }
            return filters.sortOrder === 'asc' && filters.sortBy !== 'deadline'
                ? -comparison
                : comparison;
        });

        const page = Math.max(1, filters.page || 1);
        const limit = Math.max(1, Math.min(2000, filters.limit || 20));
        const total = filtered.length;
        const start = (page - 1) * limit;

        return {
            data: filtered.slice(start, start + limit),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    private async withFallback<T>(
        firebaseOp: () => Promise<T>,
        sheetsOp: () => Promise<T>
    ): Promise<T> {
        if (this.useSheetsFallback && this.isSheetsConfigured()) {
            return sheetsOp();
        }

        try {
            return await firebaseOp();
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (
                this.isSheetsConfigured() &&
                (errorMessage.includes('quota') ||
                    errorMessage.includes('RESOURCE_EXHAUSTED') ||
                    errorMessage.includes('rate limit'))
            ) {
                console.warn('Firebase quota exceeded, falling back to Google Sheets');
                this.useSheetsFallback = true;
                return sheetsOp();
            }
            throw error;
        }
    }

    // =====================
    // Jobs
    // =====================

    async getJobs(filters: JobFilters = {}): Promise<PaginatedResponse<Job>> {
        if (!isFirebaseConfigured()) {
            return this.filterAndPaginateJobs(localStore.getJobs(), filters);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const snapshot = await db.collection(COLLECTIONS.jobs).orderBy('postedAt', 'desc').get();
                const jobs = snapshot.docs.map(doc => docToJob(doc.id, doc.data()));
                return this.filterAndPaginateJobs(jobs, filters);
            },
            async () => this.filterAndPaginateJobs(await sheetsStorage.getJobs(), filters)
        );
    }

    async getJobById(id: string): Promise<Job | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getJobById(id);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const doc = await db.collection(COLLECTIONS.jobs).doc(id).get();
                if (!doc.exists) return null;
                return docToJob(doc.id, doc.data() as Record<string, unknown>);
            },
            async () => sheetsStorage.getJobById(id)
        );
    }

    async getJobByHash(hash: string): Promise<Job | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getJobByHash(hash);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const snapshot = await db
                    .collection(COLLECTIONS.jobs)
                    .where('deduplicationHash', '==', hash)
                    .limit(1)
                    .get();
                if (snapshot.empty) return null;
                const doc = snapshot.docs[0];
                return docToJob(doc.id, doc.data());
            },
            async () => sheetsStorage.getJobByHash(hash)
        );
    }

    async createJob(job: Omit<Job, 'id' | 'createdAt' | 'updatedAt'>): Promise<Job> {
        const id = generateId();
        const now = new Date();
        const fullJob: Job = { ...job, id, createdAt: now, updatedAt: now };

        if (!isFirebaseConfigured()) {
            return localStore.createJob(fullJob);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                await db.collection(COLLECTIONS.jobs).doc(id).set(stripUndefined(fullJob as unknown as Record<string, unknown>));
                return fullJob;
            },
            async () => sheetsStorage.createJob(fullJob)
        );
    }

    async createJobs(jobs: Omit<Job, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<Job[]> {
        const now = new Date();
        const fullJobs: Job[] = jobs.map(job => ({
            ...job,
            id: generateId(),
            createdAt: now,
            updatedAt: now,
        }));

        if (!isFirebaseConfigured()) {
            return localStore.createJobs(fullJobs);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const BATCH_SIZE = 500;
                for (let i = 0; i < fullJobs.length; i += BATCH_SIZE) {
                    const batch = db.batch();
                    const chunk = fullJobs.slice(i, i + BATCH_SIZE);
                    for (const job of chunk) {
                        const ref = db.collection(COLLECTIONS.jobs).doc(job.id);
                        batch.set(ref, stripUndefined(job as unknown as Record<string, unknown>));
                    }
                    await batch.commit();
                }
                return fullJobs;
            },
            async () => sheetsStorage.createJobs(fullJobs)
        );
    }

    async updateJob(id: string, updates: Partial<Job>): Promise<Job | null> {
        if (!isFirebaseConfigured()) {
            return localStore.updateJob(id, updates);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const ref = db.collection(COLLECTIONS.jobs).doc(id);
                const doc = await ref.get();
                if (!doc.exists) return null;
                const updatedData = stripUndefined({ ...updates, updatedAt: new Date() });
                await ref.update(updatedData);
                const updatedDoc = await ref.get();
                return docToJob(updatedDoc.id, updatedDoc.data() as Record<string, unknown>);
            },
            async () => sheetsStorage.updateJob(id, updates)
        );
    }

    async deleteJob(id: string): Promise<boolean> {
        if (!isFirebaseConfigured()) {
            return localStore.deleteJob(id);
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const ref = db.collection(COLLECTIONS.jobs).doc(id);
                const doc = await ref.get();
                if (!doc.exists) return false;
                await ref.delete();
                return true;
            },
            async () => (sheetsStorage.deleteJob ? sheetsStorage.deleteJob(id) : false)
        );
    }

    async deleteAllJobs(): Promise<number> {
        if (!isFirebaseConfigured()) {
            return localStore.deleteAllJobs();
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const snapshot = await db.collection(COLLECTIONS.jobs).get();
                if (snapshot.empty) return 0;

                let deletedCount = 0;
                const BATCH_SIZE = 500;
                const docs = snapshot.docs;
                for (let i = 0; i < docs.length; i += BATCH_SIZE) {
                    const batch = db.batch();
                    const batchDocs = docs.slice(i, i + BATCH_SIZE);
                    for (const doc of batchDocs) batch.delete(doc.ref);
                    await batch.commit();
                    deletedCount += batchDocs.length;
                }
                return deletedCount;
            },
            async () => {
                console.warn('[Storage] deleteAllJobs not implemented for Sheets fallback');
                return 0;
            }
        );
    }

    // =====================
    // User Jobs
    // =====================

    private filterAndPaginateUserJobs(userJobs: UserJob[], filters: JobFilters): PaginatedResponse<UserJob> {
        let filtered = [...userJobs];
        filtered.sort((a, b) => b.matchScore - a.matchScore);

        if (filters.minScore !== undefined) {
            filtered = filtered.filter(uj => uj.matchScore >= filters.minScore!);
        }
        if (filters.maxScore !== undefined) {
            filtered = filtered.filter(uj => uj.matchScore <= filters.maxScore!);
        }
        if (filters.status && filters.status !== 'all') {
            filtered = filtered.filter(uj => uj.applicationStatus === filters.status);
        }

        const page = Math.max(1, filters.page || 1);
        const limit = Math.max(1, Math.min(2000, filters.limit || 20));
        const total = filtered.length;
        const start = (page - 1) * limit;

        return {
            data: filtered.slice(start, start + limit),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    async getUserJobs(userId: string, filters: JobFilters = {}): Promise<PaginatedResponse<UserJob>> {
        if (!isFirebaseConfigured()) {
            return this.filterAndPaginateUserJobs(localStore.getUserJobs(userId), filters);
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.userJobs)
            .where('userId', '==', userId)
            .get();
        const userJobs = snapshot.docs.map(doc => docToUserJob(doc.id, doc.data()));
        return this.filterAndPaginateUserJobs(userJobs, filters);
    }

    async getUserJobById(id: string): Promise<UserJob | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getUserJobById(id);
        }

        const db = getDb();
        const doc = await db.collection(COLLECTIONS.userJobs).doc(id).get();
        if (!doc.exists) return null;
        return docToUserJob(doc.id, doc.data() as Record<string, unknown>);
    }

    async createUserJob(userJob: Omit<UserJob, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserJob> {
        const id = generateId();
        const now = new Date();
        const fullUserJob: UserJob = { ...userJob, id, createdAt: now, updatedAt: now };

        if (!isFirebaseConfigured()) {
            return localStore.createUserJob(fullUserJob);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.userJobs).doc(id).set(stripUndefined(fullUserJob as unknown as Record<string, unknown>));
        return fullUserJob;
    }

    async updateUserJob(id: string, updates: Partial<UserJob>): Promise<UserJob | null> {
        if (!isFirebaseConfigured()) {
            return localStore.updateUserJob(id, updates);
        }

        const db = getDb();
        const ref = db.collection(COLLECTIONS.userJobs).doc(id);
        const doc = await ref.get();
        if (!doc.exists) return null;
        await ref.update(stripUndefined({ ...updates, updatedAt: new Date() }));
        const updatedDoc = await ref.get();
        return docToUserJob(updatedDoc.id, updatedDoc.data() as Record<string, unknown>);
    }

    // =====================
    // Profiles
    // =====================

    async getProfile(userId: string): Promise<UserProfile | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getProfile(userId);
        }

        try {
            const db = getDb();
            const snapshot = await db
                .collection(COLLECTIONS.profiles)
                .where('userId', '==', userId)
                .limit(1)
                .get();
            if (snapshot.empty) return null;
            const doc = snapshot.docs[0];
            return docToProfile(doc.id, doc.data());
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (
                errorMessage.includes('UNAVAILABLE') ||
                errorMessage.includes('SSL') ||
                errorMessage.includes('connection') ||
                errorMessage.includes('ECONNREFUSED')
            ) {
                console.warn('[Storage] gRPC connection failed, trying REST API fallback...');
                return this.getProfileViaRest(userId);
            }
            throw error;
        }
    }

    private async getProfileViaRest(userId: string): Promise<UserProfile | null> {
        const { google } = await import('googleapis');
        const projectId = process.env.FIREBASE_PROJECT_ID;
        const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
        const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

        if (!projectId || !clientEmail || !privateKey) {
            throw new Error('Missing Firebase credentials for REST API fallback');
        }

        const auth = new google.auth.JWT({
            email: clientEmail,
            key: privateKey,
            scopes: ['https://www.googleapis.com/auth/datastore'],
        });

        const token = await auth.authorize();
        const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token.access_token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                structuredQuery: {
                    from: [{ collectionId: 'profiles' }],
                    where: {
                        fieldFilter: {
                            field: { fieldPath: 'userId' },
                            op: 'EQUAL',
                            value: { stringValue: userId },
                        },
                    },
                    limit: 1,
                },
            }),
        });

        if (!response.ok) {
            throw new Error(`REST API error: ${response.status}`);
        }

        const results = (await response.json()) as Array<{
            document?: { name: string; fields: Record<string, unknown> };
        }>;
        if (!results || results.length === 0 || !results[0].document) return null;

        const doc = results[0].document;
        const docId = doc.name.split('/').pop() || '';
        return docToProfile(docId, this.parseFirestoreFields(doc.fields));
    }

    private parseFirestoreFields(fields: Record<string, unknown>): Record<string, unknown> {
        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(fields)) {
            result[key] = this.parseFirestoreValue(value as Record<string, unknown>);
        }
        return result;
    }

    private parseFirestoreValue(value: Record<string, unknown>): unknown {
        if ('stringValue' in value) return value.stringValue;
        if ('integerValue' in value) return parseInt(value.integerValue as string, 10);
        if ('doubleValue' in value) return value.doubleValue;
        if ('booleanValue' in value) return value.booleanValue;
        if ('timestampValue' in value) return new Date(value.timestampValue as string);
        if ('nullValue' in value) return null;
        if ('arrayValue' in value) {
            const arr = value.arrayValue as { values?: Array<Record<string, unknown>> };
            return (arr.values || []).map(v => this.parseFirestoreValue(v));
        }
        if ('mapValue' in value) {
            const map = value.mapValue as { fields?: Record<string, unknown> };
            return map.fields ? this.parseFirestoreFields(map.fields) : {};
        }
        return value;
    }

    async createProfile(
        profile: Omit<UserProfile, 'id' | 'createdAt' | 'updatedAt' | 'version'>
    ): Promise<UserProfile> {
        const id = generateId();
        const now = new Date();
        const fullProfile: UserProfile = {
            ...profile,
            id,
            version: 1,
            createdAt: now,
            updatedAt: now,
        };

        if (!isFirebaseConfigured()) {
            return localStore.createProfile(fullProfile);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.profiles).doc(id).set(stripUndefined(fullProfile as unknown as Record<string, unknown>));
        return fullProfile;
    }

    async updateProfile(userId: string, updates: Partial<UserProfile>): Promise<UserProfile | null> {
        if (!isFirebaseConfigured()) {
            return localStore.updateProfile(userId, updates);
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.profiles)
            .where('userId', '==', userId)
            .limit(1)
            .get();
        if (snapshot.empty) return null;

        const doc = snapshot.docs[0];
        const currentProfile = docToProfile(doc.id, doc.data());
        await doc.ref.update(
            stripUndefined({
                ...updates,
                version: currentProfile.version + 1,
                updatedAt: new Date(),
            })
        );
        const updatedDoc = await doc.ref.get();
        return docToProfile(updatedDoc.id, updatedDoc.data() as Record<string, unknown>);
    }

    // =====================
    // Deduplication
    // =====================

    async getExistingHashes(): Promise<Set<string>> {
        if (!isFirebaseConfigured()) {
            return localStore.getExistingJobHashes();
        }

        return this.withFallback(
            async () => {
                const db = getDb();
                const snapshot = await db
                    .collection(COLLECTIONS.jobs)
                    .select('deduplicationHash')
                    .get();
                return new Set(snapshot.docs.map(doc => doc.data().deduplicationHash as string));
            },
            async () => {
                const jobs = await sheetsStorage.getJobs();
                return new Set(jobs.map(j => j.deduplicationHash));
            }
        );
    }

    // =====================
    // LaTeX Resumes
    // =====================

    async getLatexResume(userId: string, jobId: string): Promise<LatexResume | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getLatexResume(userId, jobId);
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.latexResumes)
            .where('userId', '==', userId)
            .where('jobId', '==', jobId)
            .limit(1)
            .get();
        if (snapshot.empty) return null;
        const doc = snapshot.docs[0];
        const data = doc.data();
        return {
            id: doc.id,
            userId: data.userId,
            jobId: data.jobId,
            personalInfo: data.personalInfo,
            data: data.data,
            createdAt: toDate(data.createdAt),
            updatedAt: toDate(data.updatedAt),
        } as LatexResume;
    }

    async saveLatexResume(
        resume: Omit<LatexResume, 'id' | 'createdAt' | 'updatedAt'>
    ): Promise<LatexResume> {
        if (!isFirebaseConfigured()) {
            const now = new Date();
            return localStore.saveLatexResume({
                ...resume,
                id: generateId(),
                createdAt: now,
                updatedAt: now,
            });
        }

        const db = getDb();
        const existing = await this.getLatexResume(resume.userId, resume.jobId);
        if (existing) {
            const ref = db.collection(COLLECTIONS.latexResumes).doc(existing.id);
            const updateData = {
                personalInfo: resume.personalInfo,
                data: resume.data,
                updatedAt: new Date(),
            };
            await ref.update(updateData);
            return { ...existing, ...updateData };
        }

        const id = generateId();
        const now = new Date();
        const fullResume: LatexResume = {
            id,
            userId: resume.userId,
            jobId: resume.jobId,
            personalInfo: resume.personalInfo,
            data: resume.data,
            createdAt: now,
            updatedAt: now,
        };
        await db.collection(COLLECTIONS.latexResumes).doc(id).set(fullResume);
        return fullResume;
    }

    async deleteLatexResume(userId: string, jobId: string): Promise<boolean> {
        if (!isFirebaseConfigured()) {
            return localStore.deleteLatexResume(userId, jobId);
        }

        const db = getDb();
        const existing = await this.getLatexResume(userId, jobId);
        if (!existing) return false;
        await db.collection(COLLECTIONS.latexResumes).doc(existing.id).delete();
        return true;
    }

    // =====================
    // Saved Documents (resume / cover-letter)
    // =====================

    async getDocument(jobId: string, type: 'resume' | 'cover-letter'): Promise<SavedDocumentRecord | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getDocument(jobId, type);
        }

        const db = getDb();
        const docId = `${jobId}-${type}`;
        const doc = await db.collection(COLLECTIONS.documents).doc(docId).get();
        if (!doc.exists) return null;
        const data = doc.data() as Record<string, unknown>;
        return {
            id: doc.id,
            jobId: data.jobId as string,
            type: data.type as 'resume' | 'cover-letter',
            content: data.content as string,
            createdAt: toDate(data.createdAt as DateOrTimestamp),
            updatedAt: toDate(data.updatedAt as DateOrTimestamp),
        };
    }

    async saveDocument(jobId: string, type: 'resume' | 'cover-letter', content: string): Promise<SavedDocumentRecord> {
        const now = new Date();
        const docId = `${jobId}-${type}`;

        if (!isFirebaseConfigured()) {
            return localStore.saveDocument({
                id: docId,
                jobId,
                type,
                content,
                createdAt: now,
                updatedAt: now,
            });
        }

        const db = getDb();
        const ref = db.collection(COLLECTIONS.documents).doc(docId);
        const existing = await ref.get();
        const createdAt = existing.exists ? toDate((existing.data()?.createdAt) as DateOrTimestamp) : now;
        const record: SavedDocumentRecord = {
            id: docId,
            jobId,
            type,
            content,
            createdAt,
            updatedAt: now,
        };
        await ref.set(record);
        return record;
    }

    async deleteDocument(jobId: string, type: string): Promise<boolean> {
        if (!isFirebaseConfigured()) {
            return localStore.deleteDocument(jobId, type);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.documents).doc(`${jobId}-${type}`).delete();
        return true;
    }

    // =====================
    // Settings
    // =====================

    async getSettings(userId: string = 'default-user'): Promise<AppSettings | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getSettings(userId);
        }

        const db = getDb();
        const doc = await db.collection(COLLECTIONS.settings).doc(userId).get();
        if (!doc.exists) return null;
        const data = doc.data() as Record<string, unknown>;
        return {
            userId,
            defaultTitles: (data.defaultTitles as string[]) || [],
            defaultLocations: (data.defaultLocations as string[]) || [],
            defaultPhdTopics: (data.defaultPhdTopics as string[]) || [],
            cronSchedule: (data.cronSchedule as string) || '0 6 * * *',
            updatedAt: toDate(data.updatedAt as DateOrTimestamp),
        };
    }

    async saveSettings(settings: Omit<AppSettings, 'updatedAt'>): Promise<AppSettings> {
        const full: AppSettings = { ...settings, updatedAt: new Date() };
        if (!isFirebaseConfigured()) {
            return localStore.saveSettings(full);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.settings).doc(settings.userId).set(full);
        return full;
    }

    // =====================
    // PhD Positions
    // =====================

    async getPhdPositions(filters: PhdFilters = {}): Promise<PaginatedResponse<PhdPosition>> {
        if (!isFirebaseConfigured()) {
            return this.filterAndPaginatePhds(localStore.getPhdPositions(), filters);
        }

        const db = getDb();
        const snapshot = await db.collection(COLLECTIONS.phdPositions).get();
        const phds = snapshot.docs.map(doc => docToPhd(doc.id, doc.data()));
        return this.filterAndPaginatePhds(phds, filters);
    }

    async getPhdById(id: string): Promise<PhdPosition | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getPhdById(id);
        }

        const db = getDb();
        const doc = await db.collection(COLLECTIONS.phdPositions).doc(id).get();
        if (!doc.exists) return null;
        return docToPhd(doc.id, doc.data() as Record<string, unknown>);
    }

    async getExistingPhdHashes(): Promise<Set<string>> {
        if (!isFirebaseConfigured()) {
            return localStore.getExistingPhdHashes();
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.phdPositions)
            .select('deduplicationHash')
            .get();
        return new Set(snapshot.docs.map(doc => doc.data().deduplicationHash as string));
    }

    async createPhd(phd: Omit<PhdPosition, 'id' | 'createdAt' | 'updatedAt'>): Promise<PhdPosition> {
        const id = generateId();
        const now = new Date();
        const full: PhdPosition = { ...phd, id, createdAt: now, updatedAt: now };

        if (!isFirebaseConfigured()) {
            return localStore.createPhd(full);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.phdPositions).doc(id).set(stripUndefined(full as unknown as Record<string, unknown>));
        return full;
    }

    async createPhds(phds: Omit<PhdPosition, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<PhdPosition[]> {
        const now = new Date();
        const fullPhds: PhdPosition[] = phds.map(p => ({
            ...p,
            id: generateId(),
            createdAt: now,
            updatedAt: now,
        }));

        if (!isFirebaseConfigured()) {
            return localStore.createPhds(fullPhds);
        }

        const db = getDb();
        const BATCH_SIZE = 500;
        for (let i = 0; i < fullPhds.length; i += BATCH_SIZE) {
            const batch = db.batch();
            for (const p of fullPhds.slice(i, i + BATCH_SIZE)) {
                batch.set(db.collection(COLLECTIONS.phdPositions).doc(p.id), stripUndefined(p as unknown as Record<string, unknown>));
            }
            await batch.commit();
        }
        return fullPhds;
    }

    async updatePhd(id: string, updates: Partial<PhdPosition>): Promise<PhdPosition | null> {
        if (!isFirebaseConfigured()) {
            return localStore.updatePhd(id, updates);
        }

        const db = getDb();
        const ref = db.collection(COLLECTIONS.phdPositions).doc(id);
        const doc = await ref.get();
        if (!doc.exists) return null;
        await ref.update(stripUndefined({ ...updates, updatedAt: new Date() }));
        const updatedDoc = await ref.get();
        return docToPhd(updatedDoc.id, updatedDoc.data() as Record<string, unknown>);
    }

    async deletePhd(id: string): Promise<boolean> {
        if (!isFirebaseConfigured()) {
            return localStore.deletePhd(id);
        }

        const db = getDb();
        const ref = db.collection(COLLECTIONS.phdPositions).doc(id);
        const doc = await ref.get();
        if (!doc.exists) return false;
        await ref.delete();
        return true;
    }

    // =====================
    // User PhDs
    // =====================

    async getUserPhds(userId: string): Promise<UserPhd[]> {
        if (!isFirebaseConfigured()) {
            return localStore.getUserPhds(userId);
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.userPhds)
            .where('userId', '==', userId)
            .get();
        return snapshot.docs.map(doc => docToUserPhd(doc.id, doc.data()));
    }

    async getUserPhdById(id: string): Promise<UserPhd | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getUserPhdById(id);
        }

        const db = getDb();
        const doc = await db.collection(COLLECTIONS.userPhds).doc(id).get();
        if (!doc.exists) return null;
        return docToUserPhd(doc.id, doc.data() as Record<string, unknown>);
    }

    async getUserPhdByPhdId(userId: string, phdId: string): Promise<UserPhd | null> {
        if (!isFirebaseConfigured()) {
            return localStore.getUserPhdByPhdId(userId, phdId);
        }

        const db = getDb();
        const snapshot = await db
            .collection(COLLECTIONS.userPhds)
            .where('userId', '==', userId)
            .where('phdId', '==', phdId)
            .limit(1)
            .get();
        if (snapshot.empty) return null;
        const doc = snapshot.docs[0];
        return docToUserPhd(doc.id, doc.data());
    }

    async createUserPhd(userPhd: Omit<UserPhd, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserPhd> {
        const id = generateId();
        const now = new Date();
        const full: UserPhd = { ...userPhd, id, createdAt: now, updatedAt: now };

        if (!isFirebaseConfigured()) {
            return localStore.createUserPhd(full);
        }

        const db = getDb();
        await db.collection(COLLECTIONS.userPhds).doc(id).set(stripUndefined(full as unknown as Record<string, unknown>));
        return full;
    }

    async updateUserPhd(id: string, updates: Partial<UserPhd>): Promise<UserPhd | null> {
        if (!isFirebaseConfigured()) {
            return localStore.updateUserPhd(id, updates);
        }

        const db = getDb();
        const ref = db.collection(COLLECTIONS.userPhds).doc(id);
        const doc = await ref.get();
        if (!doc.exists) return null;
        await ref.update(stripUndefined({ ...updates, updatedAt: new Date() }));
        const updatedDoc = await ref.get();
        return docToUserPhd(updatedDoc.id, updatedDoc.data() as Record<string, unknown>);
    }
}

export const storageService = new StorageService();
