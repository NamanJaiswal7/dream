// Core Types for AI Job Discovery Platform

import { Timestamp } from 'firebase/firestore';

// ============================================
// User & Profile Types
// ============================================

export interface User {
  id: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PersonalDetails {
  fullName: string;
  email: string;
  phone?: string;
  location: string;
  linkedIn?: string;
  github?: string;
  portfolio?: string;
  googleScholar?: string;
  orcid?: string;
  workAuthorization?: string;
}

export interface Publication {
  id: string;
  title: string;
  venue: string;
  year: string;
  authors?: string;
  url?: string;
  summary?: string;
}

export interface Thesis {
  id: string;
  title: string;
  degree: string;
  institution: string;
  year: string;
  advisor?: string;
  summary?: string;
  url?: string;
}

export interface AcademicReference {
  id: string;
  name: string;
  title: string;
  institution: string;
  email?: string;
  relationship?: string;
}

export interface Experience {
  id: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description: string;
  achievements: string[];
}

export interface Education {
  id: string;
  degree: string;
  institution: string;
  location: string;
  graduationDate: string;
  gpa?: string;
  achievements?: string[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  url?: string;
  highlights: string[];
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url?: string;
}

export interface UserPreferences {
  roles: string[];
  locations: string[];
  remoteOnly: boolean;
  salaryRange?: {
    min: number;
    max: number;
    currency: string;
  };
}

export interface UserProfile {
  id: string;
  userId: string;
  personalDetails: PersonalDetails;
  summary: string;
  skills: string[];
  experience: Experience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  researchInterests?: string[];
  publications?: Publication[];
  theses?: Thesis[];
  academicReferences?: AcademicReference[];
  preferences: UserPreferences;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// Job Types
// ============================================

export type LocationType = 'remote' | 'onsite' | 'hybrid';

export interface JobLocation {
  type: LocationType;
  country?: string;
  city?: string;
  region?: string;
}

export type SalaryPeriod = 'year' | 'month' | 'hour';

export interface JobSalary {
  min?: number;
  max?: number;
  currency: string;
  period: SalaryPeriod;
}

export interface CompanyInfo {
  description?: string;
  size?: string;
  industry?: string;
  website?: string;
  values?: string[];
}

export type JobStatus = 'active' | 'expired' | 'filled';

export type VisaSponsorshipStatus = 'yes' | 'no' | 'unknown';

export interface Job {
  id: string;
  externalId: string;
  title: string;
  company: string;
  description: string;
  location: JobLocation;
  source: string;
  sourceUrl: string;
  postedAt: Date;
  fetchedAt: Date;
  salary?: JobSalary;
  requirements?: string[];
  benefits?: string[];
  companyInfo?: CompanyInfo;
  deduplicationHash: string;
  status: JobStatus;
  visaSponsorship: VisaSponsorshipStatus;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// User Job (Enriched with AI) Types
// ============================================

export type ApplicationStatus =
  | 'not_applied'
  | 'applied'
  | 'interviewing'
  | 'rejected'
  | 'offer';

export interface UserJob {
  id: string;
  userId: string;
  jobId: string;
  job?: Job; // Populated when fetched
  matchScore: number;
  matchReasoning: string;
  strengths: string[];
  gaps: string[];
  generatedResume?: string;
  generatedCoverLetter?: string;
  applicationStatus: ApplicationStatus;
  appliedAt?: Date;
  notes?: string;
  favorite: boolean;
  hidden: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// Scraper Types
// ============================================

export interface JobSearchParams {
  titles: string[];
  locations: string[];
  remoteOnly: boolean;
  datePosted?: 'day' | 'week' | 'month';
  maxResults?: number;
}

export interface RawJobListing {
  externalId: string;
  title: string;
  company: string;
  description: string;
  location: string;
  url: string;
  postedAt?: Date;
  salary?: string;
  source: string;
  visaSponsorship?: VisaSponsorshipStatus;
}

// ============================================
// AI Types
// ============================================

export interface JobScoreResult {
  score: number;
  strengths: string[];
  gaps: string[];
  reasoning: string;
}

export interface GeneratedResume {
  content: string;
  format: 'markdown' | 'html';
  generatedAt: Date;
}

export interface GeneratedCoverLetter {
  content: string;
  format: 'markdown' | 'html';
  generatedAt: Date;
}

// ============================================
// API Response Types
// ============================================

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// ============================================
// Filter & Query Types
// ============================================

export interface JobFilters {
  search?: string;
  location?: string;
  remote?: boolean;
  source?: string;
  minScore?: number;
  maxScore?: number;
  status?: ApplicationStatus | 'all';
  visaSponsorship?: VisaSponsorshipStatus;
  sortBy?: 'score' | 'date' | 'company' | 'title';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

// ============================================
// Cron Types
// ============================================

export interface CronJobStatus {
  lastRun?: Date;
  nextRun?: Date;
  status: 'idle' | 'running' | 'success' | 'failed';
  lastError?: string;
  jobsFetched?: number;
  newJobs?: number;
}

// ============================================
// Firestore Converter Types
// ============================================

export interface FirestoreTimestampData {
  _seconds: number;
  _nanoseconds: number;
}

export type DateOrTimestamp = Date | Timestamp | FirestoreTimestampData | string;

// ============================================
// LaTeX Resume Types
// ============================================

export interface LatexResumeExperience {
  id: string;
  title: string;
  company: string;
  location: string;
  dates: string;
  bullets: string[];
}

export interface LatexResumeProject {
  id: string;
  name: string;
  tech: string;
  date: string;
  bullets: string[];
}

export interface LatexResumeEducation {
  id: string;
  institution: string;
  degree: string;
  location: string;
  date: string;
  bullets: string[];
}

export interface LatexResumeSkills {
  languages: string;
  frameworks: string;
  cloud: string;
  databases: string;
  tools: string;
}

export interface LatexResumePersonalInfo {
  name: string;
  email: string;
  phone: string;
  linkedin: string;
}

export interface LatexResumeData {
  summary: string;
  experiences: LatexResumeExperience[];
  projects: LatexResumeProject[];
  skills: LatexResumeSkills;
  education: LatexResumeEducation[];
}

export interface LatexResume {
  id: string;
  userId: string;
  jobId: string;
  personalInfo: LatexResumePersonalInfo;
  data: LatexResumeData;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// App Settings Types
// ============================================

export interface AppSettings {
  userId: string;
  defaultTitles: string[];
  defaultLocations: string[];
  defaultPhdTopics: string[];
  cronSchedule: string;
  updatedAt: Date;
}

// ============================================
// PhD Discovery & Tracking Types
// ============================================

export type PhdType = 'industrial_phd' | 'academic_phd';

export type PhdApplicationStatus =
  | 'not_applied'
  | 'shortlisted'
  | 'contacted_pi'
  | 'proposal_drafted'
  | 'applied'
  | 'interviewing'
  | 'offer'
  | 'rejected';

export type PhdDocumentType =
  | 'sop'
  | 'proposal'
  | 'pi_email'
  | 'resume'
  | 'cover_letter';

export interface PhdPosition {
  id: string;
  externalId: string;
  title: string;
  institution: string; // University, lab, or company (for industrial PhD)
  partnerCompany?: string; // Industry partner if joint/industrial PhD
  phdType: PhdType;
  description: string;
  location: JobLocation;
  source: string;
  sourceUrl: string;
  supervisor?: string; // PI / Advisor name
  supervisorEmail?: string;
  researchArea?: string;
  funding?: string; // Salary / stipend / scholarship details
  duration?: string; // e.g., "3 years", "4 years"
  deadline?: string; // ISO date string or human-readable deadline
  postedAt: Date;
  fetchedAt: Date;
  deduplicationHash: string;
  status: JobStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPhd {
  id: string;
  userId: string;
  phdId: string;
  phd?: PhdPosition;
  matchScore: number;
  matchReasoning: string;
  strengths: string[];
  gaps: string[];
  applicationStatus: PhdApplicationStatus;
  appliedAt?: Date;
  contactedPiAt?: Date;
  notes?: string;
  favorite: boolean;
  hidden: boolean;
  documents?: Partial<Record<PhdDocumentType, string>>;
  createdAt: Date;
  updatedAt: Date;
}

export interface PhdFilters {
  search?: string;
  phdType?: PhdType | 'all';
  location?: string;
  researchArea?: string;
  source?: string;
  status?: PhdApplicationStatus | 'all';
  sortBy?: 'date' | 'deadline' | 'institution' | 'title' | 'score';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface PhdSearchParams {
  topics: string[];
  locations: string[];
  phdTypes?: PhdType[];
  maxResults?: number;
}

export interface RawPhdListing {
  externalId: string;
  title: string;
  institution: string;
  partnerCompany?: string;
  phdType?: PhdType;
  description: string;
  location: string;
  url: string;
  supervisor?: string;
  supervisorEmail?: string;
  researchArea?: string;
  funding?: string;
  duration?: string;
  deadline?: string;
  postedAt?: Date;
  source: string;
}

export interface SavedDocumentRecord {
  id: string;
  jobId: string;
  type: 'resume' | 'cover-letter';
  content: string;
  createdAt: Date;
  updatedAt: Date;
}


