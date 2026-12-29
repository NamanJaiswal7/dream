import { NextRequest, NextResponse } from 'next/server';
import { generateWithOllama } from '@/services/ai';
import { parseJsonResponse } from '@/prompts';
import { generateId } from '@/lib/utils';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

interface ParsedCvPayload {
    personalDetails?: {
        fullName?: string;
        email?: string;
        phone?: string;
        location?: string;
        linkedIn?: string;
        github?: string;
        portfolio?: string;
        googleScholar?: string;
        orcid?: string;
        workAuthorization?: string;
    };
    summary?: string;
    skills?: string[];
    experience?: Array<{
        title?: string;
        company?: string;
        location?: string;
        startDate?: string;
        endDate?: string;
        current?: boolean;
        description?: string;
        achievements?: string[];
    }>;
    education?: Array<{
        degree?: string;
        institution?: string;
        location?: string;
        graduationDate?: string;
        gpa?: string;
        achievements?: string[];
    }>;
    projects?: Array<{
        name?: string;
        description?: string;
        technologies?: string[];
        url?: string;
        highlights?: string[];
    }>;
    certifications?: Array<{
        name?: string;
        issuer?: string;
        date?: string;
        url?: string;
    }>;
    researchInterests?: string[];
    publications?: Array<{
        title?: string;
        venue?: string;
        year?: string;
        authors?: string;
        url?: string;
        summary?: string;
    }>;
    theses?: Array<{
        title?: string;
        degree?: string;
        institution?: string;
        year?: string;
        advisor?: string;
        summary?: string;
        url?: string;
    }>;
    academicReferences?: Array<{
        name?: string;
        title?: string;
        institution?: string;
        email?: string;
        relationship?: string;
    }>;
    preferences?: {
        roles?: string[];
        locations?: string[];
        remoteOnly?: boolean;
    };
}

async function extractTextFromFile(file: File): Promise<string> {
    const fileName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || fileName.endsWith('.pdf');
    const isText =
        file.type.startsWith('text/') ||
        fileName.endsWith('.txt') ||
        fileName.endsWith('.md') ||
        fileName.endsWith('.markdown');

    if (isPdf) {
        const buffer = await file.arrayBuffer();
        const { extractText } = await import('unpdf');
        const result = await extractText(new Uint8Array(buffer), { mergePages: true });
        return Array.isArray(result.text) ? result.text.join('\n') : result.text;
    }

    if (isText) {
        return await file.text();
    }

    throw new Error('Unsupported file format. Please upload a PDF, TXT, or Markdown (.md) file.');
}

function buildCvParsePrompt(cvText: string): string {
    const truncated = cvText.slice(0, 14000);
    return `You are a precise CV/Resume parser. Extract ALL structured information from the candidate CV below into a single valid JSON object matching this exact schema. Use empty strings or empty arrays when information is missing. Do NOT invent facts.

\`\`\`json
{
  "personalDetails": {
    "fullName": "",
    "email": "",
    "phone": "",
    "location": "",
    "linkedIn": "",
    "github": "",
    "portfolio": "",
    "googleScholar": "",
    "orcid": "",
    "workAuthorization": ""
  },
  "summary": "",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "title": "",
      "company": "",
      "location": "",
      "startDate": "",
      "endDate": "",
      "current": false,
      "description": "",
      "achievements": [""]
    }
  ],
  "education": [
    {
      "degree": "",
      "institution": "",
      "location": "",
      "graduationDate": "",
      "gpa": "",
      "achievements": [""]
    }
  ],
  "projects": [
    {
      "name": "",
      "description": "",
      "technologies": [""],
      "url": "",
      "highlights": [""]
    }
  ],
  "certifications": [
    { "name": "", "issuer": "", "date": "", "url": "" }
  ],
  "researchInterests": ["topic1", "topic2"],
  "publications": [
    { "title": "", "venue": "", "year": "", "authors": "", "url": "", "summary": "" }
  ],
  "theses": [
    { "title": "", "degree": "", "institution": "", "year": "", "advisor": "", "summary": "", "url": "" }
  ],
  "academicReferences": [
    { "name": "", "title": "", "institution": "", "email": "", "relationship": "" }
  ],
  "preferences": {
    "roles": ["inferred target job/research role titles based on CV"],
    "locations": ["candidate location or preferred locations mentioned"],
    "remoteOnly": false
  }
}
\`\`\`

Return ONLY the JSON object inside a \`\`\`json code block.

--- CANDIDATE CV TEXT ---
${truncated}
--- END CV TEXT ---`;
}

function normalizeParsedProfile(parsed: ParsedCvPayload) {
    return {
        personalDetails: {
            fullName: parsed.personalDetails?.fullName || '',
            email: parsed.personalDetails?.email || '',
            phone: parsed.personalDetails?.phone || '',
            location: parsed.personalDetails?.location || '',
            linkedIn: parsed.personalDetails?.linkedIn || '',
            github: parsed.personalDetails?.github || '',
            portfolio: parsed.personalDetails?.portfolio || '',
            googleScholar: parsed.personalDetails?.googleScholar || '',
            orcid: parsed.personalDetails?.orcid || '',
            workAuthorization: parsed.personalDetails?.workAuthorization || '',
        },
        summary: parsed.summary || '',
        skills: Array.isArray(parsed.skills) ? parsed.skills.filter(Boolean) : [],
        experience: Array.isArray(parsed.experience)
            ? parsed.experience.map(e => ({
                id: generateId(),
                title: e.title || '',
                company: e.company || '',
                location: e.location || '',
                startDate: e.startDate || '',
                endDate: e.endDate || '',
                current: Boolean(e.current),
                description: e.description || '',
                achievements: Array.isArray(e.achievements) ? e.achievements.filter(Boolean) : [],
            }))
            : [],
        education: Array.isArray(parsed.education)
            ? parsed.education.map(e => ({
                id: generateId(),
                degree: e.degree || '',
                institution: e.institution || '',
                location: e.location || '',
                graduationDate: e.graduationDate || '',
                gpa: e.gpa || '',
                achievements: Array.isArray(e.achievements) ? e.achievements.filter(Boolean) : [],
            }))
            : [],
        projects: Array.isArray(parsed.projects)
            ? parsed.projects.map(p => ({
                id: generateId(),
                name: p.name || '',
                description: p.description || '',
                technologies: Array.isArray(p.technologies) ? p.technologies.filter(Boolean) : [],
                url: p.url || '',
                highlights: Array.isArray(p.highlights) ? p.highlights.filter(Boolean) : [],
            }))
            : [],
        certifications: Array.isArray(parsed.certifications)
            ? parsed.certifications.map(c => ({
                id: generateId(),
                name: c.name || '',
                issuer: c.issuer || '',
                date: c.date || '',
                url: c.url || '',
            }))
            : [],
        researchInterests: Array.isArray(parsed.researchInterests)
            ? parsed.researchInterests.filter(Boolean)
            : [],
        publications: Array.isArray(parsed.publications)
            ? parsed.publications.map(p => ({
                id: generateId(),
                title: p.title || '',
                venue: p.venue || '',
                year: p.year || '',
                authors: p.authors || '',
                url: p.url || '',
                summary: p.summary || '',
            }))
            : [],
        theses: Array.isArray(parsed.theses)
            ? parsed.theses.map(t => ({
                id: generateId(),
                title: t.title || '',
                degree: t.degree || '',
                institution: t.institution || '',
                year: t.year || '',
                advisor: t.advisor || '',
                summary: t.summary || '',
                url: t.url || '',
            }))
            : [],
        academicReferences: Array.isArray(parsed.academicReferences)
            ? parsed.academicReferences.map(r => ({
                id: generateId(),
                name: r.name || '',
                title: r.title || '',
                institution: r.institution || '',
                email: r.email || '',
                relationship: r.relationship || '',
            }))
            : [],
        preferences: {
            roles: Array.isArray(parsed.preferences?.roles)
                ? parsed.preferences!.roles.filter(Boolean)
                : [],
            locations: Array.isArray(parsed.preferences?.locations)
                ? parsed.preferences!.locations.filter(Boolean)
                : [],
            remoteOnly: Boolean(parsed.preferences?.remoteOnly),
        },
    };
}

/**
 * POST /api/profile/parse-cv
 * Upload a PDF, TXT, or Markdown CV and parse it into a structured UserProfile via Ollama AI.
 */
export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get('file');

        if (!file || !(file instanceof File)) {
            return NextResponse.json(
                { success: false, error: 'No CV file provided. Please upload a PDF, TXT, or .md file.' },
                { status: 400 }
            );
        }

        if (file.size > MAX_FILE_SIZE_BYTES) {
            return NextResponse.json(
                { success: false, error: 'File is too large (max 10 MB).' },
                { status: 400 }
            );
        }

        const extractedText = (await extractTextFromFile(file)).trim();
        if (extractedText.length < 30) {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Could not extract enough readable text from the file. If it is a scanned PDF, export it as selectable text or TXT/Markdown.',
                },
                { status: 400 }
            );
        }

        try {
            const aiResponse = await generateWithOllama(buildCvParsePrompt(extractedText), 3072);
            const parsed = parseJsonResponse<ParsedCvPayload>(aiResponse);

            if (!parsed) {
                return NextResponse.json(
                    {
                        success: false,
                        error: 'AI returned an unreadable format. Please try again or fill in fields manually.',
                        extractedTextPreview: extractedText.slice(0, 1000),
                    },
                    { status: 422 }
                );
            }

            return NextResponse.json({
                success: true,
                data: normalizeParsedProfile(parsed),
                extractedLength: extractedText.length,
                message: 'CV parsed successfully! Review the fields below and click Save Profile.',
            });
        } catch (aiError) {
            console.error('[ParseCV] Ollama error:', aiError);
            return NextResponse.json(
                {
                    success: false,
                    error: 'Ollama is not reachable. Start Ollama and pull your model (e.g. `ollama pull mistral`) to enable AI CV parsing, or enter your profile manually.',
                    extractedTextPreview: extractedText.slice(0, 1500),
                },
                { status: 503 }
            );
        }
    } catch (error) {
        console.error('[ParseCV] Error:', error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to parse CV',
            },
            { status: 500 }
        );
    }
}
