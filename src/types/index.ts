export interface StudentProfile {
  id: string;
  name: string;
  email: string;
  linkedinUrl?: string;
  university: string;
  major: string;
  graduationYear?: number;
  gpa?: number;
  skills: string[];
  preferredLocations: string[];
  preferredIndustries: string[];
  /** Companies the student asked us to watch: up to 5, checked
   *  directly on their Greenhouse/Lever job boards. */
  targetCompanies: string[];
  remotePreference: "remote" | "hybrid" | "onsite" | "any";
  bio?: string;
  resumeText?: string;
  resumeFileName?: string;
}

export type EmploymentKind = "intern" | "co-op" | "full-time" | "contract" | "other";

export interface Internship {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  type: "internship" | "co-op" | "full-time";
  /** Badge-friendly classification */
  employmentKind: EmploymentKind;
  duration: string;
  description: string;
  requirements: string[];
  skills: string[];
  industry: string;
  applicationUrl: string;
  postedDate: string;
  deadline?: string;
  salary?: string;
  source: "handshake" | "linkedin" | "indeed" | "company" | "other" | "remotive" | "greenhouse" | "adzuna" | "jsearch";
}

export interface RankedInternship extends Internship {
  matchScore: number;
  matchReasons: string[];
}

export interface Application {
  id: string;
  internshipId: string;
  internshipTitle: string;
  company: string;
  status: "saved" | "applied" | "interview" | "offer" | "rejected" | "withdrawn";
  appliedAt?: string;
  notes?: string;
  coverLetter?: string;
  tailoredResume?: string;
  tailoredResumeNotes?: string;
}

export interface CoverLetterRequest {
  internshipId: string;
  studentProfile: StudentProfile;
  internship: Internship;
  tone?: "professional" | "enthusiastic" | "concise";
}
