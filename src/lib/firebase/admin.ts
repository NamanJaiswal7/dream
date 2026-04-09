import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

let app: App | undefined;
let db: Firestore | undefined;
let dbSettingsApplied = false;

function getFirebaseAdmin(): { app: App; db: Firestore } {
    if (!app) {
        const existingApps = getApps();

        if (existingApps.length > 0) {
            app = existingApps[0];
        } else {
            const projectId = process.env.FIREBASE_PROJECT_ID;
            const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
            const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

            if (!projectId || !clientEmail || !privateKey) {
                throw new Error('Missing Firebase Admin credentials. Check environment variables.');
            }

            app = initializeApp({
                credential: cert({
                    projectId,
                    clientEmail,
                    privateKey,
                }),
            });
        }
    }

    if (!db) {
        db = getFirestore(app);
    }

    // Use REST transport instead of gRPC to avoid SSL/ALPN negotiation failures
    // (error: "tlsv1 alert no application protocol") which can happen with
    // certain proxies, firewalls, or Node.js/OpenSSL versions.
    if (!dbSettingsApplied) {
        try {
            db.settings({ preferRest: true });
        } catch {
            // settings() may fail if Firestore was already used — that's OK,
            // it means settings were already applied or defaults are in use.
        }
        dbSettingsApplied = true;
    }

    return { app, db };
}

export function getDb(): Firestore {
    return getFirebaseAdmin().db;
}

export { getFirebaseAdmin };
