import {
  compileLexicon,
  matchLexicon,
  type CompiledLexicon,
  type Lexicon,
  unclearResult,
} from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

type AcademicDomain = "math" | "reading" | "writing";

const MATH_SKILLS: Lexicon = {
  counting: [
    "counting",
    "count to",
    "counting on",
    "skip counting",
    "one to one correspondence",
    "counting objects",
  ],
  number_sense: [
    "number sense",
    "comparing numbers",
    "greater than less than",
    "number bonds",
    "fact families",
  ],
  place_value: [
    "place value",
    "tens and ones",
    "hundreds tens ones",
    "base ten",
    "expanded form",
    "standard form",
  ],
  addition: [
    "addition",
    "adding",
    "add",
    "sum",
    { phrase: "regrouping", weight: 0.5 },
    { phrase: "carrying", exact: true },
  ],
  subtraction: [
    "subtraction",
    "subtracting",
    "subtract",
    "difference",
    { phrase: "regrouping", weight: 0.5 },
    { phrase: "borrowing", exact: true },
  ],
  multiplication: [
    "multiplication",
    "multiplying",
    "multiply",
    "product",
    "arrays",
    "multi digit multiplication",
  ],
  multiplication_facts: [
    "multiplication facts",
    "times tables",
    "math facts",
    "fact fluency",
    "facts",
  ],
  division: ["division", "dividing", "divide", "quotient", "remainder"],
  long_division: ["long division", "multi digit division"],
  fractions: [
    "fractions",
    "numerator",
    "denominator",
    { phrase: "fraction bars", weight: 0.5 },
    { phrase: "fraction tiles", weight: 0.5 },
  ],
  equivalent_fractions: ["equivalent fractions"],
  comparing_fractions: [
    "comparing fractions",
    "compare fractions",
    "ordering fractions",
  ],
  mixed_numbers: ["mixed numbers", "improper fractions"],
  multiplying_fractions: [
    "multiplying fractions",
    "multiply fractions",
    "fraction multiplication",
  ],
  dividing_fractions: [
    "dividing fractions",
    "divide fractions",
    "keep change flip",
  ],
  adding_fractions: [
    "adding fractions",
    "add fractions",
    { phrase: "common denominator", weight: 0.5 },
    { phrase: "unlike denominators", weight: 0.5 },
  ],
  subtracting_fractions: [
    "subtracting fractions",
    "subtract fractions",
    { phrase: "common denominator", weight: 0.5 },
    { phrase: "unlike denominators", weight: 0.5 },
  ],
  simplifying_fractions: [
    "simplify fractions",
    "simplifying fractions",
    "reduce fractions",
    "simplest form",
    "lowest terms",
  ],
  decimals: ["decimals", "decimal point", "tenths", "hundredths"],
  rounding_and_estimation: [
    "rounding",
    "round to the nearest",
    "estimation",
    "estimate",
  ],
  factors_and_multiples: [
    "factors",
    "multiples",
    "prime numbers",
    "prime factorization",
    "greatest common factor",
    "least common multiple",
    "gcf",
    "lcm",
  ],
  ratios_and_rates: [
    "ratios",
    { phrase: "rate", notBefore: ["reading", "heart"] },
    "unit rate",
    "proportion",
    "proportional relationships",
  ],
  percents: [
    { phrase: "percents", exact: true },
    "percentages",
    "percent problems",
    "finding percent",
    "percent change",
    "percent increase",
    "percent decrease",
  ],
  order_of_operations: ["order of operations", "pemdas", "gemdas"],
  integer_operations: [
    "integers",
    "positive and negative",
    "integer operations",
    "negative numbers",
    "absolute value",
  ],
  expressions: [
    "expressions",
    "algebraic expressions",
    "evaluate expressions",
    "variables",
  ],
  combining_like_terms: ["combining like terms", "like terms"],
  equations: [
    "equations",
    "solving equations",
    "solve for x",
    "one step equation",
    "two step equation",
    "multi step equation",
    "isolate the variable",
  ],
  inequalities: ["inequalities", "inequality"],
  exponents: [
    "exponents",
    "powers of ten",
    "square roots",
    "scientific notation",
  ],
  coordinate_plane: [
    "coordinate plane",
    "ordered pairs",
    "x axis",
    "y axis",
    "graphing points",
  ],
  functions: ["functions", "linear functions", "function tables"],
  slope: ["slope", "rate of change", "y intercept", "slope intercept"],
  pythagorean_theorem: ["pythagorean theorem", "pythagorean"],
  geometry: [
    "geometry",
    "shapes",
    "polygons",
    "quadrilaterals",
    "triangles",
    "symmetry",
    "transformations",
  ],
  angles: ["angles", "protractor", "measuring angles"],
  area_and_perimeter: [
    {
      phrase: "area",
      notBefore: ["calm down", "cool down", "reading", "quiet", "break", "work"],
    },
    "perimeter",
    "area and perimeter",
  ],
  volume: [
    { phrase: "volume", notNear: ["voice", "loud", "noise", "level"] },
    "cubic units",
  ],
  measurement: [
    "measurement",
    "measuring",
    "units of measure",
    "converting units",
    "ruler",
  ],
  time_and_money: [
    "telling time",
    "elapsed time",
    "analog clock",
    "money",
    "coins",
    "counting money",
  ],
  data_and_graphs: [
    "bar graph",
    "line plot",
    "picture graph",
    "pictograph",
    "tally chart",
    "reading graphs",
    "graphs",
  ],
  statistics: [
    "statistics",
    "mean median mode",
    "mean absolute deviation",
    "box plot",
    "histogram",
  ],
  probability: ["probability"],
  word_problems: [
    "word problems",
    "story problems",
    "real world problem",
    "application problem",
  ],
};

const READING_SKILLS: Lexicon = {
  phonemic_awareness: [
    "phonemic awareness",
    "phonological awareness",
    "rhyming",
    "segmenting sounds",
    "blending sounds",
    "beginning sounds",
    "initial sounds",
    "syllables",
  ],
  phonics: [
    "phonics",
    "letter sounds",
    "short vowels",
    "long vowels",
    "vowel teams",
    "digraphs",
    "blends",
    "cvc words",
    "silent e",
    "r controlled vowels",
  ],
  decoding: [
    "decoding",
    "decode",
    "sounding out",
    "sound out",
    "multisyllabic words",
    "word attack",
  ],
  sight_words: [
    "sight words",
    "high frequency words",
    "heart words",
    "dolch",
    "fry words",
  ],
  fluency: [
    "fluency",
    "reading fluency",
    "oral reading fluency",
    "words per minute",
    "wpm",
    "reading rate",
    "read with expression",
    "prosody",
  ],
  vocabulary: [
    "vocabulary",
    "vocab",
    "context clues",
    "word meaning",
    "multiple meaning words",
    "synonyms",
    "antonyms",
    "root words",
    "prefixes",
    "suffixes",
    "greek and latin roots",
  ],
  comprehension: [
    "comprehension",
    "reading comprehension",
    "comprehension questions",
  ],
  main_idea: ["main idea", "key details", "central idea", "supporting details"],
  retelling: ["retell", "retelling", "beginning middle end"],
  summarizing: ["summarize", "summarizing", "summary"],
  predicting: ["predict", "prediction", "making predictions"],
  inference: [
    "inference",
    "inferencing",
    "infer",
    "making inferences",
    "drawing conclusions",
    "read between the lines",
  ],
  text_evidence: [
    "text evidence",
    "textual evidence",
    "cite evidence",
    "cite the text",
    "citing evidence",
    "evidence from the text",
  ],
  story_elements: [
    "story elements",
    { phrase: "characters", exact: true },
    { phrase: "character", weight: 0.5 },
    { phrase: "setting", weight: 0.5, notBefore: ["group", "class", "small group"] },
    { phrase: "plot", notBefore: ["line", "box", "dot", "scatter"] },
  ],
  character_analysis: [
    "character traits",
    "character analysis",
    "character feelings",
    "character motivation",
  ],
  theme: ["theme", "central message", "moral of the story"],
  authors_purpose: ["author's purpose", "persuade inform entertain"],
  text_structure: [
    "text structure",
    "text features",
    "cause and effect",
    "compare and contrast",
    "chronological order",
    "problem and solution",
    "sequence of events",
  ],
  point_of_view: [
    "point of view",
    "first person",
    "third person",
    "narrator",
    "perspective",
  ],
  figurative_language: [
    "figurative language",
    "simile",
    "metaphor",
    "personification",
    "idioms",
    "hyperbole",
    "alliteration",
    "onomatopoeia",
  ],
};

const WRITING_SKILLS: Lexicon = {
  handwriting: ["handwriting", "letter formation", "legibility", "legible"],
  spelling: [
    "spelling",
    "misspelled",
    "spelling words",
    "phonetic spelling",
    "invented spelling",
  ],
  sentence_structure: [
    "sentence structure",
    "complete sentences",
    "run on sentence",
    { phrase: "run on", exact: true },
    { phrase: "run ons", exact: true },
    "sentence fragment",
    "fragments",
    "sentence variety",
    { phrase: "sentences", weight: 1 },
  ],
  grammar: [
    "grammar",
    "verb tense",
    "subject verb agreement",
    "parts of speech",
    "nouns",
    "verbs",
    "adjectives",
    "pronouns",
    { phrase: "conventions", weight: 1 },
  ],
  punctuation: [
    "punctuation",
    "commas",
    "quotation marks",
    "end marks",
    "apostrophes",
  ],
  capitalization: [
    "capitalization",
    "capital letters",
    "capitalize",
    "uppercase",
  ],
  paragraph_structure: [
    "paragraph",
    "topic sentence",
    "body paragraph",
    "concluding sentence",
    "multi paragraph",
    "indent",
    { phrase: "organization", weight: 1 },
    { phrase: "organized", weight: 1 },
    { phrase: "unorganized", weight: 1 },
    { phrase: "disorganized", weight: 1 },
  ],
  narrative_writing: [
    "narrative",
    "personal narrative",
    "narrative writing",
    "story writing",
    "small moment",
  ],
  opinion_writing: [
    "opinion writing",
    "opinion piece",
    "persuasive writing",
    "persuasive essay",
  ],
  informative_writing: [
    "informative writing",
    "informational writing",
    "expository",
    "explanatory writing",
    "research paper",
  ],
  argumentative_writing: [
    "argumentative",
    "argument writing",
    "claim",
    "counterclaim",
    "thesis",
  ],
  prewriting: [
    "prewrite",
    "prewriting",
    "brainstorm",
    "brainstorming",
    "graphic organizer",
    "outline",
  ],
  drafting: ["drafting", "rough draft", "first draft", { phrase: "draft", weight: 1 }],
  revising: ["revise", "revising", "revision"],
  editing: ["editing", "edit", "proofread", "proofreading"],
  elaboration: [
    "elaboration",
    "elaborate",
    "add details",
    "adding details",
    { phrase: "details", weight: 1 },
  ],
  transitions: ["transition words", "transitions", "linking words"],
  word_choice: [
    "word choice",
    "descriptive language",
    "sensory details",
    "vivid verbs",
  ],
  citing_sources: [
    "cite sources",
    "citing sources",
    "citations",
    "bibliography",
    "works cited",
    "paraphrasing",
    "plagiarism",
  ],
};

export const SKILLS_BY_DOMAIN: Record<AcademicDomain, Lexicon> = {
  math: MATH_SKILLS,
  reading: READING_SKILLS,
  writing: WRITING_SKILLS,
};

const DOMAIN_SKILL_LEXICONS: Record<AcademicDomain, CompiledLexicon> = {
  math: compileLexicon(MATH_SKILLS, { negatable: false }),
  reading: compileLexicon(READING_SKILLS, { negatable: false }),
  writing: compileLexicon(WRITING_SKILLS, { negatable: false }),
};

const ALL_SKILLS_LEXICON = compileLexicon(
  { ...MATH_SKILLS, ...READING_SKILLS, ...WRITING_SKILLS },
  { negatable: false }
);

/** Subjects recognized for topic and performance, without a skill list yet. */
const SUBJECT_ONLY_DOMAINS = new Set(["science", "social_studies"]);

function isAcademicDomain(value: string): value is AcademicDomain {
  return value in SKILLS_BY_DOMAIN;
}

function domainOfSkill(skill: string): AcademicDomain | undefined {
  return (Object.keys(SKILLS_BY_DOMAIN) as AcademicDomain[]).find(
    (domain) => skill in SKILLS_BY_DOMAIN[domain]
  );
}

/** Skills are read inside the note's subject so "fluency" in math stays math. */
export function matchSkill(
  analysis: NoteAnalysis,
  domain: MatchResult
): MatchResult {
  if (SUBJECT_ONLY_DOMAINS.has(domain.value)) return unclearResult();
  const lexicon = isAcademicDomain(domain.value)
    ? DOMAIN_SKILL_LEXICONS[domain.value]
    : ALL_SKILLS_LEXICON;
  return matchLexicon(analysis, lexicon);
}

/**
 * When subject wording is missing or tied, a clear skill names the subject:
 * "@Nina worked on long division" is math without saying "math".
 */
export function refineDomainWithSkill(
  analysis: NoteAnalysis,
  domain: MatchResult
): MatchResult {
  const isUnsettled =
    domain.value === "unclear" ||
    (domain.confidence === "low" && isAcademicDomain(domain.value));
  if (!isUnsettled) return domain;

  const skill = matchLexicon(analysis, ALL_SKILLS_LEXICON);
  const skillDomain = domainOfSkill(skill.value);
  if (!skillDomain || skill.confidence === "low") return domain;

  return {
    value: skillDomain,
    confidence: "medium",
    sources: skill.sources,
  };
}
