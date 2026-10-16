/**
 * Realistic fictional teacher notes with the interpretation a teacher would
 * expect. Only fields listed in `expect` are checked, so each row pins the
 * behavior it exists to protect. `topic: null` means no topic is suggested.
 */
export type GoldenNote = {
  note: string;
  expect: {
    evidenceType?: string;
    topic?: string | null;
    performance?: string | null;
    behavior?: string[];
    notBehavior?: string[];
    supports?: string[];
    context?: string;
    severity?: string;
    communication?: string;
    evidenceQuality?: string;
    needsReview?: boolean;
  };
};

export const GOLDEN_NOTES: Record<string, GoldenNote[]> = {
  inflection: [
    {
      note: "@Mary struggles with multiplying fractions #math",
      expect: {
        evidenceType: "Academic check-in",
        topic: "multiplying fractions",
        performance: "struggling",
      },
    },
    {
      note: "@Stacy has been struggling w/ fractions",
      expect: { evidenceType: "Academic check-in", performance: "struggling" },
    },
    {
      note: "@Mary struggled with place value regrouping #math",
      expect: { topic: "math", performance: "struggling" },
    },
    {
      note: "@Tessa needed 3 reminders to stay seated #behavior",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["redirection"],
        severity: "moderate",
      },
    },
  ],
  negation: [
    {
      note: "@Jeff wasn’t disruptive during the lesson #behavior",
      expect: { notBehavior: ["disruption"], evidenceType: "General observation" },
    },
    {
      note: "@Jeff was disruptive and refused to work #behavior",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["refusal", "disruption"],
      },
    },
    {
      note: "@Eli is no longer struggling with integers #math",
      expect: { performance: null },
    },
    {
      note: "@Tessa was not only disruptive but also loud #behavior",
      expect: { behavior: ["disruption"] },
    },
    {
      note: "@Lena finished the classwork w/o a calculator #math",
      expect: { supports: [], context: "classwork" },
    },
  ],
  data: [
    {
      note: "@Nina got 9/10 on the fractions quiz",
      expect: {
        evidenceType: "Assessment observation",
        performance: "correct",
        context: "quiz",
        evidenceQuality: "contains_data_point",
      },
    },
    {
      note: "@Nina scored 35% on the decimals test",
      expect: {
        evidenceType: "Assessment observation",
        performance: "struggling",
        evidenceQuality: "contains_data_point",
      },
    },
    {
      note: "@Rowan solved 4 out of 5 equations #math",
      expect: {
        evidenceType: "Assessment observation",
        topic: "equations",
        evidenceQuality: "contains_data_point",
      },
    },
    {
      note: "@Caleb went from 48 to 62 wpm",
      expect: {
        evidenceType: "Progress monitoring",
        topic: "reading",
        performance: "improving",
      },
    },
    {
      note: "@Caleb comprehension went from 40% to 75% #reading",
      expect: { evidenceType: "Progress monitoring", performance: "improving" },
    },
    {
      note: "@Jeremy 4 of 5 trials correct on sight words",
      expect: { evidenceType: "Progress monitoring", topic: "reading" },
    },
    {
      note: "@Tessa needed 4 redirects during independent work",
      expect: { evidenceType: "Behavior observation", severity: "moderate" },
    },
  ],
  shorthand: [
    {
      note: "@Rowan used 1:1 support and ext time on the quiz",
      expect: {
        evidenceType: "Accommodation log",
        supports: ["one_on_one_support", "extended_time"],
        context: "quiz",
      },
    },
    {
      note: "@Lena w/ prompts finished the hw",
      expect: { supports: ["prompting"], context: "homework" },
    },
  ],
  falsePositives: [
    {
      note: "@Jonah has a quiz on 9/24",
      expect: { performance: null, evidenceQuality: "needs_more_detail" },
    },
    {
      note: "@Mary good day",
      expect: {
        evidenceType: "General observation",
        topic: null,
        performance: null,
        needsReview: true,
      },
    },
  ],
};
