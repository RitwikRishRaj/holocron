// HOLOCRON 2027 Project Evaluation Framework: 6 categories x 3 criteria, each 0-5, 90 max.
// teams.scores stores the 18 scores in exactly this order; never reorder, only append a new version.
export const RUBRIC = [
  {
    category: "Functionality & Problem Solving",
    criteria: [
      ["Problem understanding & relevance", "Addresses the selected HOLOCRON problem statement and shows a clear understanding of the intended users and pain point."],
      ["Core feature implementation", "The main promised features work in a complete, demonstrable workflow; credit is for working implementation, not presentation claims."],
      ["Output quality & practical value", "Outputs are relevant and accurate enough for the intended use, and the solution gives its target users a useful outcome."],
    ],
  },
  {
    category: "Code Quality & Architecture",
    criteria: [
      ["Code readability & organisation", "Clear names, consistent structure and understandable organisation, so another developer can follow it."],
      ["Architecture & modularity", "Divided into appropriate components with clear responsibilities; the chosen technologies fit the requirements."],
      ["Efficiency & maintainability", "Avoids unnecessary complexity, handles expected failures appropriately and can be maintained or extended."],
    ],
  },
  {
    category: "Testing & Reliability",
    criteria: [
      ["Functional test coverage", "The main features and key user workflows are tested, with evidence such as test cases, logs or results."],
      ["Edge cases & invalid-input testing", "Checked with boundary conditions, unusual inputs and invalid data, and handles them appropriately."],
      ["Reliability & test evidence", "Repeated runs give consistent results; failures are identified, recorded and addressed rather than hidden."],
    ],
  },
  {
    category: "UI/UX & User Experience",
    criteria: [
      ["Interface design & clarity", "The interface or interaction method is clear, consistent and presents important information understandably."],
      ["Navigation & usability", "Users find and operate the main features without unnecessary steps or avoidable confusion."],
      ["Responsiveness & user interaction", "Responds appropriately to user actions with useful feedback; accessibility and device adaptation are considered."],
    ],
  },
  {
    category: "Security & Safety",
    criteria: [
      ["Application security", "Inputs, uploaded files and external integrations are validated and handled safely; common misuse paths are considered."],
      ["Data protection", "Credentials and sensitive information are not exposed unnecessarily; access permissions and data handling are appropriate."],
      ["Responsible AI & anti-cheating compliance", "Follows responsible-use practices and gives no prohibited assistance on active competitive programming contests."],
    ],
  },
  {
    category: "Documentation & Team Contribution",
    criteria: [
      ["Documentation & setup", "A developer can understand the purpose, technical structure and steps to install or run it."],
      ["Usage & demonstration", "Instructions explain the important features, and the team can demonstrate the intended workflow."],
      ["Team understanding & contribution", "Members explain their responsibilities and implementation details, showing meaningful contribution and collaboration."],
    ],
  },
] as const;

export const CRITERIA = RUBRIC.flatMap((c): readonly (readonly [string, string])[] => c.criteria);
export const MAX = CRITERIA.length * 5;

export const SCALE = [
  [0, "Not demonstrated", "Missing, non-functional, or no verifiable evidence."],
  [1, "Attempted", "An attempt is visible, but largely ineffective or incomplete."],
  [2, "Limited achievement", "Only a small part is implemented, or the evidence is weak."],
  [3, "Partially achieved", "The basic requirement is met, but notable gaps remain."],
  [4, "Mostly achieved", "Implemented and demonstrated, with only minor limitations."],
  [5, "Fully achieved", "Complete, correct and clearly demonstrated; no material gaps."],
] as const;

// Recorded separately from the score.
export const COMPLIANCE = {
  pass: { label: "Pass", detail: "No prohibited live-contest assistance identified.", tone: "success" },
  review: { label: "Requires review", detail: "A potential compliance concern needs investigation.", tone: "warning" },
  violation: { label: "Suspected intentional violation", detail: "Refer for disqualification review.", tone: "error" },
  not_assessed: { label: "Not assessed", detail: "The compliance review has not been completed.", tone: "neutral" },
} as const;
export type Compliance = keyof typeof COMPLIANCE;

export const classify = (total: number) =>
  total >= 81 ? "Exceptional"
  : total >= 72 ? "Excellent"
  : total >= 63 ? "Strong"
  : total >= 54 ? "Good"
  : total >= 45 ? "Average"
  : "Needs improvement";

export const categoryTotals = (scores: readonly number[]) =>
  RUBRIC.map((_, i) => scores[i * 3] + scores[i * 3 + 1] + scores[i * 3 + 2]);
