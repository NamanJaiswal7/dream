import { NextRequest, NextResponse } from 'next/server';
import { UserProfile, Job } from '@/types';

/**
 * POST /api/ai/test
 * Test AI scoring with raw job/profile data (for development)
 */
export async function POST(request: NextRequest) {
    try {
        const { scoreJobMatch } = await import('@/services/ai');

        const body = await request.json();
        const { profile, job } = body;

        if (!profile || !job) {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Both profile and job are required',
                    example: {
                        profile: {
                            userId: 'test',
                            name: 'John Doe',
                            headline: 'Software Engineer',
                            summary: '5 years experience',
                            skills: ['TypeScript', 'React', 'Node.js'],
                            experience: [],
                            education: [],
                        },
                        job: {
                            id: 'test-1',
                            title: 'Senior Software Engineer',
                            company: 'Spotify',
                            description: 'Build amazing music features with React and TypeScript',
                            location: 'Stockholm',
                            url: 'https://spotify.com/jobs/1',
                        }
                    }
                },
                { status: 400 }
            );
        }

        // Create proper typed profile/job objects
        const now = new Date();
        const profileObj: UserProfile = {
            id: profile.id || 'test-profile',
            userId: profile.userId || 'test-user',
            personalDetails: profile.personalDetails || {
                fullName: profile.name || 'Test User',
                email: profile.email || 'test@example.com',
                location: profile.location || '',
            },
            summary: profile.summary || '',
            skills: profile.skills || [],
            experience: profile.experience || [],
            education: profile.education || [],
            projects: profile.projects || [],
            certifications: profile.certifications || [],
            preferences: {
                roles: profile.preferences?.roles || (profile.headline ? [profile.headline] : []),
                locations: profile.preferences?.locations || [],
                remoteOnly: Boolean(profile.preferences?.remoteOnly),
            },
            version: 1,
            createdAt: now,
            updatedAt: now,
        };

        const jobObj: Job = {
            id: job.id || 'test-job',
            externalId: job.externalId || job.id || 'test',
            title: job.title || '',
            company: job.company || '',
            description: job.description || '',
            location: typeof job.location === 'string'
                ? { type: job.location.toLowerCase().includes('remote') ? 'remote' : 'onsite', city: job.location }
                : (job.location || { type: 'onsite' }),
            source: job.source || 'test',
            sourceUrl: job.sourceUrl || job.url || '',
            postedAt: job.postedAt ? new Date(job.postedAt) : now,
            fetchedAt: now,
            salary: job.salary,
            deduplicationHash: job.deduplicationHash || 'test-hash',
            status: 'active',
            visaSponsorship: job.visaSponsorship || 'unknown',
            createdAt: now,
            updatedAt: now,
        };

        console.log('[AI Test] Scoring job:', jobObj.title, 'at', jobObj.company);

        const result = await scoreJobMatch(profileObj, jobObj);

        return NextResponse.json({
            success: true,
            data: result,
        });
    } catch (error) {
        console.error('[AI Test] Error:', error);
        return NextResponse.json(
            { success: false, error: String(error) },
            { status: 500 }
        );
    }
}
