import type { Kind } from "./domain.ts";

export type SchoolType = "college" | "high-school" | "other";
export type Phones = "allowed" | "limited" | "not-allowed";
export type Audience = "small" | "medium" | "large";

export type Idea = {
  key: string;
  name: string;
  kind: Kind;
  summary: string;
  /** Weeks from starting to the day itself, at a comfortable pace. */
  weeks: number;
  effort: "Easy" | "Some work" | "Bigger job";
  /** What the club has to arrange. */
  needs: string[];
  /** A normal price for this kind of thing, or null where it depends on the venue. Not a revenue estimate. */
  price: string | null;
  /** Costs to expect. */
  costs: string;
  venue: "none" | "school" | "outside";
  audience: Audience[];
  schools: SchoolType[];
  /** Works when students can't use phones at school, because people pay before the day. */
  worksWithoutPhones: boolean;
  /** Filled in for them, so nobody starts from an empty page. */
  starter: { title: string; description: string; /** What the button says. Sales only. */ button?: string; items: { name: string; priceCents: number; quantity: number | null }[]; pickup?: string; cancellation?: string };
  /** Staff check these before approving. */
  approval?: string;
};

const all: SchoolType[] = ["college", "high-school", "other"];
const refund = "If we cancel, you'll get your money back. If you can't make it, email us before the day.";

/** Every fundraiser takes payment online. There is no cash version of any of these. Quickest to run first: ties keep this order. */
export const CATALOG: Idea[] = [
  { key: "peer-to-peer", name: "Ask your people", kind: "donation", summary: "Each member shares one link with ten friends and relatives.", weeks: 1, effort: "Easy", needs: ["Members willing to send a few messages"], price: null, costs: "None.", venue: "none", audience: ["small", "medium", "large"], schools: all, worksWithoutPhones: true,
    starter: { title: "Donation Drive", description: "Our club is raising money for a project we believe in: {project}. Any amount helps.", items: [] } },
  { key: "game-night", name: "Game night", kind: "ticketed", summary: "Board games, cards and snacks in a room you already have.", weeks: 2, effort: "Easy", needs: ["A room", "Games people can bring"], price: "About $5 to $10 a ticket", costs: "Snacks, if you serve any.", venue: "school", audience: ["small", "medium"], schools: all, worksWithoutPhones: true,
    starter: { title: "Game Night", description: "Bring a friend and play board games with us. Your ticket goes toward our project: {project}.", button: "Get tickets", items: [{ name: "Ticket", priceCents: 800, quantity: 40 }], cancellation: refund } },
  { key: "flowers", name: "Flower or candy grams", kind: "product", summary: "People order ahead, you deliver on the day. Good for Valentine's Day.", weeks: 3, effort: "Some work", needs: ["A supplier", "A day and place to hand them out", "Volunteers to deliver"], price: "About $3 to $6 each", costs: "Flowers or candy. Order after sales close so nothing is left over.", venue: "school", audience: ["medium", "large"], schools: all, worksWithoutPhones: true,
    starter: { title: "Valentine's Flower Grams", description: "Send someone a flower. Order by the deadline and we'll have it ready. Every order goes toward our project: {project}.", button: "Order a flower", items: [{ name: "Single rose", priceCents: 500, quantity: 150 }, { name: "Rose with a card", priceCents: 700, quantity: 100 }], pickup: "Pick up at our table outside the main hall between classes.", cancellation: "Orders can't be changed after the deadline. If we can't fill yours, you'll get your money back." } },
  { key: "drinks", name: "Boba, coffee or drink sale", kind: "product", summary: "Take orders for a week, then hand out drinks from a local shop.", weeks: 2, effort: "Some work", needs: ["A shop that takes bulk orders", "A table and a pickup time"], price: "About $6 to $8 each", costs: "The shop's bulk price. Ask if they'll give your club a discount.", venue: "school", audience: ["medium", "large"], schools: all, worksWithoutPhones: true, approval: "School rules on outside food",
    starter: { title: "Boba Preorder", description: "Order a drink now and pick it up on the day. Every order goes toward our project: {project}.", button: "Order a drink", items: [{ name: "Classic milk tea", priceCents: 700, quantity: 60 }, { name: "Mango green tea", priceCents: 700, quantity: 60 }], pickup: "Pick up at our table at lunch. Show your receipt.", cancellation: "Orders can't be changed after the deadline. If we can't fill yours, you'll get your money back." } },
  { key: "bake-preorder", name: "Bake sale by preorder", kind: "product", summary: "Sell boxes online before you bake. No cash table.", weeks: 2, effort: "Some work", needs: ["Your school's OK to give out homemade food", "Allergy labels", "A pickup time"], price: "About $5 to $8 a box", costs: "Ingredients and boxes.", venue: "school", audience: ["small", "medium"], schools: all, worksWithoutPhones: true, approval: "School food rules, allergy labels, and that every order is paid online",
    starter: { title: "Cookie Box Preorder", description: "Order a box of cookies baked by our members. Every box goes toward our project: {project}.", button: "Order cookies", items: [{ name: "Box of 4 cookies", priceCents: 600, quantity: 50 }], pickup: "Pick up at our table after school. Show your receipt.", cancellation: "Orders can't be changed after the deadline. If we can't fill yours, you'll get your money back." } },
  { key: "gaming-tournament", name: "Gaming tournament", kind: "ticketed", summary: "Players buy a spot. Friends buy a ticket to watch.", weeks: 3, effort: "Some work", needs: ["A room with power and Wi-Fi", "Consoles or players' own", "Someone to run the bracket"], price: "About $10 to play, $3 to watch", costs: "A small prize, if you give one. Entry fees can't become cash prizes.", venue: "school", audience: ["small", "medium", "large"], schools: all, worksWithoutPhones: true, approval: "Prize plan. No cash prizes from entry fees.",
    starter: { title: "Gaming Tournament", description: "Sign up to play or come to watch. Every entry goes toward our project: {project}.", button: "Get a spot", items: [{ name: "Player entry", priceCents: 1000, quantity: 32 }, { name: "Spectator", priceCents: 300, quantity: 50 }], cancellation: refund } },
  { key: "competition", name: "Talent show or competition", kind: "ticketed", summary: "Trivia, dance, a spelling bee. Whatever your school shows up for.", weeks: 4, effort: "Bigger job", needs: ["A stage or large room", "Hosts and judges", "Sound"], price: "About $5 to $10 a ticket", costs: "Usually little if your school lends the room.", venue: "school", audience: ["medium", "large"], schools: all, worksWithoutPhones: true,
    starter: { title: "Trivia Night", description: "Get a team together and test what you know. Every ticket goes toward our project: {project}.", button: "Get tickets", items: [{ name: "Ticket", priceCents: 700, quantity: 80 }], cancellation: refund } },
  { key: "movie-screening", name: "Movie screening", kind: "ticketed", summary: "Reserve a screen, sell tickets, watch together.", weeks: 4, effort: "Some work", needs: ["A theater or a school room", "A public screening license if you show it yourselves"], price: "About $15 a ticket", costs: "Theater rental or a screening license. Ask the venue for a quote first.", venue: "outside", audience: ["medium", "large"], schools: all, worksWithoutPhones: true, approval: "Venue quote or screening license",
    starter: { title: "Movie Night", description: "Come watch a movie with us. Every ticket goes toward our project: {project}.", button: "Get movie tickets", items: [{ name: "Student ticket", priceCents: 1500, quantity: 60 }], cancellation: refund } },
  { key: "ice-skating", name: "Ice skating outing", kind: "ticketed", summary: "Book a group session at a local rink.", weeks: 4, effort: "Some work", needs: ["A rink that takes groups", "A way for people to get there"], price: "The rink's group rate plus your gift to the project", costs: "Group admission and skate rental. Rinks often ask for a deposit.", venue: "outside", audience: ["medium", "large"], schools: all, worksWithoutPhones: true, approval: "Rink quote and who is supervising",
    starter: { title: "Skate Night", description: "Skate with us. What's left after rink admission goes toward our project: {project}.", button: "Get skate tickets", items: [{ name: "Admission and skates", priceCents: 2000, quantity: 40 }], cancellation: refund } },
  { key: "billiards", name: "Billiards or bowling night", kind: "ticketed", summary: "A few reserved tables or lanes and a friendly bracket.", weeks: 3, effort: "Some work", needs: ["A hall that takes groups and allows your age group"], price: "The hall's group rate plus your gift to the project", costs: "Table or lane rental, usually by the hour.", venue: "outside", audience: ["small", "medium"], schools: ["college", "other"], worksWithoutPhones: true, approval: "Venue quote and age rules",
    starter: { title: "Billiards Night", description: "Play a few rounds with us. What's left after table rental goes toward our project: {project}.", button: "Get a spot", items: [{ name: "Player", priceCents: 1500, quantity: 24 }], cancellation: refund } },
  { key: "merch", name: "Stickers or shirts", kind: "product", summary: "Design something, take orders, print only what sold.", weeks: 5, effort: "Bigger job", needs: ["A design", "A printer's quote", "Sizes, for shirts"], price: "About $3 for stickers, $18 to $25 for shirts", costs: "Printing. Order after sales close.", venue: "none", audience: ["medium", "large"], schools: all, worksWithoutPhones: true,
    starter: { title: "Club Stickers", description: "A sticker designed by our members. Every order goes toward our project: {project}.", button: "Order stickers", items: [{ name: "Sticker pack", priceCents: 500, quantity: 100 }], pickup: "Pick up at our next club meeting.", cancellation: "Orders can't be changed after the deadline. If we can't fill yours, you'll get your money back." } },
  { key: "theater-outing", name: "Theater outing", kind: "ticketed", summary: "Buy a block of seats for a show and go as a group.", weeks: 6, effort: "Bigger job", needs: ["A venue with group tickets", "A deadline for final numbers"], price: "The group seat price plus your gift to the project", costs: "The seats. Venues usually want payment before the show.", venue: "outside", audience: ["small", "medium"], schools: all, worksWithoutPhones: true, approval: "Group quote and refund rules",
    starter: { title: "Theater Night", description: "See a show with us. Part of each ticket goes toward our project: {project}.", button: "Get theater seats", items: [{ name: "Seat", priceCents: 3500, quantity: 25 }], cancellation: "Seats can't be refunded once we've paid the theater. If the show is cancelled, you'll get your money back." } },
  { key: "qr-drive", name: "QR code drive", kind: "donation", summary: "Put up posters, set up a table, and let people give from their phones.", weeks: 1, effort: "Easy", needs: ["Permission to hang posters or set up a table"], price: null, costs: "Printing a few posters.", venue: "school", audience: ["medium", "large"], schools: all, worksWithoutPhones: false,
    starter: { title: "QR Code Donation Drive", description: "Scan, give what you can, and pass it on. Our club is raising money for {project}.", items: [] } },
];
/** Good first fundraisers, to show before a club has told us much. */
export const firstIdeas = (school: string) => ["peer-to-peer", ...(school === "high-school" ? ["flowers", "drinks"] : ["game-night", "drinks"])].map((key) => CATALOG.find((i) => i.key === key)!);
export const ideaByKey = (key: string) => CATALOG.find((i) => i.key === key) ?? null;

export type Setting = { key: string; enabled: boolean; projectIds: string[]; schoolTypes: string[]; note: string | null };
/** What a club may choose, after staff's settings. */
export function available(settings: Setting[], projectId: string, school: SchoolType) {
  const byKey = new Map(settings.map((s) => [s.key, s]));
  return CATALOG.filter((idea) => {
    const s = byKey.get(idea.key);
    if (s && (!s.enabled || (s.projectIds.length && !s.projectIds.includes(projectId)))) return false;
    return (s?.schoolTypes.length ? s.schoolTypes : idea.schools).includes(school);
  });
}

export type Answers = { weeks: number | null; audience: Audience | null; phones: Phones | null; venue: "any" | "school" | "none" | null; effort: "easy" | "any" | null };
/** Best fit first, with plain reasons. Never guesses how much a club will raise. */
export function recommend(ideas: Idea[], a: Answers) {
  return ideas.map((idea, order) => {
    let score = 0; const reasons: string[] = [], cautions: string[] = [];
    if (a.phones === "not-allowed" || a.phones === "limited") {
      if (!idea.worksWithoutPhones) { score -= a.phones === "limited" ? 4 : 20; cautions.push("People need their phones to give on the spot"); }
      else { score += 2; reasons.push(idea.kind === "donation" ? "People give from home" : "People pay from home before the day"); }
    }
    if (a.weeks !== null) {
      if (idea.weeks > a.weeks) { score -= 4 + (idea.weeks - a.weeks); cautions.push(`Usually takes about ${idea.weeks} weeks`); }
      else { score += 3; reasons.push(idea.weeks === 1 ? "Ready within a week" : `Fits your ${a.weeks} weeks`); }
    }
    if (a.audience) {
      if (idea.audience.includes(a.audience)) { score += 2; if (idea.audience.length < 3) reasons.push({ small: "Works with a small group", medium: "Right size for your crowd", large: "Room for a big crowd" }[a.audience]); }
      else { score -= 2; cautions.push(a.audience === "large" ? "Hard to run for a big crowd" : "Better with more people"); }
    }
    if (a.venue === "none" && idea.venue !== "none") { score -= 6; cautions.push("Needs a place to hold it"); }
    if (a.venue === "school" && idea.venue === "outside") { score -= 4; cautions.push("Needs a place off campus"); }
    if (a.venue === "school" && idea.venue === "school") { score += 2; reasons.push("Can happen at school"); }
    if (a.venue === "none" && idea.venue === "none") { score += 3; reasons.push("No venue needed"); }
    if (a.effort === "easy") { score += { Easy: 3, "Some work": 0, "Bigger job": -3 }[idea.effort]; if (idea.effort === "Easy") reasons.push("Easy to run"); }
    return { idea, score, order, reasons: reasons.slice(0, 3), cautions: cautions.slice(0, 2) };
  }).sort((x, y) => y.score - x.score || x.order - y.order);
}
