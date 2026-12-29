import { PhdDocumentType, PhdPosition, UserProfile, JobScoreResult } from '@/types';
import { generateWithOllama } from '@/services/ai';
import { parseJsonResponse, parseMarkdownResponse } from '@/prompts';

function formatProfileContext(profile: UserProfile): string {
    const p = profile.personalDetails;
    const publications = (profile.publications || [])
        .map(pub => `- "${pub.title}" (${pub.venue}, ${pub.year})${pub.summary ? `: ${pub.summary}` : ''}`)
        .join('\n');
    const theses = (profile.theses || [])
        .map(t => `- ${t.degree}: "${t.title}" (${t.institution}, ${t.year})${t.advisor ? ` | Advisor: ${t.advisor}` : ''}${t.summary ? ` — ${t.summary}` : ''}`)
        .join('\n');
    const experience = (profile.experience || [])
        .map(e => `- ${e.title} at ${e.company} (${e.startDate} - ${e.current ? 'Present' : e.endDate || ''}): ${e.description}`)
        .join('\n');
    const education = (profile.education || [])
        .map(e => `- ${e.degree}, ${e.institution} (${e.graduationDate})${e.gpa ? ` | GPA: ${e.gpa}` : ''}`)
        .join('\n');
    const projects = (profile.projects || [])
        .map(pr => `- ${pr.name}: ${pr.description} [${(pr.technologies || []).join(', ')}]`)
        .join('\n');

    return `Name: ${p?.fullName || 'Candidate'}
Email: ${p?.email || ''}
Location: ${p?.location || 'Not specified'}
Research Interests: ${(profile.researchInterests || []).join(', ') || 'Not specified'}
Summary: ${profile.summary || 'Not provided'}
Skills: ${(profile.skills || []).join(', ') || 'Not specified'}
Education:\n${education || 'None listed'}
Theses / Dissertations:\n${theses || 'None listed'}
Publications:\n${publications || 'None listed'}
Experience:\n${experience || 'None listed'}
Projects:\n${projects || 'None listed'}`;
}

function formatPhdContext(phd: PhdPosition): string {
    const loc = phd.location?.type === 'remote'
        ? 'Remote'
        : [phd.location?.city, phd.location?.country].filter(Boolean).join(', ') || 'Not specified';
    return `Title: ${phd.title}
Type: ${phd.phdType === 'industrial_phd' ? 'Industrial PhD (Industry + Academia)' : 'Academic / University PhD'}
Institution / Company: ${phd.institution}${phd.partnerCompany ? ` (Partner: ${phd.partnerCompany})` : ''}
Supervisor / PI: ${phd.supervisor || 'Not listed'}
Research Area: ${phd.researchArea || 'Not specified'}
Location: ${loc}
Funding / Stipend: ${phd.funding || 'Not specified'}
Deadline: ${phd.deadline || 'Not specified'}
Description:\n${phd.description || 'No full description provided yet.'}`;
}

export async function scorePhdMatch(
    profile: UserProfile,
    phd: PhdPosition
): Promise<JobScoreResult> {
    const prompt = `You are an expert academic and industrial PhD admissions advisor.
Evaluate how well this candidate matches the PhD opportunity below. Consider research interest alignment, publications/thesis relevance, academic background, technical skills, and (for Industrial PhDs) applied engineering experience.

## Candidate Profile
${formatProfileContext(profile)}

## PhD Opportunity
${formatPhdContext(phd)}

Return ONLY valid JSON:
\`\`\`json
{
  "score": <0-100>,
  "strengths": ["<strength 1>", "<strength 2>"],
  "gaps": ["<gap 1>", "<gap 2>"],
  "reasoning": "<2-3 sentence honest evaluation>"
}
\`\`\``;

    const text = await generateWithOllama(prompt, 1024);
    const parsed = parseJsonResponse<{
        score: number;
        strengths: string[];
        gaps: string[];
        reasoning: string;
    }>(text);

    if (!parsed) {
        const match = text.match(/score[:\s]*(\d+)/i);
        return {
            score: Math.min(100, Math.max(0, match ? parseInt(match[1], 10) : 50)),
            strengths: [],
            gaps: [],
            reasoning: text.slice(0, 400),
        };
    }

    const numeric = Number(parsed.score);
    return {
        score: Number.isFinite(numeric) ? Math.min(100, Math.max(0, numeric)) : 50,
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
        gaps: Array.isArray(parsed.gaps) ? parsed.gaps : [],
        reasoning: parsed.reasoning || '',
    };
}

export async function generatePhdDocument(
    profile: UserProfile,
    phd: PhdPosition,
    docType: PhdDocumentType
): Promise<string> {
    const candidateName = profile.personalDetails?.fullName || 'Candidate';
    const piGreeting = phd.supervisor ? `Dear Prof. / Dr. ${phd.supervisor},` : 'Dear Hiring / Admissions Committee,';

    const instructions: Record<PhdDocumentType, string> = {
        sop: `Write a compelling, authentic Statement of Purpose (600–850 words) tailored to this ${phd.phdType === 'industrial_phd' ? 'Industrial PhD' : 'University PhD'}.
Include: (1) research motivation & why this exact lab/institution/problem, (2) relevant past thesis, publications, projects, or engineering impact, (3) clear research direction you hope to pursue during the PhD, and (4) why you are ready for doctoral research. Output clean Markdown.`,
        proposal: `Draft a structured PhD Research Proposal Outline (700–950 words) tailored to this position.
Use sections: # Title, ## 1. Background & Motivation, ## 2. Problem Statement & Research Questions, ## 3. Proposed Methodology, ## 4. Expected Contributions & Impact${phd.phdType === 'industrial_phd' ? ' (including industry applicability)' : ''}, ## 5. Rough Timeline (Years 1–3/4), ## 6. Candidate Fit. Ground it in the candidate's real background. Output clean Markdown.`,
        pi_email: `Write a concise, genuine cold email (150–220 words) from ${candidateName} to ${phd.supervisor || 'the prospective supervisor / program coordinator'} inquiring about this PhD position.
Start with: "Subject: Prospective PhD Applicant — ${phd.title}" followed by "${piGreeting}".
Mention 1–2 specific overlaps between the candidate's thesis/publications/skills and the project, and close with a polite request for a brief 15-minute chat.`,
        resume: `Create an academic + research-focused CV tailored for this PhD position in clean Markdown. Prioritize Education, Research Interests, Publications, Thesis/Dissertations, Research & Engineering Experience, Projects, and Technical Skills. Do NOT invent credentials.`,
        cover_letter: `Write a clear, authentic 3–4 paragraph PhD application cover letter (300–400 words) from ${candidateName} tailored to ${phd.institution} (${phd.title}). Highlight research alignment, relevant experience/publications, and enthusiasm for both rigor and impact. Output plain text or clean Markdown.`,
    };

    const prompt = `You are helping ${candidateName} apply for a PhD position. Use ONLY real facts from the candidate's profile below (never invent publications, GPAs, or employers).

## Candidate Profile
${formatProfileContext(profile)}

## Target PhD Position
${formatPhdContext(phd)}

## Task
${instructions[docType]}`;

    const text = await generateWithOllama(prompt, 2500);
    return parseMarkdownResponse(text);
}
