import type { Internship, StudentProfile } from "@/types";

export type InterviewFamily =
  | "software"
  | "data"
  | "finance"
  | "marketing"
  | "engineering"
  | "healthcare"
  | "design"
  | "general";

const GENERAL_QUESTIONS = [
  "Tell me about yourself and why you're interested in this internship.",
  "Tell me about a time you faced a difficult problem on a project or at school. What did you do?",
  "What is something you taught yourself recently, and how did you learn it?",
];

const FAMILY_QUESTIONS: Record<Exclude<InterviewFamily, "general">, string[]> = {
  software: [
    "Walk me through a project you built. What did you build, and what would you do differently now?",
    "How do you debug something when you don't know what's wrong?",
    "Explain a technical concept you know well as if I know nothing about it.",
  ],
  data: [
    "Walk me through a dataset you worked with. What did you find, and how did you check it was right?",
    "How would you explain a chart or result to someone who isn't technical?",
    "Tell me about a time your analysis changed a decision — or would have.",
  ],
  finance: [
    "Walk me through a financial model or analysis you built. What were the key drivers?",
    "How do you check your own work for errors before sharing it?",
    "Explain a finance concept you know well in plain language.",
  ],
  marketing: [
    "Tell me about a campaign, post, or piece of content you created. How did you know if it worked?",
    "How would you get people interested in something nobody has heard of?",
    "Tell me about a time you had to change a message for a different audience.",
  ],
  engineering: [
    "Walk me through a design or build project. What trade-offs did you make?",
    "How do you approach a problem when the requirements aren't clear?",
    "Tell me about a time something you built didn't work. What did you learn?",
  ],
  healthcare: [
    "Why are you drawn to patient care or healthcare work?",
    "Tell me about a time you had to communicate something difficult to someone.",
    "How do you stay organized when several things need attention at once?",
  ],
  design: [
    "Walk me through a design you made. Who was it for, and what feedback changed it?",
    "How do you decide between two directions when both could work?",
    "Describe something you made that you're proud of, and why.",
  ],
};

const GENERAL_FAMILY_QUESTIONS = [
  "Tell me about a project or job you're proud of. What was your part in it?",
  "How do you handle feedback you disagree with?",
  "Where do you want to be in two years, and what are you doing to get there?",
];

const ASK_QUESTIONS: Record<InterviewFamily, string[]> = {
  general: [
    "What does a successful intern accomplish in their first 90 days here?",
    "Who would mentor me, and how often would we meet?",
    "What do former interns go on to do after this program?",
  ],
  software: [
    "How does the team review code, and how do interns get feedback on their work?",
    "What does the release process look like for the team I'd join?",
    "What tools does the team use day to day?",
  ],
  data: [
    "What data tools does the team use day to day?",
    "How are analyses reviewed before they reach decision-makers?",
    "What does a successful intern deliver in their first 90 days?",
  ],
  finance: [
    "What does the month-end close look like for this team?",
    "How much exposure would I get to senior leadership?",
    "What does a successful intern accomplish in their first 90 days?",
  ],
  marketing: [
    "How does the team measure whether a campaign worked?",
    "Who decides the message — and how much room is there to try new ideas?",
    "What does a successful intern accomplish in their first 90 days?",
  ],
  engineering: [
    "What does a typical design review look like here?",
    "How do interns get hands-on time with equipment or systems?",
    "What does a successful intern accomplish in their first 90 days?",
  ],
  healthcare: [
    "What does supervision look like for students on this team?",
    "How does the team handle a busy shift when short-staffed?",
    "What does a successful intern accomplish in their first 90 days?",
  ],
  design: [
    "How does research feed into design decisions here?",
    "What does the critique process look like for junior designers?",
    "What does a successful intern accomplish in their first 90 days?",
  ],
};

export function detectFamily(title: string, major: string): InterviewFamily {
  const t = title.toLowerCase();
  const m = major.toLowerCase();
  const both = `${t} ${m}`;
  if (
    /software|developer|front.?end|back.?end|full.?stack|devops|\bqa\b|quality assurance|mobile|web dev|computer science|information technology/.test(
      both
    )
  ) {
    return "software";
  }
  // Title wins over major: a Financial Analyst is finance even with
  // "analyst" in the title; a Data Analyst is data even for a
  // finance major.
  if (/financ|account|audit|\bbank|investment|treasury|\btax\b/.test(t)) {
    return "finance";
  }
  if (/data|analy|machine learning|\bai\b|scientist|statistics/.test(t)) {
    return "data";
  }
  if (/business|economics|consult/.test(m)) {
    return "finance";
  }
  if (/marketing|content|social media|brand|communication|public relations|\bpr\b|journalism/.test(t)) {
    return "marketing";
  }
  if (
    /civil|mechanical|electrical|chemical|aerospace|industrial|manufacturing|hardware|biomedical/.test(
      t
    )
  ) {
    return "engineering";
  }
  if (/nurs|clinic|health|pharma|patient|medical|biology|biochemistry/.test(t)) {
    return "healthcare";
  }
  if (/design|\bux\b|\bui\b|graphic|visual|media arts/.test(t)) {
    return "design";
  }
  return "general";
}

export function getInterviewQuestions(
  job: Pick<Internship, "title" | "company"> | null,
  profile: StudentProfile
): { family: InterviewFamily; questions: string[]; askQuestions: string[] } {
  const family = detectFamily(job?.title ?? "", profile.major ?? "");
  const specific =
    family === "general" ? GENERAL_FAMILY_QUESTIONS : FAMILY_QUESTIONS[family];
  return {
    family,
    questions: [...GENERAL_QUESTIONS, ...specific],
    askQuestions: ASK_QUESTIONS[family],
  };
}
