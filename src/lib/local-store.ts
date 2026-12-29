import fs from 'node:fs';
import path from 'node:path';
import {
    Job,
    UserJob,
    UserProfile,
    LatexResume,
    AppSettings,
    PhdPosition,
    UserPhd,
    SavedDocumentRecord,
} from '@/types';

/**
 * Zero-config local JSON database.
 * Stored at `<project-root>/data/db.json` (gitignored).
 * Used automatically whenever Firebase Admin credentials are not configured,
 * making the app run out of the box on macOS, Windows, and Linux.
 */

interface LocalDatabase {
    jobs: Job[];
    userJobs: UserJob[];
    profiles: UserProfile[];
    latexResumes: LatexResume[];
    documents: SavedDocumentRecord[];
    settings: AppSettings[];
    phdPositions: PhdPosition[];
    userPhds: UserPhd[];
}

const DATE_KEYS = new Set([
    'postedAt',
    'fetchedAt',
    'createdAt',
    'updatedAt',
    'appliedAt',
    'contactedPiAt',
]);

function getDbPath(): string {
    const customDir = process.env.LOCAL_DATA_DIR;
    const baseDir = customDir ? path.resolve(customDir) : path.join(process.cwd(), 'data');
    return path.join(baseDir, 'db.json');
}

function emptyDb(): LocalDatabase {
    return {
        jobs: [],
        userJobs: [],
        profiles: [],
        latexResumes: [],
        documents: [],
        settings: [],
        phdPositions: [],
        userPhds: [],
    };
}

function reviveDates<T>(obj: T): T {
    if (obj === null || obj === undefined) return obj;
    if (Array.isArray(obj)) {
        return obj.map(item => reviveDates(item)) as unknown as T;
    }
    if (typeof obj === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
            if (DATE_KEYS.has(key) && typeof value === 'string') {
                const d = new Date(value);
                result[key] = isNaN(d.getTime()) ? new Date() : d;
            } else {
                result[key] = reviveDates(value);
            }
        }
        return result as T;
    }
    return obj;
}

let cachedDb: LocalDatabase | null = null;
let cachedMtimeMs = 0;

function readDb(): LocalDatabase {
    const dbPath = getDbPath();
    if (!fs.existsSync(dbPath)) {
        const fresh = emptyDb();
        cachedDb = fresh;
        cachedMtimeMs = 0;
        return fresh;
    }

    try {
        const stat = fs.statSync(dbPath);
        if (cachedDb && stat.mtimeMs === cachedMtimeMs) {
            return cachedDb;
        }
        const raw = fs.readFileSync(dbPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
        const db: LocalDatabase = {
            jobs: reviveDates(parsed.jobs || []),
            userJobs: reviveDates(parsed.userJobs || []),
            profiles: reviveDates(parsed.profiles || []),
            latexResumes: reviveDates(parsed.latexResumes || []),
            documents: reviveDates(parsed.documents || []),
            settings: reviveDates(parsed.settings || []),
            phdPositions: reviveDates(parsed.phdPositions || []),
            userPhds: reviveDates(parsed.userPhds || []),
        };
        cachedDb = db;
        cachedMtimeMs = stat.mtimeMs;
        return db;
    } catch (error) {
        console.error('[LocalStore] Failed to read database, starting fresh:', error);
        return emptyDb();
    }
}

function writeDb(db: LocalDatabase): void {
    const dbPath = getDbPath();
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    // Atomic write (write temp file then rename) to avoid corruption across crashes
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);

    try {
        cachedMtimeMs = fs.statSync(dbPath).mtimeMs;
    } catch {
        cachedMtimeMs = Date.now();
    }
    cachedDb = db;
}

export const localStore = {
    getDbPath,

    // Jobs
    getJobs: () => [...readDb().jobs],
    getJobById: (id: string) => readDb().jobs.find(j => j.id === id) || null,
    getJobByHash: (hash: string) => readDb().jobs.find(j => j.deduplicationHash === hash) || null,
    getExistingJobHashes: () => new Set(readDb().jobs.map(j => j.deduplicationHash)),
    createJob: (job: Job) => {
        const db = readDb();
        db.jobs.push(job);
        writeDb(db);
        return job;
    },
    createJobs: (jobs: Job[]) => {
        if (jobs.length === 0) return [];
        const db = readDb();
        db.jobs.push(...jobs);
        writeDb(db);
        return jobs;
    },
    updateJob: (id: string, updates: Partial<Job>) => {
        const db = readDb();
        const idx = db.jobs.findIndex(j => j.id === id);
        if (idx === -1) return null;
        db.jobs[idx] = { ...db.jobs[idx], ...updates, updatedAt: new Date() };
        writeDb(db);
        return db.jobs[idx];
    },
    deleteJob: (id: string) => {
        const db = readDb();
        const before = db.jobs.length;
        db.jobs = db.jobs.filter(j => j.id !== id);
        if (db.jobs.length === before) return false;
        db.userJobs = db.userJobs.filter(uj => uj.jobId !== id);
        writeDb(db);
        return true;
    },
    deleteAllJobs: () => {
        const db = readDb();
        const count = db.jobs.length;
        db.jobs = [];
        writeDb(db);
        return count;
    },

    // UserJobs
    getUserJobs: (userId: string) => readDb().userJobs.filter(uj => uj.userId === userId),
    getUserJobById: (id: string) => readDb().userJobs.find(uj => uj.id === id) || null,
    createUserJob: (uj: UserJob) => {
        const db = readDb();
        db.userJobs.push(uj);
        writeDb(db);
        return uj;
    },
    updateUserJob: (id: string, updates: Partial<UserJob>) => {
        const db = readDb();
        const idx = db.userJobs.findIndex(uj => uj.id === id);
        if (idx === -1) return null;
        db.userJobs[idx] = { ...db.userJobs[idx], ...updates, updatedAt: new Date() };
        writeDb(db);
        return db.userJobs[idx];
    },

    // Profiles
    getProfile: (userId: string) => readDb().profiles.find(p => p.userId === userId) || null,
    createProfile: (profile: UserProfile) => {
        const db = readDb();
        db.profiles.push(profile);
        writeDb(db);
        return profile;
    },
    updateProfile: (userId: string, updates: Partial<UserProfile>) => {
        const db = readDb();
        const idx = db.profiles.findIndex(p => p.userId === userId);
        if (idx === -1) return null;
        const current = db.profiles[idx];
        db.profiles[idx] = {
            ...current,
            ...updates,
            version: (current.version || 1) + 1,
            updatedAt: new Date(),
        };
        writeDb(db);
        return db.profiles[idx];
    },

    // LaTeX Resumes
    getLatexResume: (userId: string, jobId: string) =>
        readDb().latexResumes.find(r => r.userId === userId && r.jobId === jobId) || null,
    saveLatexResume: (resume: LatexResume) => {
        const db = readDb();
        const idx = db.latexResumes.findIndex(
            r => r.userId === resume.userId && r.jobId === resume.jobId
        );
        if (idx >= 0) {
            db.latexResumes[idx] = {
                ...db.latexResumes[idx],
                personalInfo: resume.personalInfo,
                data: resume.data,
                updatedAt: new Date(),
            };
            writeDb(db);
            return db.latexResumes[idx];
        }
        db.latexResumes.push(resume);
        writeDb(db);
        return resume;
    },
    deleteLatexResume: (userId: string, jobId: string) => {
        const db = readDb();
        const before = db.latexResumes.length;
        db.latexResumes = db.latexResumes.filter(
            r => !(r.userId === userId && r.jobId === jobId)
        );
        if (db.latexResumes.length === before) return false;
        writeDb(db);
        return true;
    },

    // Saved Documents (resume / cover-letter markdown)
    getDocument: (jobId: string, type: 'resume' | 'cover-letter') =>
        readDb().documents.find(d => d.jobId === jobId && d.type === type) || null,
    saveDocument: (doc: SavedDocumentRecord) => {
        const db = readDb();
        const idx = db.documents.findIndex(d => d.jobId === doc.jobId && d.type === doc.type);
        if (idx >= 0) {
            db.documents[idx] = {
                ...db.documents[idx],
                content: doc.content,
                updatedAt: new Date(),
            };
            writeDb(db);
            return db.documents[idx];
        }
        db.documents.push(doc);
        writeDb(db);
        return doc;
    },
    deleteDocument: (jobId: string, type: string) => {
        const db = readDb();
        const before = db.documents.length;
        db.documents = db.documents.filter(d => !(d.jobId === jobId && d.type === type));
        if (db.documents.length === before) return false;
        writeDb(db);
        return true;
    },

    // Settings
    getSettings: (userId: string) => readDb().settings.find(s => s.userId === userId) || null,
    saveSettings: (settings: AppSettings) => {
        const db = readDb();
        const idx = db.settings.findIndex(s => s.userId === settings.userId);
        if (idx >= 0) {
            db.settings[idx] = settings;
        } else {
            db.settings.push(settings);
        }
        writeDb(db);
        return settings;
    },

    // PhD Positions
    getPhdPositions: () => [...readDb().phdPositions],
    getPhdById: (id: string) => readDb().phdPositions.find(p => p.id === id) || null,
    getExistingPhdHashes: () => new Set(readDb().phdPositions.map(p => p.deduplicationHash)),
    createPhd: (phd: PhdPosition) => {
        const db = readDb();
        db.phdPositions.push(phd);
        writeDb(db);
        return phd;
    },
    createPhds: (phds: PhdPosition[]) => {
        if (phds.length === 0) return [];
        const db = readDb();
        db.phdPositions.push(...phds);
        writeDb(db);
        return phds;
    },
    updatePhd: (id: string, updates: Partial<PhdPosition>) => {
        const db = readDb();
        const idx = db.phdPositions.findIndex(p => p.id === id);
        if (idx === -1) return null;
        db.phdPositions[idx] = { ...db.phdPositions[idx], ...updates, updatedAt: new Date() };
        writeDb(db);
        return db.phdPositions[idx];
    },
    deletePhd: (id: string) => {
        const db = readDb();
        const before = db.phdPositions.length;
        db.phdPositions = db.phdPositions.filter(p => p.id !== id);
        if (db.phdPositions.length === before) return false;
        db.userPhds = db.userPhds.filter(up => up.phdId !== id);
        writeDb(db);
        return true;
    },
    deleteAllPhds: () => {
        const db = readDb();
        const count = db.phdPositions.length;
        db.phdPositions = [];
        writeDb(db);
        return count;
    },

    // UserPhds
    getUserPhds: (userId: string) => readDb().userPhds.filter(up => up.userId === userId),
    getUserPhdById: (id: string) => readDb().userPhds.find(up => up.id === id) || null,
    getUserPhdByPhdId: (userId: string, phdId: string) =>
        readDb().userPhds.find(up => up.userId === userId && up.phdId === phdId) || null,
    createUserPhd: (up: UserPhd) => {
        const db = readDb();
        db.userPhds.push(up);
        writeDb(db);
        return up;
    },
    updateUserPhd: (id: string, updates: Partial<UserPhd>) => {
        const db = readDb();
        const idx = db.userPhds.findIndex(up => up.id === id);
        if (idx === -1) return null;
        db.userPhds[idx] = { ...db.userPhds[idx], ...updates, updatedAt: new Date() };
        writeDb(db);
        return db.userPhds[idx];
    },
};
