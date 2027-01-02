import type { WorkflowId } from "./workflows.ts";

/**
 * The ongoing roles, by their Activities record in Airtable. Airtable still decides whether one is open. This adds what
 * someone does in Bridge after joining. The public description of each role is in lib/opportunities.ts on the website.
 */
export type Opportunity = {
  activityId: string;
  /** Its page on the website, and /start/<slug> here. */
  slug: string;
  title: string;
  /** Who runs the program the work goes to. None of them is a formal partner. */
  organization: string;
  workflow: WorkflowId;
  /** One sentence in the workspace: what this is and where the work goes. */
  summary: string;
  /** What a finished piece looks like. */
  example: string;
  steps: { title: string; text: string; link?: { label: string; href: string } }[];
  materials: string[];
  links: { label: string; href: string }[];
  /** What happens once it's approved, in the volunteer's words. */
  next: string;
  /** Where approved work is sent. */
  destination: string;
  /** Work is chosen from a list of assignments, or people bring their own idea. */
  topics: boolean;
  announcement: { emoji: string; hook: string; task: string; who: string; time: string; training: string };
};

const KIDS_ACCOUNT = "A parent or guardian's permission if you're under 18 and want your work published";

export const OPPORTUNITIES: readonly Opportunity[] = [
  {
    activityId: "rec8yBi3dQpcvfsUA", slug: "live-chat-tutor", title: "Live Chat Tutor", organization: "UPchieve", workflow: "service",
    summary: "Tutor middle and high school students through UPchieve, then send us your official hours report whenever you'd like those hours on your service record.",
    example: "A record for one week: 4 sessions in Algebra 1, 135 minutes of direct tutoring and the official report. That adds 2.25 hours to your service record.",
    steps: [
      { title: "Create your UPchieve account", text: "Sign up as a volunteer. Students need to be in grade 9 or above.", link: { label: "Create an account", href: "https://app.upchieve.org/sign-up/volunteer/account" } },
      { title: "Finish their ID check and training", text: "UPchieve reviews your identification and trains you. They handle your ID, so please don't send it to us." },
      { title: "Get certified in a subject", text: "Pass a short quiz in a subject you've already taken and feel confident teaching." },
      { title: "Tutor students", text: "Accept requests whenever you're available. You'll work in a chat with a shared whiteboard." },
      { title: "Request your hours breakdown", text: "Ask UPchieve for the official report covering the dates you tutored.", link: { label: "Request your report", href: "https://upchieve.org/verify-volunteer-hours" } },
      { title: "Add your hours here", text: "Enter your direct tutoring minutes and attach the report. You can do this weekly, monthly or whenever it suits you." },
    ],
    materials: ["A computer or tablet with internet access", "A subject you've taken and can explain", "An ID that UPchieve accepts"],
    links: [{ label: "UPchieve", href: "https://upchieve.org/volunteer" }, { label: "Getting started as a coach", href: "https://help.upchieve.org/en/articles/77-getting-started-as-a-coach" }, { label: "Request your hours report", href: "https://upchieve.org/verify-volunteer-hours" }],
    next: "A director checks your minutes against the report, then adds the hours to your service record.", destination: "UPchieve", topics: false,
    announcement: { emoji: "💬", hook: "Help middle and high school students work through homework questions in real time, for free, through UPchieve.", task: "Choose a subject you know well, accept a student's request and talk it through in a chat. No camera needed.", who: "Students in grade 9 or above", time: "Flexible. Tutor whenever you're free", training: "UPchieve's ID check, training and a subject quiz come first" },
  },
  {
    activityId: "recdXrqenIr5kmTFk", slug: "childrens-story-author", title: "Children's Story Author", organization: "African Storybook", workflow: "story",
    summary: "Write an original story for children who are learning to read. Approved stories are prepared for African Storybook, a free digital library.",
    example: "An eight-page story at the First sentences level about a girl who finds her missing library book. Each page has one or two short sentences and an idea for its picture.",
    steps: [
      { title: "Pick a reading level", text: "Read two or three stories at that level first, so you can hear how short the sentences are.", link: { label: "Read some stories", href: "https://www.africanstorybook.org/" } },
      { title: "Choose a small, everyday problem", text: "Give your character a choice to make, and let readers see what happens next." },
      { title: "Write it page by page", text: "Use our eight-page template or bring your own PDF. Your draft saves as you go." },
      { title: "Add pictures", text: "Draw your own, use openly licensed images or describe the scene for an illustrator." },
      { title: "Read it aloud and submit", text: "If you stumble over a sentence, a new reader will too." },
    ],
    materials: ["Your imagination and 1 to 2 hours", "Your own drawings or openly licensed images, if you'd like pictures", KIDS_ACCOUNT],
    links: [{ label: "African Storybook", href: "https://www.africanstorybook.org/" }, { label: "How to create a storybook (PDF)", href: "https://www.africanstorybook.org/documents/howto/Create_ASb_Storybooks.pdf" }],
    next: "An editor reads your story and sends you feedback. Once it's approved and you've given permission, we prepare it for African Storybook.", destination: "African Storybook", topics: true,
    announcement: { emoji: "📚", hook: "Write an original children's story for young readers who are building their confidence.", task: "Write a short illustrated story in Bridge, page by page. Approved stories are prepared for African Storybook, a free digital library.", who: "Anyone who loves stories. It's beginner friendly", time: "1–2 hours per story", training: "None. We give you a template and feedback" },
  },
  {
    activityId: "recEtWA0cFpw853W5", slug: "offline-learning-content-developer", title: "Offline Learning Content Developer", organization: "Kolibri", workflow: "lesson",
    summary: "Create lessons for students who don't have reliable internet access. Approved lessons join collections that schools can download through Kolibri.",
    example: "A lesson on equivalent fractions for grades 3 to 5: a short introduction, one worked example, five practice questions and a separate answer key.",
    steps: [
      { title: "Choose a topic", text: "Pick an assignment below or bring your own. One small idea makes a better lesson than a whole unit." },
      { title: "Plan what students will learn", text: "Finish this sentence: by the end, students can…" },
      { title: "Explain and show", text: "Write a short explanation and a worked example for a student who is learning alone." },
      { title: "Write practice questions", text: "Add at least five, each with an answer and an explanation. We keep the answer key separate for teachers." },
      { title: "Check that it works offline", text: "A student shouldn't need a video, a website or a search engine to finish." },
    ],
    materials: ["A topic you understand well", "1 to 2 hours", KIDS_ACCOUNT],
    links: [{ label: "About Kolibri", href: "https://learningequality.org/kolibri/" }, { label: "Kolibri Studio", href: "https://studio.learningequality.org/" }],
    next: "A director checks the teaching and every answer. Approved lessons are organized into our offline learning library.", destination: "Kolibri", topics: true,
    announcement: { emoji: "💻", hook: "Create lessons for students who don't have reliable internet access.", task: "Write a short explanation, a worked example and practice questions that schools can use offline through Kolibri.", who: "Anyone who can explain a school subject clearly", time: "1–2 hours per lesson", training: "None. Bridge walks you through each section" },
  },
  {
    activityId: "recRC4t3n8P9C0LGU", slug: "offline-education-resource-curator", title: "Offline Education Resource Curator", organization: "SolarSPELL", workflow: "curation",
    summary: "Find and test openly licensed resources for classrooms with limited internet. We review each collection and suggest the best ones to SolarSPELL.",
    example: "Five clean-water resources for grades 3 to 5, each with its license page, file size and the result of an offline test on a phone.",
    steps: [
      { title: "Pick one topic and age group", text: "A focused collection is far more useful than five unrelated links." },
      { title: "Find five resources", text: "Search open libraries for lessons, books, videos or activities." },
      { title: "Check each license", text: "Find the page that says others may share it. If there isn't one, choose something else.", link: { label: "How Creative Commons licenses work", href: "https://creativecommons.org/share-your-work/cclicenses/" } },
      { title: "Test it offline", text: "Download it, turn off your internet and open it again." },
      { title: "Explain why it belongs", text: "Describe each resource and how a teacher could use it." },
    ],
    materials: ["A phone or computer that can go offline", "60 to 90 minutes"],
    links: [{ label: "SolarSPELL", href: "https://solarspell.org/" }, { label: "SolarSPELL contact page", href: "https://solarspell.org/contactus" }, { label: "OER Commons", href: "https://oercommons.org/" }],
    next: "A director confirms the licenses and sends strong collections to SolarSPELL as suggestions. They choose what to include, so a place in their library isn't guaranteed.", destination: "SolarSPELL", topics: true,
    announcement: { emoji: "🔎", hook: "Help build collections of learning materials for classrooms with limited internet.", task: "Find five openly licensed resources on one topic, test them offline and explain why they're useful.", who: "Careful researchers. It's beginner friendly", time: "60–90 minutes", training: "None. We show you how to check a license" },
  },
  {
    activityId: "rec8c99SYgbEEB4Tk", slug: "childrens-book-translator", title: "Children's Book Translator", organization: "African Storybook", workflow: "translation",
    summary: "Translate a short illustrated book into a language you speak and write fluently, so more children can read in a language they understand.",
    example: "A First sentences book translated from English into Swahili, page by page, and checked by a second fluent reader.",
    steps: [
      { title: "Choose a short book", text: "Look for one marked CC BY at the First words or First sentences level.", link: { label: "Browse books", href: "https://www.africanstorybook.org/" } },
      { title: "Check that it's needed", text: "Look at the book's existing translations, and choose another if your language is already there." },
      { title: "Translate each page", text: "Copy the original beside your translation. Aim for how you'd tell the story out loud, not word for word." },
      { title: "Ask another fluent reader", text: "They'll catch phrases that sound unnatural. We can help you find someone." },
      { title: "Submit your translation", text: "Include the original author, illustrator and license, which always stay with the book." },
    ],
    materials: ["Fluency in both languages", "1 to 2 hours", "Another fluent reader, or our help finding one", KIDS_ACCOUNT],
    links: [{ label: "African Storybook", href: "https://www.africanstorybook.org/" }, { label: "Translation guide (PDF)", href: "https://www.africanstorybook.org/documents/howto/Translate_and_Adapt.pdf" }],
    next: "We confirm that a second fluent reader has checked it, then prepare it for African Storybook.", destination: "African Storybook", topics: false,
    announcement: { emoji: "🌍", hook: "Help children discover stories in a language they understand.", task: "Translate a short illustrated book from African Storybook, and work with another reader to make it sound natural.", who: "Anyone fluent in English and another language", time: "1–2 hours per book", training: "None. We share a short guide" },
  },
  {
    activityId: "recHbhzgKXDXJcXt6", slug: "math-practice-lesson-writer", title: "Math Practice Lesson Writer", organization: "OER Commons", workflow: "math",
    summary: "Write practice material that helps students learn a math skill on their own. Approved lessons are prepared for OER Commons, a free library for teachers.",
    example: "A grade 6 lesson on unit rates: one worked example and five questions, each with an explanation.",
    steps: [
      { title: "Choose one skill", text: "Pick an assignment below or a topic you enjoy explaining." },
      { title: "Show one example", text: "Solve a problem step by step, and say why each step works." },
      { title: "Write five questions", text: "Make up your own numbers and situations, and build from easier to harder." },
      { title: "Explain every answer", text: "Help students see how to solve the next one like it." },
      { title: "Solve it again, then submit", text: "Work through your own questions from scratch to catch mistakes." },
    ],
    materials: ["A math topic you know well", "45 to 75 minutes", KIDS_ACCOUNT],
    links: [{ label: "OER Commons", href: "https://oercommons.org/" }],
    next: "A second person solves every question. Approved lessons are then prepared for OER Commons.", destination: "OER Commons", topics: true,
    announcement: { emoji: "➗", hook: "Help students strengthen their math skills with free practice they can use on their own.", task: "Choose a topic, write five original questions and explain each answer.", who: "Anyone confident in a math topic", time: "45–75 minutes per lesson", training: "None" },
  },
  {
    activityId: "recYDLyiVAvbsp0jJ", slug: "virtual-science-lab-designer", title: "Virtual Science Lab Designer", organization: "PhET", workflow: "lab",
    summary: "Design an experiment around a free PhET simulation, so students can explore science without expensive equipment.",
    example: "A pendulum lab for grades 9 to 12: students predict what changes the swing, record five trials and explain the pattern.",
    steps: [
      { title: "Pick a simulation", text: "Play with a few until something makes you curious.", link: { label: "Browse simulations", href: "https://phet.colorado.edu/en/simulations/browse" } },
      { title: "Ask a question worth testing", text: "Choose one thing to change and one thing to measure." },
      { title: "Write the lab", text: "Include a prediction, clear steps, a results table and questions." },
      { title: "Test it offline", text: "Download the simulation, turn off your internet and run your own lab from start to finish." },
      { title: "Write the teacher guide", text: "Say what results to expect and where students may get stuck." },
    ],
    materials: ["A computer that can run PhET simulations", "60 to 90 minutes", KIDS_ACCOUNT],
    links: [{ label: "PhET simulations", href: "https://phet.colorado.edu/en/simulations/browse" }, { label: "PhET contribution guidelines", href: "https://phet.colorado.edu/en/activities/contribution-guidelines" }],
    next: "A director runs your lab in the simulation. Approved labs are prepared for PhET's activity library, where their team makes the final decision.", destination: "PhET", topics: true,
    announcement: { emoji: "🔬", hook: "Help students explore science without needing expensive lab equipment.", task: "Design an experiment with a free PhET simulation, then write a worksheet and teacher guide for it.", who: "Anyone who enjoys science", time: "60–90 minutes per lab", training: "None" },
  },
  {
    activityId: "recEZ2AZYfflZe8uo", slug: "textbook-accessibility-reviewer", title: "Textbook Accessibility Reviewer", organization: "OpenStax", workflow: "accessibility",
    summary: "Check how figures in free textbooks sound to a student who uses a screen reader. We confirm each problem before we report it to OpenStax.",
    example: "Three figures from a biology chapter: two already work well, and one is missing the labels a student would need.",
    steps: [
      { title: "Open a free textbook", text: "Choose a subject you've studied and a chapter with diagrams or charts.", link: { label: "Browse textbooks", href: "https://openstax.org/subjects" } },
      { title: "Turn on a screen reader", text: "VoiceOver, NVDA, TalkBack and ChromeVox are all free. Many are already on your device." },
      { title: "Listen to three figures", text: "Write down exactly what you hear, then compare it with what you can see." },
      { title: "Describe what's missing", text: "If the figure already works, say so. If it doesn't, suggest a better description." },
    ],
    materials: ["A phone or computer with a screen reader", "30 to 60 minutes"],
    links: [{ label: "OpenStax textbooks", href: "https://openstax.org/subjects" }, { label: "Get started with VoiceOver", href: "https://support.apple.com/guide/voiceover/welcome/mac" }, { label: "Get NVDA for Windows", href: "https://www.nvaccess.org/download/" }],
    next: "A second person checks each problem you found. Confirmed problems are reported to OpenStax, whose team decides what to change.", destination: "OpenStax", topics: false,
    announcement: { emoji: "👁️", hook: "Help make free textbooks easier to use for students with visual disabilities.", task: "Listen to three figures with a screen reader and describe anything a student would miss.", who: "Anyone with a phone or computer. It's beginner friendly", time: "30–60 minutes per review", training: "None. We explain how to turn on a screen reader" },
  },
];

const byId = new Map(OPPORTUNITIES.map((o) => [o.activityId, o])), bySlug = new Map(OPPORTUNITIES.map((o) => [o.slug, o]));
export const opportunityFor = (activityId: string | null | undefined): Opportunity | null => (activityId ? byId.get(activityId) ?? null : null);
export const opportunityBySlug = (slug: string): Opportunity | null => bySlug.get(slug) ?? null;
/** Joining one of these never fills up, as long as it has no last day. Each assignment has its own limit instead. */
export const isOngoing = (activityId: string | null | undefined, endDate: unknown) => !!opportunityFor(activityId) && !endDate;
