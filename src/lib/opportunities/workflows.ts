import { rows, str, type Criterion, type Data, type Field, type Problem, type Section, type When, type Workflow } from "./schema.ts";

/** What each kind of work asks for. To add an organization, add a workflow here if none fits, then its role in catalog.ts. */

const text = (key: string, label: string, more: Partial<Field> = {}): Field => ({ key, label, type: "text", required: true, ...more });
const long = (key: string, label: string, more: Partial<Field> = {}): Field => ({ key, label, type: "long", required: true, ...more });
const url = (key: string, label: string, more: Partial<Field> = {}): Field => ({ key, label, type: "url", required: true, placeholder: "https://", ...more });
const pick = (key: string, label: string, options: Field["options"], more: Partial<Field> = {}): Field => ({ key, label, type: "select", required: true, options, ...more });
const tick = (key: string, label: string, more: Partial<Field> = {}): Field => ({ key, label, type: "check", required: true, ...more });
const filled = (v: unknown) => !!str(v).trim();

const ORIGINAL = { key: "original", text: "This is my own work. I didn't copy it from a book, a website or another person, and I've credited everything I used." };
const NO_PEOPLE = { key: "private", text: "It doesn't include private information about any student or child." };
const AI_USE = { key: "ai", text: "If I used an AI tool for ideas or editing, I checked and rewrote the result myself." };

const GRADES = ["Pre-K", "Kindergarten", "Grades 1 to 2", "Grades 3 to 5", "Grades 6 to 8", "Grades 9 to 12", "Adult learners"] as const;
const LICENSES = ["CC BY 4.0", "CC BY 3.0", "CC BY-SA 4.0", "CC BY-NC 4.0", "CC BY-NC-SA 4.0", "CC0 or public domain", "Another open license", "I'm not sure"] as const;
const IMAGE_SOURCE = pick("artFrom", "Where this image comes from", ["I drew or made it", "An openly licensed image", "I'd like an illustrator to draw it"], { required: false });

/** Write here, or send a finished PDF. Used by every workflow where people may prefer their own tools. */
const how = (here: string): Field => ({ ...pick("how", "How would you like to work?", [{ value: "bridge", label: here }, { value: "upload", label: "Upload a finished PDF" }]), initial: "bridge" });
const HERE: When = { key: "how", is: "bridge" }, UPLOAD: When = { key: "how", is: "upload" };

const criterion = (key: string, label: string, question: string): Criterion => ({ key, label, text: question });
const LICENSING = criterion("licensing", "Sources and licensing", "Every source and image is credited, and its license allows us to share it.");
const ACCURACY = criterion("accuracy", "Accuracy", "Facts, examples and answers are correct.");

const service: Workflow = {
  id: "service", label: "External service verification", kind: "service", noun: "service record", plural: "service records", titleKey: "subject",
  sections: [
    {
      id: "period", title: "Your tutoring", audience: "internal",
      intro: "Each record covers one stretch of time, such as a week or a month. You can send in another whenever you've tutored more.",
      fields: [
        { key: "start", label: "First day", type: "date", required: true },
        { key: "end", label: "Last day", type: "date", required: true },
        text("subject", "Subject you tutored", { max: 120, placeholder: "Algebra 1" }),
        { key: "sessions", label: "Completed sessions", type: "number", min: 1, max: 500, help: "Leave this blank if your report doesn't show it." },
        { key: "minutes", label: "Direct tutoring minutes", type: "number", required: true, min: 1, max: 10_000, help: "Only count time spent tutoring a student. Waiting for a request, training, quizzes and referrals aren't included." },
      ],
    },
    {
      id: "evidence", title: "Your official report", audience: "internal",
      intro: "Please don't include student names, screenshots of conversations or a copy of your ID. Your hours report is all we need.",
      fields: [
        { key: "report", label: "Official hours report", type: "files", required: true, accept: "proof", unique: true, most: 3, help: "A PDF or image of the breakdown the organization gave you, showing the dates and your tutoring time." },
        { key: "sameDay", label: "I've already recorded hours for one of these days, and these are different sessions.", type: "check" },
        long("notes", "Anything else we should know", { required: false, max: 2000 }),
      ],
    },
  ],
  declarations: [
    { key: "true", text: "These minutes match my official report and only include direct tutoring." },
    { key: "private", text: "I haven't included any student's name, messages or personal information." },
  ],
  criteria: [
    criterion("matches", "Report matches", "The dates and direct tutoring minutes match the official report."),
    criterion("direct", "Direct service only", "Waiting time, training, certification and referrals aren't counted."),
    criterion("private", "No student information", "The evidence doesn't identify a student or include an ID document."),
  ],
  ai: [], hours: { from: "minutes", key: "minutes" }, publishes: false,
  check: (d) => {
    const out: Problem[] = [], start = str(d.start), end = str(d.end), today = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);
    if (start && end && end < start) out.push({ path: "end", message: "The last day can't be before the first day." });
    else if (end > today) out.push({ path: "end", message: "The last day can't be in the future." });
    else if (start && end) {
      const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
      if (days > 92) out.push({ path: "start", message: "Please send in three months or less at a time." });
      if (Number(d.minutes) > days * 16 * 60) out.push({ path: "minutes", message: "That's more tutoring than these dates allow. Please check the minutes and dates." });
    }
    return out;
  },
  counts: (d) => ({ sessions: Number(d.sessions) || 0, tutoringMinutes: Number(d.minutes) || 0 }),
};

const PAGES = (fields: readonly Field[], start: number): Field => ({ key: "pages", label: "Pages", type: "list", item: "Page", required: true, start, least: 4, most: 40, of: fields });

const story: Workflow = {
  id: "story", label: "Children's book", kind: "resource", noun: "story", plural: "stories", titleKey: "title",
  sections: [
    {
      id: "about", title: "About your story", audience: "student",
      fields: [
        text("title", "Story title", { max: 120 }),
        pick("level", "Reading level", [
          { value: "First words", label: "First words: a word or short phrase on each page" }, { value: "First sentences", label: "First sentences: one or two short sentences" },
          { value: "First paragraphs", label: "First paragraphs: a short paragraph" }, { value: "Longer paragraphs", label: "Longer paragraphs: for confident readers" },
        ], { help: "Choose the level first, because it decides how much you write on each page." }),
        text("language", "Language", { max: 60, placeholder: "English" }),
        text("theme", "What's the story about?", { max: 200, placeholder: "A girl who solves a problem at the market", audience: "internal" }),
        { ...how("Write it here, page by page"), hidden: true },
      ],
    },
    {
      id: "pages", title: "Your story", audience: "student", when: HERE,
      intro: "We've set up eight pages, which suits most first stories. Add or remove pages as you need them.",
      fields: [PAGES([
        long("text", "Words on this page", { max: 1500 }),
        long("scene", "What the picture shows", { required: false, max: 600, audience: "internal", help: "Describe the scene for an illustrator, or for a child who can't see the picture." }),
        { key: "art", label: "Illustration", type: "files", accept: "image" },
        { ...IMAGE_SOURCE, audience: "internal" },
        text("artCredit", "Image creator, source link and license", { max: 400, audience: "internal", when: { key: "artFrom", is: "An openly licensed image" } }),
      ], 8)],
    },
    { id: "upload", title: "Your story", audience: "student", when: UPLOAD, fields: [{ key: "pdf", label: "Story PDF", type: "files", required: true, accept: "pdf", unique: true, help: "Up to 4 MB. Please leave your last name, school and contact details out of the file." }] },
    {
      id: "credits", title: "Credits and sources", audience: "internal",
      fields: [
        text("author", "Author credit", { personal: true, max: 160, help: "As you'd like it printed. A first name or pen name is fine." }),
        text("illustrator", "Illustrator credit", { required: false, personal: true, max: 160 }),
        long("sources", "Sources and image licenses", { required: false, max: 3000, help: "List anything you adapted or any images you didn't make, with a link and license for each." }),
      ],
    },
  ],
  declarations: [ORIGINAL, NO_PEOPLE, AI_USE],
  criteria: [
    criterion("level", "Reading level", "The amount of text, sentence length and vocabulary suit the chosen level."),
    criterion("story", "Story", "It has a clear beginning, middle and end that a child would enjoy."),
    criterion("original", "Originality", "It isn't a retelling or copy of an existing book."),
    criterion("culture", "Cultural sensitivity", "People and places are shown with respect, without stereotypes."),
    criterion("art", "Illustrations", "Pictures match the words, and each one is original or openly licensed."),
    LICENSING,
  ],
  ai: [
    "Judge the text against the chosen African Storybook reading level, page by page. Name the pages that are too hard or too easy.",
    "Comment on vocabulary, originality, story clarity and cultural sensitivity. Flag text that closely resembles a published book.",
  ],
  hours: { from: "spent", guide: [1, 3] }, publishes: true,
  counts: () => ({ resources: 1, booksWritten: 1 }),
};

const translation: Workflow = {
  id: "translation", label: "Translation", kind: "resource", noun: "translation", plural: "translations", titleKey: "newTitle",
  sections: [
    {
      id: "source", title: "The original book", audience: "internal",
      intro: "Choose a book that isn't already available in your language. Search for its title on African Storybook and check its list of translations first.",
      fields: [
        url("sourceUrl", "Link to the book", { placeholder: "https://www.africanstorybook.org/" }),
        text("sourceTitle", "Original title", { max: 200 }),
        text("sourceCredits", "Original author and illustrator", { max: 300 }),
        text("from", "Original language", { max: 60 }),
        pick("license", "License shown on the book", LICENSES),
        tick("checked", "I searched and didn't find this book in my language."),
      ],
    },
    {
      id: "new", title: "Your translation", audience: "student",
      fields: [
        text("to", "Language you're translating into", { max: 60 }),
        text("newTitle", "Translated title", { max: 200 }),
        PAGES([long("source", "Original text", { max: 1500, audience: "internal" }), long("target", "Your translation", { max: 2000 })], 8),
      ],
    },
    {
      id: "people", title: "Credit and second reader", audience: "internal",
      intro: "Another fluent speaker needs to read the translation before it's published. If you don't know anyone, we'll look for a reader.",
      fields: [
        text("translator", "Translator credit", { personal: true, max: 160, help: "A first name or pen name is fine." }),
        pick("fluency", "How well do you know this language?", ["I grew up speaking it", "I'm fluent in speaking and writing", "I'm still learning it"]),
        pick("reader", "Has another fluent speaker checked it?", [{ value: "done", label: "Yes, and I've made their corrections" }, { value: "asked", label: "Someone is going to" }, { value: "needed", label: "No, please help me find someone" }]),
        long("readerNotes", "What they suggested", { required: false, max: 2000, when: { key: "reader", is: "done" }, help: "Please leave out their name and contact details." }),
      ],
    },
  ],
  declarations: [{ key: "own", text: "I translated this myself. If I used a translation tool, I checked and corrected every line." }, NO_PEOPLE],
  criteria: [
    criterion("faithful", "Meaning", "The translation says what the original says, page by page."),
    criterion("natural", "Natural language", "It reads the way a child would hear the story told."),
    criterion("reader", "Independent reader", "A second fluent speaker has checked it. An AI check doesn't count."),
    criterion("new", "Not a duplicate", "The book isn't already available in this language."),
    LICENSING,
  ],
  ai: ["Compare each page with its source text. Flag lines that change the meaning, leave something out or sound like machine translation.", "Your check can't replace the independent fluent reader. Say so if that reader is missing."],
  hours: { from: "spent", guide: [1, 3] }, publishes: true,
  check: (d) => [
    ...(d.fluency === "I'm still learning it" ? [{ path: "fluency", message: "Children rely on these books to learn to read, so translators need to be fluent. You're welcome to choose another language or opportunity." }] : []),
    ...(filled(d.from) && str(d.from).trim().toLowerCase() === str(d.to).trim().toLowerCase() ? [{ path: "to", message: "Choose a different language from the original." }] : []),
  ],
  counts: () => ({ resources: 1, booksTranslated: 1 }),
};

const QUESTION: Field[] = [
  long("prompt", "Question", { max: 1500 }),
  { key: "choices", label: "Answer choices", type: "list", item: "Choice", start: 0, most: 6, of: [text("text", "Choice", { max: 300 })], help: "Only for multiple choice. Leave this empty for an open question." },
  text("answer", "Correct answer", { max: 600, audience: "teacher" }),
  long("why", "Explanation", { max: 2000, audience: "teacher", help: "Show how to reach the answer, step by step." }),
  text("hint", "Hint", { required: false, max: 400 }),
];
const QUESTIONS = (least: number): Field => ({ key: "questions", label: "Practice questions", type: "list", item: "Question", required: true, start: least, least, most: 40, of: QUESTION });
/** A multiple-choice answer has to be one of its choices. */
const answersMatch = (d: Data): Problem[] => rows(d.questions).flatMap((q, i) => {
  const list = rows(q.choices).map((c) => str(c.text).trim().toLowerCase()).filter(Boolean), answer = str(q.answer).trim().toLowerCase();
  if (list.length === 1) return [{ path: `questions.${i}.choices`, message: "Add another choice, or remove this one for an open question." }];
  return list.length && answer && !list.includes(answer) ? [{ path: `questions.${i}.answer`, message: "Type the correct answer exactly as it appears in the choices." }] : [];
});
const DIAGRAMS: Field = { key: "diagrams", label: "Diagrams", type: "list", item: "Diagram", start: 0, most: 10, of: [
  { key: "image", label: "Image", type: "files", accept: "image", required: true },
  long("alt", "Description for someone who can't see it", { max: 800 }),
  text("credit", "Creator, source and license", { max: 400, help: "Write \"My own work\" if you made it." }),
] };
const SOURCES: Section = {
  id: "sources", title: "Sources", audience: "internal",
  fields: [
    long("sources", "Sources you used", { max: 3000, help: "Include links. If you wrote everything yourself, write \"Original\"." }),
    pick("sourceLicense", "License of anything you adapted", ["Nothing was adapted", ...LICENSES]),
    text("author", "Author credit", { personal: true, max: 160, help: "A first name or pen name is fine." }),
  ],
};
const unsure = (key: string) => (d: Data): Problem[] => (d[key] === "I'm not sure" ? [{ path: key, message: "Please find the license before you submit. If there isn't one, we can't share it, so choose a different source." }] : []);

const lesson: Workflow = {
  id: "lesson", label: "Curriculum development", kind: "resource", noun: "lesson", plural: "lessons", titleKey: "title",
  sections: [
    {
      id: "about", title: "Plan your lesson", audience: "student",
      fields: [
        text("title", "Lesson title", { max: 140 }),
        pick("subject", "Subject", ["Mathematics", "English reading and writing", "English language learning", "Science", "Digital literacy", "Computer skills", "Exam preparation", "Another subject"]),
        pick("grade", "Grade or age group", GRADES),
        text("topic", "Topic", { max: 140, placeholder: "Equivalent fractions" }),
        text("objective", "By the end, students can…", { max: 300, placeholder: "recognize two fractions that have the same value" }),
        text("language", "Language", { max: 60, placeholder: "English" }),
        pick("difficulty", "Difficulty", ["Introductory", "Practice", "Challenge"]),
        { ...how("Write it here, section by section"), hidden: true },
      ],
    },
    {
      id: "lesson", title: "Teach the idea", audience: "student", when: HERE,
      intro: "Write as if you're explaining it to one student who is working alone and can't look anything up.",
      fields: [
        long("introduction", "Introduction", { max: 2500, help: "Two or three sentences that connect the topic to everyday life." }),
        long("explanation", "Explanation", { max: 8000 }),
        { key: "examples", label: "Worked examples", type: "list", item: "Example", required: true, start: 1, least: 1, most: 8, of: [long("problem", "Problem", { max: 1500 }), long("solution", "Solution, step by step", { max: 3000 })] },
        DIAGRAMS,
      ],
    },
    { id: "practice", title: "Practice", audience: "student", when: HERE, intro: "Students see the questions, choices and hints. Answers and explanations go in the teacher's answer key.", fields: [QUESTIONS(5)] },
    {
      id: "teacher", title: "For teachers", audience: "teacher", when: HERE,
      fields: [long("mistakes", "Common misconceptions", { max: 3000 }), long("notes", "Teacher notes", { required: false, max: 3000 })],
    },
    {
      id: "upload", title: "Your files", audience: "student", when: UPLOAD,
      intro: "Keep the answer key in its own file, so students don't receive it with their lesson.",
      fields: [
        { key: "pdf", label: "Student lesson PDF", type: "files", required: true, accept: "pdf", unique: true, help: "Up to 4 MB." },
        { key: "key", label: "Teacher answer key PDF", type: "files", required: true, accept: "pdf", unique: true, audience: "teacher" },
        { key: "count", label: "Number of practice questions", type: "number", required: true, min: 1, max: 200, audience: "internal" },
      ],
    },
    { ...SOURCES, fields: [...SOURCES.fields, tick("offline", "I checked that the lesson works without the internet. It has no videos, web links or online tools that students need.")] },
  ],
  declarations: [ORIGINAL, NO_PEOPLE, AI_USE],
  criteria: [
    ACCURACY,
    criterion("teaching", "Instruction", "A student working alone could learn the objective from this lesson."),
    criterion("practice", "Practice", "Questions match the objective, and every answer and explanation is correct."),
    criterion("offline", "Works offline", "Nothing a student needs depends on the internet."),
    criterion("access", "Accessibility", "Diagrams have descriptions, and the language suits the grade."),
    LICENSING,
  ],
  ai: [
    "Solve every practice question yourself before you look at the answer, then compare. List each mismatch by question number.",
    "Check that nothing in the student material needs the internet, and that answers don't appear in the student material.",
    "Judge whether it's ready for an offline Kolibri library: instruction, accuracy, and suitability for the stated grade.",
  ],
  hours: { from: "spent", guide: [1, 3] }, publishes: true,
  check: (d) => [...(d.how === "bridge" ? answersMatch(d) : []), ...unsure("sourceLicense")(d)],
  counts: (d) => ({ resources: 1, lessons: 1, questions: d.how === "upload" ? Number(d.count) || 0 : rows(d.questions).length }),
};

const math: Workflow = {
  id: "math", label: "Original educational resource", kind: "resource", noun: "practice lesson", plural: "practice lessons", titleKey: "title",
  sections: [
    {
      id: "about", title: "Plan your lesson", audience: "student",
      fields: [
        text("title", "Lesson title", { max: 140 }), text("topic", "Math topic", { max: 140 }), pick("grade", "Grade level", GRADES),
        text("objective", "By the end, students can…", { max: 300 }),
      ],
    },
    { id: "example", title: "Worked example", audience: "student", fields: [long("problem", "Problem", { max: 1500 }), long("solution", "Solution, step by step", { max: 3000 })] },
    { id: "practice", title: "Five original questions", audience: "student", intro: "Start with an easier question and build up. We'll turn these into a student worksheet and a separate answer key for you.", fields: [QUESTIONS(5), DIAGRAMS] },
    {
      id: "files", title: "Your own worksheet", audience: "internal", intro: "This is optional. If you designed a worksheet in Google Docs or another tool, you can add it here.",
      fields: [
        { key: "worksheet", label: "Student worksheet PDF", type: "files", accept: "pdf", unique: true, audience: "student" }, { key: "answerKey", label: "Teacher answer key PDF", type: "files", accept: "pdf", unique: true, audience: "teacher" },
        url("editable", "Link to an editable copy", { required: false, help: "Make sure anyone with the link can view it." }),
      ],
    },
    SOURCES,
  ],
  declarations: [ORIGINAL, NO_PEOPLE, AI_USE],
  criteria: [ACCURACY, criterion("practice", "Practice", "Five original questions build from easier to harder and match the objective."), criterion("explain", "Explanations", "Each explanation teaches the method, not only the answer."), criterion("access", "Accessibility", "Math is readable as text, and diagrams are described."), LICENSING],
  ai: ["Solve every exercise independently before you read the given answer, then compare. List each mismatch by question number.", "Check that each explanation would help a student solve a similar problem."],
  hours: { from: "spent", guide: [0.75, 2] }, publishes: true,
  check: (d) => [...answersMatch(d), ...unsure("sourceLicense")(d)],
  counts: (d) => ({ resources: 1, lessons: 1, questions: rows(d.questions).length }),
};

const lab: Workflow = {
  id: "lab", label: "Virtual laboratory", kind: "resource", noun: "lab", plural: "labs", titleKey: "title",
  sections: [
    {
      id: "about", title: "Plan your lab", audience: "student",
      fields: [
        text("title", "Lab title", { max: 140 }), url("sim", "PhET simulation", { placeholder: "https://phet.colorado.edu/en/simulations/" }),
        pick("subject", "Subject", ["Physics", "Chemistry", "Biology", "Earth science", "Math"]), pick("grade", "Grade level", GRADES), text("objective", "By the end, students can…", { max: 300 }),
      ],
    },
    {
      id: "lab", title: "The experiment", audience: "student",
      fields: [
        long("predict", "Prediction", { max: 1500, help: "Ask students what they think will happen, and why." }),
        { key: "steps", label: "Steps", type: "list", item: "Step", required: true, start: 4, least: 3, most: 20, of: [long("text", "What students do", { max: 800 })] },
        long("table", "Results table", { max: 2000, help: "List the columns and how many trials students record, such as \"Mass, Length, Period. Five trials.\"" }),
        { key: "questions", label: "Questions", type: "list", item: "Question", required: true, start: 3, least: 3, most: 20, of: [long("prompt", "Question", { max: 1000 }), long("answer", "Expected answer", { max: 1500, audience: "teacher" })] },
      ],
    },
    {
      id: "teacher", title: "For teachers", audience: "teacher",
      fields: [long("guide", "Teacher guide", { max: 4000, help: "How to introduce the lab, what results to expect and where students may get stuck." }), { key: "worksheet", label: "Your own student worksheet PDF", type: "files", accept: "pdf", unique: true, audience: "student", help: "Optional. We also make one from your answers." }],
    },
    { ...SOURCES, fields: [...SOURCES.fields, tick("offline", "I ran the whole experiment in the downloaded simulation with my internet turned off.")] },
  ],
  declarations: [ORIGINAL, NO_PEOPLE, AI_USE],
  criteria: [
    criterion("works", "Works as written", "The steps work in the simulation and lead to the expected results."), criterion("science", "Science", "The explanations and expected answers are correct."),
    criterion("inquiry", "Inquiry", "Students predict, test and explain instead of only following steps."), criterion("offline", "Works offline", "It was tested in the downloaded simulation."), LICENSING,
  ],
  ai: ["Check the science, and whether the steps and results table could really lead to the expected answers.", "You can't run the simulation. List what a person still has to test in it."],
  hours: { from: "spent", guide: [1, 2.5] }, publishes: true,
  check: (d) => [...(filled(d.sim) && !/^https?:\/\/phet\.colorado\.edu\//i.test(str(d.sim).trim()) ? [{ path: "sim", message: "Use the simulation's own page on phet.colorado.edu." }] : []), ...unsure("sourceLicense")(d)],
  counts: (d) => ({ resources: 1, labs: 1, questions: rows(d.questions).length }),
};

const curation: Workflow = {
  id: "curation", label: "Resource curation", kind: "resource", noun: "collection", plural: "collections", titleKey: "title",
  sections: [
    { id: "about", title: "Your collection", audience: "student", fields: [text("title", "Collection title", { max: 140, placeholder: "Clean water lessons for grades 3 to 5" }), text("audience", "Who it's for", { max: 200 })] },
    {
      id: "items", title: "Five resources", audience: "student",
      intro: "Being free to read online doesn't always mean we're allowed to copy and share something. Look for a license on the page, and leave the resource out if you can't find one.",
      fields: [{ key: "items", label: "Resources", type: "list", item: "Resource", required: true, start: 5, least: 5, most: 5, of: [
        text("title", "Title", { max: 200 }), url("url", "Web address"), text("creator", "Creator or organization", { max: 200 }), text("subject", "Subject", { max: 100 }),
        pick("grade", "Grade level", GRADES), text("language", "Language", { max: 60 }), pick("license", "License", LICENSES), url("licenseUrl", "Page where you found the license"),
        pick("format", "File format", ["PDF", "EPUB", "MP4 video", "MP3 audio", "HTML or ZIP", "Image", "Other"]), text("size", "File size", { required: false, max: 40, placeholder: "4 MB" }),
        pick("offline", "Offline test", [{ value: "works", label: "It works fully offline" }, { value: "partly", label: "Some parts need the internet" }, { value: "no", label: "It doesn't work offline" }]),
        text("device", "Device you tested", { max: 100, placeholder: "Android phone" }), long("description", "Short description", { max: 800 }), long("value", "Why it's useful in a classroom", { max: 800 }),
      ] }],
    },
  ],
  declarations: [{ key: "tested", text: "I opened and tested every resource myself." }, { key: "license", text: "I found each license on the page I linked to." }],
  criteria: [criterion("license", "Licenses", "Each license page confirms we may redistribute the resource."), criterion("quality", "Educational value", "Each resource is accurate, useful and right for the grade."), criterion("offline", "Offline test", "Results are believable and name the device."), criterion("new", "Not duplicates", "The five resources are different from each other and from earlier collections.")],
  ai: ["Flag any license that doesn't clearly allow redistribution. NonCommercial and ShareAlike terms need a person to decide.", "You may not be able to open the links. Say which ones a person has to check."],
  hours: { from: "spent", guide: [1, 2.5] }, publishes: false,
  check: (d) => {
    const seen = new Map<string, number>();
    return rows(d.items).flatMap((r, i): Problem[] => {
      const address = str(r.url).trim().toLowerCase().replace(/^https?:\/\/(www\.)?|[/?#]+$/g, ""), out: Problem[] = r.license === "I'm not sure" ? [{ path: `items.${i}.license`, message: "Choose a resource with a clear license instead." }] : [];
      if (address && seen.has(address)) out.push({ path: `items.${i}.url`, message: `This is the same address as resource ${seen.get(address)! + 1}.` });
      else if (address) seen.set(address, i);
      return out;
    });
  },
  counts: (d) => ({ curated: rows(d.items).length }),
};

const ISSUE: When = { key: "result", is: "issue" };
const access: Workflow = {
  id: "accessibility", label: "Accessibility review", kind: "resource", noun: "review", plural: "reviews", titleKey: "book",
  sections: [
    { id: "book", title: "The textbook", audience: "internal", fields: [text("book", "Book title", { max: 200 }), text("chapter", "Chapter", { max: 200 })] },
    {
      id: "figures", title: "Three figures", audience: "internal",
      intro: "Finding that a figure is already accessible is just as useful, and counts the same toward your hours. Please only report problems you can show.",
      fields: [{ key: "figures", label: "Figures", type: "list", item: "Figure", required: true, start: 3, least: 3, most: 3, of: [
        text("number", "Figure number", { max: 60, placeholder: "Figure 2.14" }), url("url", "Link to the page", { placeholder: "https://openstax.org/books/" }),
        pick("method", "How you tested it", ["VoiceOver on Mac, iPhone or iPad", "NVDA on Windows", "TalkBack on Android", "ChromeVox on a Chromebook", "Browser accessibility inspector"]),
        long("existing", "What the screen reader says now", { max: 3000, help: "Copy the description word for word. If there isn't one, write \"None\"." }),
        pick("result", "What did you find?", [{ value: "fine", label: "The figure is already accessible" }, { value: "issue", label: "Important information is missing or wrong" }]),
        long("fine", "Why the description works", { max: 1500, when: { key: "result", is: "fine" } }),
        long("missing", "What's missing or wrong", { max: 2000, when: ISSUE }), long("proposed", "Your suggested description", { max: 3000, when: ISSUE }), long("evidence", "How you know", { max: 2000, when: ISSUE, help: "Point to what the figure shows or what the chapter says." }),
        { key: "image", label: "Screenshot of the description you found", type: "files", accept: "image", when: ISSUE },
      ] }],
    },
  ],
  declarations: [{ key: "tested", text: "I tested each figure myself and reported only what I found." }],
  criteria: [criterion("confirmed", "Independently confirmed", "You tested the same figure and found the same problem."), criterion("specific", "Specific", "The missing information matters for understanding the figure."), criterion("better", "Better description", "The suggestion is accurate, complete and concise.")],
  ai: ["You can't see the figures or use the screen reader. Judge only the writing, and list what a person has to confirm on the page.", "Don't treat \"already accessible\" as a weaker result."],
  hours: { from: "spent", guide: [0.5, 1.5] }, publishes: false,
  check: (d) => rows(d.figures).flatMap((r, i) => (filled(r.url) && !/^https?:\/\/([\w-]+\.)?openstax\.org\//i.test(str(r.url).trim()) ? [{ path: `figures.${i}.url`, message: "Use the figure's page on openstax.org." }] : [])),
  counts: (d) => ({ figures: rows(d.figures).length, issues: rows(d.figures).filter((r) => r.result === "issue").length }),
};

export const WORKFLOWS = { service, story, translation, lesson, math, lab, curation, accessibility: access } as const satisfies Record<string, Workflow>;
export type WorkflowId = keyof typeof WORKFLOWS;
export const workflow = (id: string): Workflow | null => (Object.hasOwn(WORKFLOWS, id) ? WORKFLOWS[id as WorkflowId] : null);
