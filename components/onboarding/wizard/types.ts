/**
 * Shared form shape for the redesigned study-profile questionnaire.
 *
 * Field names and values are identical to the original wizard — they are what
 * `POST /api/onboarding` stores — so the redesign changes appearance and
 * interaction only, never the data contract.
 */
export type OnboardingFormState = {
  discoverySource: string[];
  educationLevel: string;
  country: string;
  curriculumStage: string;
  stateRegion: string;
  subjects: string[];
  examBoards: Record<string, string>;
  subjectTiers: Record<string, string>;
  universitySubject: string;
  learningStyle: string[];
  goal: string;
};

export const INITIAL_ONBOARDING_FORM: OnboardingFormState = {
  discoverySource: [],
  educationLevel: "",
  country: "United Kingdom",
  curriculumStage: "",
  stateRegion: "",
  subjects: [],
  examBoards: {},
  subjectTiers: {},
  universitySubject: "",
  learningStyle: ["Step-by-step"],
  goal: ""
};

export function toggleValue(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}
