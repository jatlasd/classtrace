/**
 * Realistic fictional teacher notes with the interpretation a teacher would
 * expect. Only fields listed in `expect` are checked, so each row pins the
 * behavior it exists to protect. `topic: null` means no topic is suggested.
 */
export type GoldenNote = {
  note: string;
  expect: {
    evidenceType?: string;
    domain?: string;
    topic?: string | null;
    performance?: string | null;
    behavior?: string[];
    notBehavior?: string[];
    supports?: string[];
    context?: string;
    severity?: string;
    communication?: string;
    evidenceQuality?: string;
    suggestedFollowUps?: string[];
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
      expect: { topic: "place value", performance: "struggling" },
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
      expect: { notBehavior: ["disruption"] },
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
      expect: { performance: "improving" },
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
  negationMore: [
    {
      note: "@Owen didn't need help on the exit ticket",
      expect: {
        evidenceType: "Assessment observation",
        performance: "independent",
        context: "exit_ticket",
      },
    },
    {
      note: "@Eli was not off task at all today",
      expect: { notBehavior: ["off_task"] },
    },
    {
      note: "@Eli no disruptions during whole group",
      expect: { notBehavior: ["disruption"], context: "whole_group" },
    },
    {
      note: "@Tessa didn't argue with peers today",
      expect: { notBehavior: ["peer_conflict"] },
    },
    {
      note: "@Jonah never refused once this week",
      expect: { notBehavior: ["refusal"] },
    },
    {
      note: "@Stacy no reminders needed",
      expect: { evidenceType: "General observation" },
    },
    {
      note: "@Owen wouldn’t start the warm-up",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["work initiation"],
        context: "warmup",
      },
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
        topic: "fluency",
        performance: "improving",
      },
    },
    {
      note: "@Caleb comprehension went from 40% to 75% #reading",
      expect: { evidenceType: "Progress monitoring", performance: "improving" },
    },
    {
      note: "@Jeremy 4 of 5 trials correct on sight words",
      expect: { evidenceType: "Progress monitoring", topic: "sight words" },
    },
    {
      note: "@Mary order of operations exit ticket 2/5",
      expect: {
        topic: "order of operations",
        performance: "struggling",
        context: "exit_ticket",
      },
    },
    {
      note: "@Eli 100% on spelling test",
      expect: { evidenceType: "Assessment observation", performance: "correct" },
    },
    {
      note: "@Lena accuracy 4/10 on the math probe",
      expect: { evidenceType: "Progress monitoring", performance: "struggling" },
    },
    {
      note: "@Tessa from 2 to 6 correct on the probe",
      expect: { evidenceType: "Progress monitoring", performance: "improving" },
    },
    {
      note: "@Rowan 3 out of 4 on the exit ticket",
      expect: {
        evidenceType: "Assessment observation",
        evidenceQuality: "contains_data_point",
      },
    },
    {
      note: "@Jeff multiplication facts 7s and 8s timed test 18/25",
      expect: { topic: "multiplication facts", performance: null },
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
      expect: { context: "homework", evidenceQuality: "contains_support" },
    },
    {
      note: "@Caleb combining like terms with prompting",
      expect: {
        topic: "combining like terms",
        performance: "needed support",
        supports: ["prompting"],
      },
    },
    {
      note: "@Owen sat with him 1:1 and modeled the first problem",
      expect: {
        evidenceType: "Accommodation log",
        supports: ["one_on_one_support", "modeling"],
      },
    },
    {
      note: "@Jeff called mom about the missing work",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
    {
      note: "@Mary decoded cvc words with support",
      expect: { topic: "phonics", performance: "needed support" },
    },
    {
      note: "@Iris solved two step equations w/o help",
      expect: { topic: "equations", performance: "independent" },
    },
  ],
  math: [
    {
      note: "@Nina worked on long division and needed help with the remainders",
      expect: {
        evidenceType: "Academic check-in",
        topic: "long division",
        performance: "needed support",
      },
    },
    {
      note: "@Caleb knows his times tables up to 5s",
      expect: { topic: "multiplication facts" },
    },
    {
      note: "@Jeremy compared fractions using fraction bars",
      expect: { topic: "comparing fractions", supports: ["visual_support"] },
    },
    {
      note: "@Jonah needs to work on capitalization and punctuation",
      expect: { topic: "writing" },
    },
    {
      note: "@Stacy found equivalent fractions independently",
      expect: { topic: "equivalent fractions", performance: "independent" },
    },
    {
      note: "@Owen confused about place value in the hundreds",
      expect: { topic: "place value", performance: "struggling" },
    },
    {
      note: "@Rowan graphed ordered pairs on the coordinate plane",
      expect: { topic: "coordinate plane" },
    },
    {
      note: "@Eli calculated area and perimeter of rectangles",
      expect: { topic: "area and perimeter" },
    },
    {
      note: "@Lena rounded to the nearest ten",
      expect: { topic: "rounding and estimation" },
    },
    {
      note: "@Tessa worked on ratios and unit rate",
      expect: { topic: "ratios and rates" },
    },
    {
      note: "@Jonah found the volume of a rectangular prism",
      expect: { topic: "volume" },
    },
    {
      note: "@Jeremy counted to 100 by tens",
      expect: { topic: "counting" },
    },
    {
      note: "@Stacy subtracting with regrouping, still confused",
      expect: { topic: "subtraction", performance: "struggling" },
    },
    {
      note: "@Nina simplified fractions to lowest terms",
      expect: { topic: "simplifying fractions" },
    },
    {
      note: "@Mary not getting long division",
      expect: {
        evidenceType: "Academic check-in",
        topic: "long division",
        performance: "struggling",
      },
    },
    {
      note: "@Caleb hasn't shown mastery of decimals",
      expect: { topic: "decimals", performance: null },
    },
    {
      note: "@Mary added fractions with unlike denominators independently",
      expect: { topic: "adding fractions", performance: "independent" },
    },
  ],
  reading: [
    {
      note: "@Jeff blending sounds in small group",
      expect: { topic: "phonemic awareness", context: "small_group" },
    },
    {
      note: "@Nina read the passage and answered comprehension questions",
      expect: { topic: "comprehension" },
    },
    {
      note: "@Caleb made an inference using text evidence",
      expect: { topic: "reading" },
    },
    {
      note: "@Owen identified the main idea and key details",
      expect: { topic: "main idea" },
    },
    {
      note: "@Iris retold the story with beginning middle end",
      expect: { topic: "retelling" },
    },
    {
      note: "@Stacy struggled with figurative language, especially similes",
      expect: { topic: "figurative language", performance: "struggling" },
    },
    {
      note: "@Rowan described the character traits of the narrator",
      expect: { topic: "character analysis" },
    },
    {
      note: "@Eli practiced sight words during centers",
      expect: { topic: "sight words", context: "centers" },
    },
    {
      note: "@Lena found the theme of the story",
      expect: { topic: "theme" },
    },
    {
      note: "@Iris used context clues to figure out vocabulary",
      expect: { topic: "vocabulary" },
    },
    {
      note: "@Rowan sounded out multisyllabic words",
      expect: { topic: "decoding" },
    },
    {
      note: "@Eli summarized the chapter in 3 sentences",
      expect: { topic: "summarizing" },
    },
    {
      note: "@Lena made predictions before reading",
      expect: { topic: "predicting" },
    },
    {
      note: "@Tessa compared and contrasted two texts",
      expect: { topic: "text structure" },
    },
    {
      note: "@Jonah point of view, first person vs third person",
      expect: { topic: "point of view" },
    },
    {
      note: "@Mary used a reading strategy independently #reading",
      expect: {
        evidenceType: "Academic check-in",
        topic: "reading",
        performance: "independent",
      },
    },
  ],
  writing: [
    {
      note: "@Tessa wrote a complete paragraph with a topic sentence",
      expect: { topic: "paragraph structure" },
    },
    {
      note: "@Jeff revised his opinion piece and added details",
      expect: { topic: "writing" },
    },
    {
      note: "@Miles handwriting is hard to read, letter formation",
      expect: { topic: "handwriting" },
    },
    {
      note: "@Nina wrote a narrative with dialogue",
      expect: { topic: "narrative writing" },
    },
    {
      note: "@Caleb used transition words in his essay",
      expect: { topic: "transitions", context: "unclear" },
    },
    {
      note: "@Miles wrote run-on sentences again",
      expect: { topic: "sentence structure" },
    },
    {
      note: "@Stacy wrote a strong thesis and counterclaim",
      expect: { topic: "argumentative writing" },
    },
    {
      note: "@Mary needs to proofread her writing",
      expect: { topic: "editing" },
    },
    {
      note: "@Eli plot twist in his story writing",
      expect: { topic: "narrative writing" },
    },
    {
      note: "@Iris spelling words 8/10 correct",
      expect: { evidenceType: "Assessment observation", topic: "spelling" },
    },
  ],
  behavior: [
    {
      note: "@Owen refused to do the worksheet and put his head down",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["refusal", "shutdown"],
      },
    },
    {
      note: "@Jeff kept calling out during the mini lesson",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["disruption"],
        context: "whole_group",
      },
    },
    {
      note: "@Tessa argued with a peer at recess",
      expect: { behavior: ["peer conflict"], context: "lunch_recess" },
    },
    {
      note: "@Miles hit another student in line",
      expect: {
        evidenceType: "Behavior observation",
        behavior: ["physical aggression"],
        severity: "safety_related",
      },
    },
    {
      note: "@Caleb eloped from the classroom, admin notified",
      expect: {
        domain: "behavior_social_emotional", topic: null,
        behavior: ["elopement"],
        severity: "safety_related",
      },
    },
    {
      note: "@Rowan was crying and dysregulated after lunch",
      expect: { behavior: ["dysregulation"], context: "lunch_recess" },
    },
    {
      note: "@Lena needed several reminders to stay on task",
      expect: { behavior: ["redirection"], severity: "moderate" },
    },
    {
      note: "@Iris was distracted and talking during the lesson",
      expect: { evidenceType: "Behavior observation", behavior: ["off task"] },
    },
    {
      note: "@Iris wouldn't start the assignment until I sat with her",
      expect: {
        behavior: ["work initiation"],
        supports: ["one_on_one_support"],
      },
    },
    {
      note: "@Miles called out repeatedly, sent to office",
      expect: { behavior: ["disruption"], severity: "significant" },
    },
    {
      note: "@Nina pushed a classmate during recess",
      expect: { behavior: ["physical aggression"] },
    },
    {
      note: "@Rowan threw his pencil and cried",
      expect: { behavior: ["physical aggression", "dysregulation"] },
    },
    {
      note: "@Iris wandered the room instead of working",
      expect: { evidenceType: "Behavior observation", behavior: ["off task"] },
    },
    {
      note: "@Eli zoned out during the read aloud",
      expect: { evidenceType: "Behavior observation", behavior: ["attention"] },
    },
    {
      note: "@Miles left the room without permission",
      expect: { behavior: ["elopement"], severity: "significant" },
    },
    {
      note: "@Jonah blurted answers and interrupted",
      expect: { behavior: ["disruption"], notBehavior: ["participation"] },
    },
    {
      note: "@Stacy participated and raised her hand often",
      expect: { behavior: ["participation"] },
    },
    {
      note: "@Jonah needed 2 redirections",
      expect: { evidenceType: "Behavior observation", behavior: ["redirection"] },
    },
  ],
  executiveFunctioning: [
    {
      note: "@Jeremy forgot his homework again",
      expect: { domain: "executive_functioning", topic: null, behavior: ["organization"] },
    },
    {
      note: "@Owen lost his planner and has missing assignments",
      expect: { domain: "executive_functioning", topic: null },
    },
    {
      note: "@Nina had trouble following multi-step directions",
      expect: { domain: "executive_functioning", topic: null },
    },
    {
      note: "@Caleb got started right away",
      expect: { behavior: ["work initiation"] },
    },
    {
      note: "@Lena wasn't able to focus",
      expect: { domain: "executive_functioning", topic: null, behavior: ["off task"] },
    },
    {
      note: "@Stacy needs a checklist to stay organized",
      expect: { domain: "executive_functioning", topic: null },
    },
    {
      note: "@Jeremy did not turn in homework all week",
      expect: { behavior: ["organization"], context: "homework" },
    },
  ],
  communication: [
    {
      note: "@Stacy emailed dad re: reading progress",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
    {
      note: "@Rowan left voicemail for guardian",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
    {
      note: "@Tessa parent teacher conference scheduled for Tuesday",
      expect: { evidenceType: "Communication log", communication: "meeting_note" },
    },
    {
      note: "@Miles IEP meeting with case manager",
      expect: {
        evidenceType: "Communication log",
        communication: "case_manager_contact",
      },
    },
    {
      note: "@Jeff texted mom about the field trip form",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
    {
      note: "@Jonah progress report sent home",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
    {
      note: "called mom about @Stacy missing hw",
      expect: {
        evidenceType: "Communication log",
        communication: "parent_contact",
      },
    },
  ],
  accommodations: [
    {
      note: "@Lena read test aloud and extended time",
      expect: {
        evidenceType: "Accommodation log",
        topic: null,
        supports: ["read_aloud", "extended_time"],
      },
    },
    {
      note: "@Jonah used a fidget and headphones during the test",
      expect: { evidenceType: "Accommodation log", supports: ["sensory_tools"] },
    },
    {
      note: "@Mary preferential seating near the board",
      expect: {
        evidenceType: "Accommodation log",
        supports: ["preferential_seating"],
      },
    },
    {
      note: "@Iris chunked the assignment into smaller steps",
      expect: { evidenceType: "Accommodation log", supports: ["chunking"] },
    },
    {
      note: "@Jeremy took a movement break and returned",
      expect: { evidenceType: "Accommodation log", supports: ["break_given"] },
    },
    {
      note: "@Iris in the calm down area for 5 minutes",
      expect: { evidenceType: "Accommodation log", supports: ["break_given"] },
    },
  ],
  qualityJudgments: [
    {
      note: "@Jeremy really unorganized body paragraphs",
      expect: {
        topic: "paragraph structure",
        performance: "struggling",
        suggestedFollowUps: ["Consider reteach or small-group support"],
      },
    },
    {
      note: "@Jeremy disorganized body paragraphs",
      expect: { topic: "paragraph structure", performance: "struggling" },
    },
    {
      note: "@Jeremy body paragraphs are a mess",
      expect: { topic: "paragraph structure", performance: "struggling" },
    },
    {
      note: "@Jeremy sloppy handwriting",
      expect: { topic: "handwriting", performance: "struggling" },
    },
    {
      note: "@Jeremy weak topic sentences, needs work",
      expect: { topic: "paragraph structure", performance: "struggling" },
    },
    {
      note: "@Stacy writing organization needs improvement",
      expect: { topic: "paragraph structure", performance: "struggling" },
    },
    {
      note: "@Owen organized his binder and planner",
      expect: { domain: "executive_functioning", topic: null, performance: null },
    },
    {
      note: "@Mary gave a weak excuse for the missing work",
      expect: { performance: null },
    },
    {
      note: "@Tessa paragraphs were not weak at all",
      expect: { topic: "paragraph structure", performance: null },
    },
    {
      note: "@Jeremy wrote a body paragraph",
      expect: { topic: "paragraph structure", suggestedFollowUps: [] },
    },
    {
      note: "@Nina struggled with multiplying fractions",
      expect: {
        evidenceType: "Academic check-in",
        suggestedFollowUps: [
          "Add a specific observation (what happened, when, outcome)",
          "Consider reteach or small-group support",
        ],
      },
    },
    {
      note: "@Nina got 9/10 on multiplying fractions",
      expect: {
        evidenceType: "Assessment observation",
        suggestedFollowUps: ["Note where this occurred (warmup, quiz, homework, etc.)"],
      },
    },
  ],
  supportImpliesNeed: [
    {
      note: "@Nina completed the decimal problems after one worked example",
      expect: { performance: "needed support", supports: ["modeling"] },
    },
    {
      note: "@Nina completed the decimal problems",
      expect: { performance: null },
    },
    {
      note: "@Nina worked independently with the number line on decimals",
      expect: { performance: "independent", supports: ["visual_support"] },
    },
    {
      note: "@Owen refused the worksheet even with a visual schedule #behavior",
      expect: { evidenceType: "Behavior observation", performance: null },
    },
  ],
  changeOverTime: [
    {
      note: "@Lena is finally able to explain her fraction steps",
      expect: { evidenceType: "Progress monitoring", performance: "improving" },
    },
    {
      note: "@Tessa's reading fluency is better than last week",
      expect: {
        evidenceType: "Progress monitoring",
        topic: "fluency",
        performance: "improving",
      },
    },
    {
      note: "@Caleb no longer needs the multiplication chart",
      expect: { performance: "improving" },
    },
    {
      note: "@Nina can now add fractions with unlike denominators",
      expect: { topic: "adding fractions", performance: "improving" },
    },
    {
      note: "@Jonah did worse than last week on the spelling quiz",
      expect: { evidenceType: "Progress monitoring", performance: "struggling" },
    },
    {
      note: "@Jonah made fewer errors on the fractions quiz but still mixes up denominators",
      expect: { performance: "incorrect" },
    },
    {
      note: "@Eli finally gave up on the math page",
      expect: { performance: "refused or avoided" },
    },
    {
      note: "@Rowan kept lining up the numbers from the left in subtraction",
      expect: { topic: "subtraction", performance: null },
    },
  ],
  teacherAsActor: [
    {
      note: "@Owen finished the fractions page after I highlighted the key steps",
      expect: { performance: "needed support" },
    },
    {
      note: "@Tessa solved the equation once we went over the first step",
      expect: { performance: "needed support" },
    },
    {
      note: "@Nina read the passage with me",
      expect: { topic: "reading", performance: "needed support" },
    },
    {
      note: "@Caleb finished the paragraph after I had to remind him twice",
      expect: { performance: "needed support" },
    },
    {
      note: "@Mary solved the equations. I noticed she checked her own work",
      expect: { performance: null },
    },
    {
      note: "@Jeff worked together with a partner on the fractions page",
      expect: { performance: null },
    },
    {
      note: "@Iris did not need me to point to the steps on the decimal page",
      expect: { performance: null },
    },
    {
      note: "@Rowan argued with me about the math assignment",
      expect: { evidenceType: "Behavior observation", performance: null },
    },
    {
      note: "@Lena wrote half the essay before time ran out",
      expect: { performance: "incomplete" },
    },
  ],
  activityNotSupport: [
    {
      note: "@Mary read a big chunk of the chapter on her own",
      expect: { evidenceType: "General observation", supports: [] },
    },
    {
      note: "@Mary chunked her essay into three parts with me",
      expect: { evidenceType: "Accommodation log" },
    },
    {
      note: "@Jonah loved the class read aloud today",
      expect: { evidenceType: "General observation", supports: [] },
    },
    {
      note: "@Eli listened quietly during the read aloud",
      expect: { evidenceType: "General observation" },
    },
    {
      note: "@Stacy quizzed herself on the spelling words",
      expect: { evidenceType: "Academic check-in", context: "unclear" },
    },
    {
      note: "@Stacy took the spelling quiz",
      expect: { evidenceType: "Assessment observation", context: "quiz" },
    },
    {
      note: "@Jeff finished his test corrections for fractions",
      expect: { evidenceType: "Academic check-in", context: "unclear" },
    },
    {
      note: "@Iris talked through her answer before writing it down",
      expect: { evidenceType: "Academic check-in", behavior: [] },
    },
  ],
  incompleteWork: [
    {
      note: "@Rowan started the science sheet, got through three questions. needs the book to finish and left it in the other room",
      expect: { topic: "science", performance: "incomplete" },
    },
    {
      note: "@Mary good ideas in discussion, ran out of time on the written part",
      expect: { topic: "writing", performance: "incomplete" },
    },
    {
      note: "@Caleb got through all the problems",
      expect: { performance: null },
    },
    {
      note: "@Iris stayed after class to finish her essay",
      expect: { performance: null },
    },
    {
      note: "@Stacy needs the book, left it at home",
      expect: { domain: "executive_functioning", topic: null, behavior: ["organization"] },
    },
    {
      note: "@Nina read a chapter book",
      expect: { topic: "reading" },
    },
  ],
  scienceAndSocialStudies: [
    {
      note: "@Owen finished the lab report on photosynthesis",
      expect: { topic: "science" },
    },
    {
      note: "@Iris struggled with the hypothesis in the experiment",
      expect: {
        evidenceType: "Academic check-in",
        topic: "science",
        performance: "struggling",
      },
    },
    {
      note: "@Eli labeled the continents on the map",
      expect: { topic: "social studies" },
    },
    {
      note: "@Lena made a timeline of the american revolution",
      expect: { topic: "social studies" },
    },
    {
      note: "@Jonah used a concept map for vocabulary",
      expect: { topic: "vocabulary" },
    },
    {
      note: "@Jeff the energy was high after recess",
      expect: { topic: null },
    },
  ],
  unclear: [
    {
      note: "@Miles was fine",
      expect: { evidenceType: "General observation", topic: null, needsReview: true },
    },
    {
      note: "@Jonah ok today",
      expect: { evidenceType: "General observation", topic: null, needsReview: true },
    },
    {
      note: "@Caleb good day!",
      expect: { topic: null, evidenceQuality: "low_detail", needsReview: true },
    },
    {
      note: "@Tessa was respectful and helpful today",
      expect: { evidenceType: "General observation", topic: null },
    },
    {
      note: "@Jeremy see me",
      expect: { evidenceType: "General observation", topic: null },
    },
    {
      note: "@Stacy absent",
      expect: { evidenceType: "General observation", topic: null },
    },
    {
      note: "@Miles hw",
      expect: { topic: null, context: "homework" },
    },
  ],
  falsePositives: [
    {
      note: "@Jonah has a quiz on 9/24",
      expect: { performance: null, evidenceQuality: "needs_more_detail" },
    },
    {
      note: "@Jonah ran out of time on the test",
      expect: { severity: "not_applicable", evidenceQuality: "needs_more_detail" },
    },
    {
      note: "@Miles hit his reading goal this week",
      expect: { evidenceType: "Progress monitoring", notBehavior: ["physical_aggression"] },
    },
    {
      note: "@Mary hit the ground running on the project",
      expect: { evidenceType: "General observation", topic: null },
    },
    {
      note: "@Caleb broke down the problem into steps",
      expect: { evidenceType: "General observation" },
    },
    {
      note: "@Nina read silently during silent reading",
      expect: { topic: "reading", notBehavior: ["shutdown"] },
    },
    {
      note: "@Jeff the character was sad in the story",
      expect: { topic: "reading", notBehavior: ["dysregulation"] },
    },
    {
      note: "@Owen showed great character in the hallway",
      expect: { topic: null },
    },
    {
      note: "@Stacy peer review of her draft",
      expect: { topic: "drafting", notBehavior: ["peer_conflict"], context: "unclear" },
    },
    {
      note: "@Rowan drew a line plot of the data",
      expect: { evidenceType: "Academic check-in", topic: "data and graphs" },
    },
    {
      note: "@Eli missed the bus and was late",
      expect: { performance: null },
    },
    {
      note: "@Jeff was out sick, missed the quiz",
      expect: { performance: null },
    },
    {
      note: "@Lena responded well to redirection",
      expect: { communication: "not_applicable" },
    },
    {
      note: "@Tessa writing conference about her hook",
      expect: { evidenceType: "Academic check-in", topic: "writing" },
    },
    {
      note: "@Mary borrowed a pencil",
      expect: { topic: null },
    },
    {
      note: "@Owen used a quiet voice volume",
      expect: { topic: null },
    },
    {
      note: "@Rowan used a quiet voice in the library",
      expect: { topic: null },
    },
    {
      note: "@Jeremy test tomorrow on 10/15",
      expect: { performance: null, evidenceQuality: "needs_more_detail" },
    },
    {
      note: "@Tessa completed 3/4 of the packet",
      expect: { evidenceType: "General observation" },
    },
    {
      note: "@Lena got a new pencil",
      expect: { evidenceType: "General observation" },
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
