/**
 * The voice rules from CONTENT_VOICE.md that apply to every piece of Runner
 * Toolkit writing: guides (scripts/rundown/check-guides.mjs) and social posts
 * (scripts/social/check-social.mjs). Change a rule here and both checks follow.
 */

// AI tells and filler, matched as whole words (case-insensitive, curly
// apostrophes straightened) in the title, excerpt and body.
export const BANNED = [
  // throat-clearing openers and signposts
  "here's the thing", "here's the deal", "here's the catch", "here's how", "here's where", "here's what",
  "here's why", "here is the", "here are the", "the short version", "the long version", "the bottom line",
  "bottom line", "that said", "that being said", "with that said", "the truth is", "the reality is",
  "the honest answer", "the honest summary", "the real answer", "the good news", "the bad news",
  "the catch is", "the key is", "key takeaway", "takeaways", "pro tip", "quick tip", "fun fact", "spoiler",
  "my position", "my take", "my answer", "my advice", "let's", "let us", "honestly", "to be honest",
  "truth be told", "in a nutshell", "at the end of the day", "simply put", "put simply", "in other words",
  "think of it as", "believe it or not", "it goes without saying", "needless to say", "rest assured",
  "first and foremost", "last but not least", "without further ado", "when it comes to",
  // summaries
  "in conclusion", "in summary", "to sum up", "to summarize", "all in all", "ultimately", "in the end",
  "at its core", "the beauty of",
  // hype and corporate verbs
  "game-changer", "game changer", "unlock", "unleash", "elevate", "elevates", "elevating", "level up",
  "next level", "supercharge", "empower", "navigate", "journey", "delve", "dive into", "deep dive",
  "dial in", "dialed in", "sweet spot", "secret sauce", "no-brainer", "must-have", "a must", "hack",
  "embark", "buckle up", "look no further", "tapestry", "testament", "realm", "landscape", "myriad",
  "plethora", "foster", "leverage", "harness", "holistic", "synergy", "ever-evolving", "in today's",
  "the world of running", "the magic happens", "trust the process", "you've got this", "happy running",
  "we've got you", "you're not alone",
  // inflated adjectives and adverbs
  "crucial", "essential", "robust", "seamless", "vital", "pivotal", "paramount", "comprehensive",
  "straightforward", "nuanced", "meticulous", "incredibly", "absolutely", "definitely", "genuinely",
  "truly", "really", "actually", "basically", "literally", "obviously", "clearly", "of course", "amazing",
  "stunning", "exciting", "excited", "thrilled",
  // hedges and filler
  "it's important to note", "it is important to note", "it's worth noting", "worth mentioning",
  "keep in mind", "bear in mind", "it's no secret", "whether you're", "whether you are",
  "moreover", "furthermore", "additionally", "notably", "importantly", "interestingly",
  "strike a balance", "striking a balance", "may potentially", "could potentially",
  // stock section phrases: by December 7, 2026, 82 of 127 guides said "wrong for"
  // and 49 had a "Who this is wrong for" heading
  "wrong for"
];
// Word stems banned in every form (navigates, unlocking, essentially...).
export const BANNED_STEMS = ["navigat", "unlock", "unleash", "empower", "supercharg", "delv", "embark", "journey",
  "seamless", "crucial", "essential", "game-chang", "leverag"];

// Sentence shapes that read as machine-written.
export const PATTERNS = [
  { re: /\b(?:it|this|that)(?:'s| is) not (?:just |only |about |really )?[^.;:!?\n]{1,60}[,;:]\s*(?:it|this|that)(?:'s| is)\b/i, why: '"it\'s not X, it\'s Y" framing' },
  { re: /\b(?:isn't|is not|aren't|are not) (?:just |only |about )?[^.;:!?\n]{1,50}\.\s+(?:it|this|that|they)(?:'s| is| are|'re)\b/i, why: '"isn\'t X. It\'s Y" framing' },
  { re: /\bnot (?:just|only|merely) [^.;!?\n]{1,60},? but (?:also )?\b/i, why: '"not just X, but Y" framing' },
  { re: /\bless about [^.;!?\n]{1,50} and more about\b/i, why: '"less about X, more about Y" framing' },
  { re: /\bthe (?:answer|question|problem|secret|trick|point) (?:is|isn't) (?:simple|this)\b/i, why: "a setup line instead of the point" },
  { re: /\b(?:so|now),? (?:what|how|why|where|which)\b[^.!?\n]*\?/i, why: "rhetorical-question transition" }
];

// Adjectives that show up in "light, responsive, and versatile" stacks.
export const STACK_ADJECTIVES = new Set(
  ("light lightweight responsive versatile smooth soft plush bouncy snappy fast quick comfortable durable " +
    "stable protective breathable reliable simple easy fun lively springy cushioned supportive nimble " +
    "efficient effective powerful premium sleek stylish affordable flexible firm energetic dependable " +
    "accessible practical intuitive friendly clean natural tasty convenient portable").split(" ")
);

// First person singular: the site has no single narrator, and an AI that
// writes "I've bonked at mile 22" is inventing a life.
export const FIRST_PERSON = /(^|[^\w'])(I|I'm|I've|I'd|I'll|me|my|mine|myself)(?=[^\w']|$)/;
