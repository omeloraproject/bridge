// Click through Marketing in real browsers, against the sandbox. Start it fresh first:
//   node sandbox/services.mjs    node sandbox/run.mjs bridge
//   node sandbox/marketing.mjs [folder for screenshots]
// Parts that don't depend on each other run at the same time.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { done, guard, json, ok, person, signIn } from "./people.mjs";
import { BRIDGE } from "./ports.mjs";

const folder = join(tmpdir(), "bridge-marketing-test"); mkdirSync(folder, { recursive: true });
const call = (page, path, method = "GET", data) => page.evaluate(async ([path, method, data]) => { const r = await fetch(`/api/marketing/${path}`, { method, ...(data ? { body: JSON.stringify(data), headers: { "Content-Type": "application/json" } } : {}) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, method, data]);
/** A drawing to stand in for a photo. Nothing real is kept in the tests. */
function drawing(name, w, h, cutout = false) {
  const c = createCanvas(w, h), x = c.getContext("2d"); if (!cutout) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#6fb7e0"); g.addColorStop(1, "#e8d3a8"); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  x.fillStyle = "#7a5038"; x.beginPath(); x.arc(w / 2, h * 0.34, Math.min(w, h) * 0.17, 0, 7); x.fill(); x.fillStyle = "#1f7a6c"; x.beginPath(); x.roundRect(w * 0.24, h * 0.52, w * 0.52, h * 0.6, 80); x.fill();
  const path = join(folder, name); writeFileSync(path, c.toBuffer(cutout ? "image/png" : "image/jpeg")); return path;
}
const files = { wide: drawing("wide.jpg", 2400, 1500), tall: drawing("tall.jpg", 1200, 1800), cutout: drawing("cutout.png", 900, 1200, true), sky: drawing("sky.jpg", 1200, 1600) };
const size = async (download) => { const path = join(folder, `${Math.random()}-${download.suggestedFilename()}`); await download.saveAs(path); const i = await loadImage(path); return { name: download.suggestedFilename(), size: `${i.width}x${i.height}`, path }; };
async function upload(page, file, { source = "Riley, at the table", permission = "yes", minor = "", name } = {}) {
  const box = page.getByRole("dialog"); await box.locator("input[type=file]").setInputFiles(file); await box.getByLabel("Name").waitFor(); if (name) await box.getByLabel("Name").fill(name); await box.getByLabel(/Who (took|made)/).fill(source);
  if (minor) await box.getByLabel("It shows someone under 18").check(); await box.getByLabel("Can we post it?").selectOption(permission); if (minor && permission === "yes") await box.getByLabel("Who gave permission, and when?").fill(minor);
  await box.getByRole("button", { name: "Save and use it" }).click(); await page.getByLabel("Can we post it?").waitFor({ state: "detached" });
}
const state = (page) => page.context().storageState();

/* Who gets in */
async function strangers() {
  const out = await person(); await out.goto(`${BRIDGE}/marketing/planner`); ok("signed out goes to sign in", new URL(out.url()).pathname === "/signin");
  const blind = await out.evaluate(async () => (await fetch("/api/marketing/assets", { redirect: "manual" })).type); ok("signed out gets nothing from the API", blind === "opaqueredirect");
  await Promise.all([["a volunteer", "volunteer@example.test"], ["a chapter director", "chapter@example.test"], ["a club leader", "riley@example.test"]].map(async ([who, email]) => {
    const page = await signIn(email); await page.getByText(email).first().waitFor(); ok(`${who} doesn't see Marketing in the menu`, !(await page.getByRole("link", { name: "Marketing", exact: true }).count()));
    for (const path of ["/marketing/studio", "/marketing/planner", "/marketing/studio/new?template=event"]) { await page.goto(BRIDGE + path); await page.waitForLoadState("networkidle"); ok(`${who} can't open ${path}`, !/What are you making|Your Instagram|Headline/.test(await page.locator("body").innerText())); }
    const tries = await Promise.all([call(page, "assets"), call(page, "posts", "POST", { kind: "design" }), call(page, "plan", "PATCH", { moves: [] }), call(page, "posts/x", "PUT", {}), call(page, "posts/x", "PATCH", { to: "approved" }), call(page, "posts/x", "DELETE"), call(page, "posts/x/preview"), call(page, "posts/x/drive", "POST", {}), call(page, "assets/x"), call(page, "assets/x", "PATCH", {}), call(page, "assets/x", "DELETE")]);
    ok(`${who} is refused by every Marketing API`, tries.every((t) => [403, 404].includes(t.status) && !t.body?.id), JSON.stringify(tries.map((t) => t.status)));
  }));
}

/* Make, check, approve and download a graphic */
async function studio(director) {
  const page = await person({ storageState: director });
  await page.goto(`${BRIDGE}/marketing/studio`, { waitUntil: "networkidle" }); await page.getByRole("link", { name: /Record books for young readers/ }).click(); await page.waitForURL(/from=activity/);
  ok("a volunteer activity fills in the headline", (await page.getByLabel("Headline", { exact: true }).inputValue()) === "Record books for young readers");
  await page.getByLabel("Headline", { exact: true }).fill("Record storybooks for young readers"); await page.getByLabel("Details (optional)").fill("Read one book aloud from home."); ok("the caption follows the words", (await page.getByLabel("What to say under the post").inputValue()).startsWith("Record storybooks for young readers\n\nRead one"));
  await page.getByLabel("What to say under the post").fill("Our own caption."); await page.getByLabel("Details (optional)").fill("It takes an hour."); ok("our own caption isn't overwritten", (await page.getByLabel("What to say under the post").inputValue()) === "Our own caption.");
  await page.getByRole("button", { name: "Add photo" }).click(); await upload(page, files.wide, { permission: "asking", minor: "x", name: "Table photo" });
  ok("a photo without a yes can't be approved", await page.getByRole("button", { name: "Approve" }).isDisabled() && await page.getByText(/Check that we can use "Table photo"/).isVisible());
  const look = page.locator("section", { hasText: "Show me others" }).locator("ul button"); await page.waitForTimeout(600); await look.nth(3).click(); ok("picking a look marks it", (await look.nth(3).getAttribute("aria-pressed")) === "true");
  await page.getByText("Adjust this look").click(); await page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "Words only" }).click(); await page.getByRole("group", { name: "Background", exact: true }).getByRole("button", { name: "River" }).click();
  const on = (group, name) => page.getByRole("group", { name: group, exact: true }).getByRole("button", { name, exact: true }), pressed = async (group, name) => (await on(group, name).getAttribute("aria-pressed")) === "true";
  await on("Background color", "Cream").click(); ok("words are dark on a pale color", await pressed("Words", "Dark gray")); ok("every Sunrise color is there", (await page.getByRole("group", { name: "Background color" }).getByRole("button").count()) === 93);
  await on("Background color", "Navy").click(); ok("the drawing stays when the color changes", await pressed("Background color", "Navy") && await pressed("Background", "River")); ok("words turn white on a dark color", await pressed("Words", "White")); await page.waitForTimeout(700); const labels = await look.locator("canvas").evaluateAll((c) => c.map((x) => x.getAttribute("aria-label"))); ok("the other looks keep the color we chose", labels.length > 3 && labels.every((l) => /Navy/.test(l)), labels.join(" | "));
  await on("Words", "Dark gray").click(); ok("it says so when words are hard to read", await page.getByText(/Dark gray is hard to read on navy\. White is easier\./).isVisible()); await on("Words", "White").click(); ok("the controls show how the call to action looks now", await pressed("Call to action style", "Filled")); await on("Call to action color", "Lime").click(); const lime = await pressed("Call to action color", "Lime"); await on("Call to action style", "Outline").click(); ok("each color can be chosen alone", await pressed("Background color", "Navy") && await pressed("Words", "White") && lime && await pressed("Call to action style", "Outline")); await page.waitForTimeout(500); await page.shot("studio-edit");
  const middle = await pressed("Word position", "Centered"); await on("Word position", "On the left").click(); ok("words can move to the left", middle && await pressed("Word position", "On the left"));
  await page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "Photo that fades in" }).click(); await on("Photo color", "Black and white").click(); ok("a photo can be black and white", await pressed("Photo color", "Black and white")); await page.getByLabel("Headline", { exact: true }).evaluate((e) => { e.dataset.mark = "same"; }); await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByText("Saved.", { exact: true }).waitFor(); await page.waitForURL(/studio\/c[a-z0-9]+$/);
  await page.waitForTimeout(1200); ok("the first save keeps the same editor open", (await page.getByLabel("Headline", { exact: true }).getAttribute("data-mark")) === "same" && await page.getByText("Saved.", { exact: true }).isVisible()); const id = page.url().split("/").pop();
  ok("the API refuses to approve it too", (await call(page, `posts/${id}`, "PATCH", { to: "approved" })).status === 400);
  await page.reload({ waitUntil: "networkidle" }); ok("it opens again as it was", (await page.getByLabel("Headline", { exact: true }).inputValue()) === "Record storybooks for young readers" && (await page.getByLabel("What to say under the post").inputValue()) === "Our own caption." && await page.getByAltText("Table photo").isVisible()); await page.getByText("Adjust this look").click(); ok("the photo color was saved", await pressed("Photo color", "Black and white"));
  await page.getByRole("button", { name: "Change photo" }).click(); await page.getByRole("button", { name: "Replace" }).click(); await page.getByRole("dialog").getByRole("button", { name: "Check permission" }).first().click(); await page.getByLabel("Can we post it?").selectOption("yes"); await page.getByLabel("Who gave permission, and when?").fill("Pat Parent, December 20"); await page.getByRole("dialog").getByRole("button", { name: "Save" }).click(); await page.getByRole("dialog").getByRole("button", { name: "Use Table photo" }).click();
  await page.getByLabel("Day to post (optional)").fill("2027-01-20"); await page.getByLabel("Time (optional)", { exact: true }).fill("17:00"); await page.getByRole("button", { name: "Approve" }).click(); await page.getByText(/Approved and on the plan/).waitFor(); ok("approved with a day shows as scheduled", await page.getByText("Scheduled", { exact: true }).isVisible());
  const grab = async (name) => { const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]); return size(d); };
  const jpg = await grab("Download for Instagram"), png = await grab("Large PNG"); ok("Instagram download is 650 by 825", jpg.size === "650x825" && jpg.name.endsWith(".jpg"), jpg.size); ok("large download is three times that", png.size === "1950x2475", png.size);
  const all = []; page.on("download", (d) => all.push(size(d))); await page.getByRole("button", { name: "Every size" }).click(); for (let i = 0; i < 50 && all.length < 3; i++) await page.waitForTimeout(200); ok("every size is its own shape", (await Promise.all(all)).map((a) => a.size).sort().join() === "1950x2475,2160x2160,2160x3840", (await Promise.all(all)).map((a) => a.size).join());
  await page.getByRole("button", { name: "Save to Google Drive" }).click(); await page.getByText("Saved to Google Drive.").waitFor(); await page.getByRole("button", { name: "Save to Google Drive" }).click(); await page.waitForTimeout(1500);
  const drive = await json("/drive.json"), saved = drive.find((f) => f.bytes), month = drive.find((f) => f.id === saved?.parents[0]), year = drive.find((f) => f.id === month?.parents[0]); ok("Drive has it once, in 2027 / 01 January", month?.name === "01 January" && year?.name === "2027" && drive.filter((f) => f.name === saved.name).length === 1 && saved.saves === 2);
  const [asset] = (await call(page, "assets")).body.filter((a) => a.name === "Table photo"); const pulled = await call(page, `assets/${asset.id}`, "PATCH", { ...asset, permission: "no" }); ok("taking permission back pulls the post", pulled.body.pulled?.length === 1); await call(page, `assets/${asset.id}`, "PATCH", { ...asset, permission: "yes" });
  await page.reload({ waitUntil: "networkidle" }); await page.getByRole("button", { name: "Approve" }).click(); await page.getByText(/Approved and on the plan/).waitFor(); await page.getByLabel("Headline", { exact: true }).fill("Changed"); await page.getByText(/makes it a draft again/).waitFor(); await page.getByRole("button", { name: "Save as a draft" }).click(); await page.getByText("Saved.", { exact: true }).waitFor(); ok("changing an approved post makes it a draft", await page.getByText("Draft", { exact: true }).isVisible());
  ok("an old copy can't overwrite a newer one", (await call(page, `posts/${id}`, "PUT", { ...(await page.evaluate(() => ({}))), kind: "design", design: JSON.parse(JSON.stringify({ v: 1, template: "opportunity", format: "portrait", layout: "statement", palette: "sky", background: "plain", text: { title: "x" }, photos: {} })), version: 1 })).status === 409);
  ok("a photo in use can't be deleted", (await call(page, `assets/${asset.id}`, "DELETE")).status === 409); ok("the Studio ran without errors", !page.errors.length, page.errors.join());
}

/* A speaker with cards, each in its own color */
async function speaker(director) {
  const page = await person({ storageState: director }); await page.goto(`${BRIDGE}/marketing/studio/new?template=event`, { waitUntil: "networkidle" });
  for (const [label, text] of [["Headline", "From idea to impact"], ["Small label (optional)", "Upcoming event"], ["Line above the headline (optional)", "Virtual webinar"], ["Speaker (optional)", "Amara Okafor"], ["About the speaker (optional)", "Founder, Example Co."], ["Time (optional)", "5:30 pm Eastern"], ["What to do next (optional)", "Tap the link in bio to sign up"]]) await page.getByLabel(label, { exact: true }).first().fill(text);
  await page.getByLabel("Date", { exact: true }).fill("2027-01-21"); await page.getByRole("button", { name: "Add speaker's photo" }).click(); await upload(page, files.cutout, { source: "Amara", name: "Speaker" });
  await page.getByText("Adjust this look").click(); ok("webinars have one layout", (await page.getByRole("group", { name: "Layout" }).getByRole("button").allInnerTexts()).join() === "Webinar"); await page.getByRole("group", { name: "Background color" }).getByRole("button", { name: "Sky", exact: true }).click();
  const cards = page.getByRole("group", { name: "Card to change" }), color = page.getByRole("group", { name: "Card color", exact: true }), names = await cards.getByRole("button").allInnerTexts(); ok("only the cards on the graphic can be colored", names.join() === "Date,Name,Role", names.join());
  for (const [card, to] of [["Date", "Bright orange"], ["Name", "Bright pink"], ["Role", "Blue"]]) { await cards.getByRole("button", { name: card, exact: true }).click(); await color.getByRole("button", { name: to, exact: true }).click(); }
  await page.getByRole("group", { name: "Card style" }).getByRole("button", { name: "Outline" }).click(); await page.getByRole("group", { name: "Card style" }).getByRole("button", { name: "Filled" }).click(); await page.waitForTimeout(900); await page.shot("speaker"); await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByText("Saved.", { exact: true }).waitFor(); await page.waitForURL(/studio\/c[a-z0-9]+$/); await page.reload({ waitUntil: "networkidle" });
  await cards.getByRole("button", { name: "Name", exact: true }).click(); ok("card colors are saved", (await color.getByRole("button", { name: "Bright pink", exact: true }).getAttribute("aria-pressed")) === "true"); ok("the speaker graphic ran without errors", !page.errors.length, page.errors.join());
}

/* Portraits with see-through backgrounds, our own background, long text, QR poster */
async function pictures(director) {
  const page = await person({ storageState: director }); await page.goto(`${BRIDGE}/marketing/studio/new?template=team-welcome`, { waitUntil: "networkidle" });
  await page.getByLabel("Name", { exact: true }).fill("Amara Okafor"); await page.getByLabel("Role", { exact: true }).fill("Volunteer Director"); await page.getByRole("button", { name: "Add portrait" }).click(); await upload(page, files.cutout, { source: "Amara" });
  const asset = (await call(page, "assets")).body.find((a) => a.name === "cutout"); ok("a see-through background is noticed", asset?.cutout === true); await page.waitForTimeout(700); await page.shot("portrait", false);
  const own = page.getByRole("button", { name: "Use your own picture" }); await own.click(); await upload(page, files.sky, { source: "Us" }); await page.waitForTimeout(600); await page.shot("own-background", false);
  ok("our own background is in use", await page.getByRole("button", { name: "Change your picture" }).isVisible());
  const poster = await person({ storageState: director }); await poster.goto(`${BRIDGE}/marketing/studio/new?template=fundraiser`, { waitUntil: "networkidle" }); await poster.getByLabel("Headline", { exact: true }).fill("Movie night for a computer lab"); await poster.getByLabel("Link for the QR code").fill("https://fundraise.example.test/give/movie"); await poster.getByRole("button", { name: "Poster", exact: true }).click(); await poster.waitForTimeout(500);
  const [pdf] = await Promise.all([poster.waitForEvent("download"), poster.getByRole("button", { name: "Download PDF" }).click()]); const path = join(folder, "poster.pdf"); await pdf.saveAs(path); const text = readFileSync(path).toString("latin1"); ok("the poster is a letter-size PDF", text.startsWith("%PDF") && text.includes("/MediaBox [0 0 612 792]") && /\/Width 2550/.test(text));
  await poster.goto(`${BRIDGE}/marketing/studio/new?template=awareness`, { waitUntil: "networkidle" }); await poster.getByLabel("Headline", { exact: true }).fill("Why do so many students still share one computer with seven other people in their class when they all need to practice?"); await poster.getByLabel("Details (optional)").fill("When a class shares, most students watch instead of practicing. ".repeat(4)); await poster.getByRole("button", { name: "Square" }).click(); await poster.waitForTimeout(700); await poster.shot("long-text", false); ok("long text still fits a square", !(await poster.getByText(/Shorten/).count()));
  ok("pictures ran without errors", !page.errors.length && !poster.errors.length, [...page.errors, ...poster.errors].join());
}

/* Plan the feed */
async function planner(director) {
  const page = await person({ storageState: director }); await page.goto(`${BRIDGE}/marketing/planner`, { waitUntil: "networkidle" });
  const add = async ({ live, title, day, reel }) => {
    await page.getByRole("button", { name: "Add a photo or reel" }).click(); const box = page.getByRole("dialog"); if (live) await box.getByRole("button", { name: "Already on Instagram" }).click(); if (reel) await box.getByRole("button", { name: "Reel", exact: true }).click();
    if (live) await box.locator("input[type=file]").setInputFiles(files.tall); else { await box.getByRole("button", { name: /Pick a/ }).click(); await upload(page, files.tall, { name: `Photo for ${title}` }); }
    await page.getByLabel("Short name").fill(title); if (day) await page.getByLabel(/^Day/).fill(day); await page.getByLabel("Caption (optional)").fill(`${title} caption`); await page.getByRole("button", { name: /Add to the/ }).click(); await page.getByRole("dialog").waitFor({ state: "detached" });
  };
  await add({ live: true, title: "Old post", day: "2026-11-02" }); await add({ title: "Plan A", day: "2027-02-01" }); await add({ title: "Plan B", day: "2027-02-03", reel: true }); await add({ title: "Plan C", day: "2027-02-05" }); await add({ title: "Someday" });
  const tile = (name) => page.getByRole("button", { name: new RegExp(`^${name},`) }), order = () => page.locator("ul.grid-cols-3 > li > button[draggable]").evaluateAll((b) => b.map((x) => x.getAttribute("aria-label").split(",")[0]).filter((n) => /Plan|Old/.test(n)));
  await tile("Plan C").waitFor(); ok("newest is first, like Instagram", (await order()).join() === "Plan C,Plan B,Plan A,Old post", (await order()).join()); ok("a post with no day waits in the tray", await page.getByRole("heading", { name: "No day yet" }).waitFor().then(() => true, () => false)); await page.waitForTimeout(400); await page.shot("planner");
  await tile("Plan A").dragTo(tile("Plan C")); await page.waitForTimeout(1500); ok("dragging trades days", (await order()).join() === "Plan A,Plan C,Plan B,Old post", (await order()).join()); await page.reload({ waitUntil: "networkidle" }); ok("the new order is saved, with the same days", (await order()).join() === "Plan A,Plan C,Plan B,Old post" && /Feb 5/.test(await tile("Plan A").getAttribute("aria-label")));
  await page.getByRole("button", { name: "Move Plan A sooner" }).click(); await page.waitForTimeout(1500); ok("the arrows work without a mouse drag", (await order()).join() === "Plan C,Plan A,Plan B,Old post", (await order()).join());
  await tile("Plan B").click(); const box = page.getByRole("dialog"); await box.getByLabel("Day").fill("2027-02-20"); await box.getByRole("button", { name: "Save the new day" }).click(); await page.waitForTimeout(1200); await box.getByRole("button", { name: "Approve" }).click(); await box.getByText("Scheduled", { exact: true }).waitFor(); await page.shot("post-dialog", false);
  await box.getByRole("button", { name: "I posted it" }).click(); await box.getByLabel(/Link to the post/).fill("https://example.test/nope"); await box.getByRole("button", { name: "Mark as published" }).click(); ok("a link that isn't Instagram is refused", await box.getByText(/Paste the link/).isVisible().catch(() => false) || await box.getByText(/Paste the link/).waitFor().then(() => true)); await box.getByLabel(/Link to the post/).fill("https://www.instagram.com/p/Example123/?x=1"); await box.getByRole("button", { name: "Mark as published" }).click(); await box.waitFor({ state: "detached" });
  await page.waitForTimeout(800); ok("a published post stays put", /Published/.test(await tile("Plan B").getAttribute("aria-label")) && (await tile("Plan B").getAttribute("draggable")) === "false"); ok("the planner ran without errors", !page.errors.length, page.errors.join());
}

/* Every background can be picked on its own, drawn or from a photo */
async function backgrounds(director) {
  const page = await person({ storageState: director }); await page.goto(`${BRIDGE}/marketing/studio/new?template=delivery`, { waitUntil: "networkidle" }); await page.getByLabel("Headline", { exact: true }).fill("The laptops are here");
  const kinds = page.getByRole("group", { name: "Kind of background" }), group = (name) => page.getByRole("group", { name, exact: true }), preview = page.locator("aside canvas"), picture = () => preview.evaluate((c) => c.toDataURL("image/jpeg", 0.4)), seen = new Set();
  await kinds.getByRole("button", { name: "Your photos" }).click(); ok("photo backgrounds ask for a photo first", await page.getByText("Add a photo to use it as the background.").isVisible());
  await kinds.getByRole("button", { name: "Simple and matte" }).click(); const names = (await group("Background").getByRole("button").allInnerTexts()).map((n) => n.trim()); let stuck = 0;
  for (const name of names) { await group("Background").getByRole("button", { name, exact: true }).click(); if ((await group("Background").getByRole("button", { name, exact: true }).getAttribute("aria-pressed")) !== "true") stuck++; await page.waitForTimeout(260); seen.add(await picture()); }
  ok("every background can be picked", names.length === 8 && !stuck, `${names.length} ${stuck}`); await page.shot("backgrounds", false); ok("each one changes the graphic", seen.size === names.length, String(seen.size));
  await page.getByRole("button", { name: "Add photo" }).click(); await upload(page, files.tall, { name: "Tall photo" }); await kinds.getByRole("button", { name: "Your photos" }).click();
  for (const name of ["Photo with a caption", "Photo with a caption card", "Full photo", "Photo down one side"]) { await group("Photo background").getByRole("button", { name, exact: true }).click(); ok(`${name.toLowerCase()} can be the background`, (await group("Photo background").getByRole("button", { name, exact: true }).getAttribute("aria-pressed")) === "true"); }
  await group("Photo background").getByRole("button", { name: "Photo with a caption", exact: true }).click(); const line = page.getByLabel(/^(Headline|Chapter)/).first(), before = await line.inputValue(); ok("a caption says how to color a few words", await page.getByText(/Put stars around a few words/).isVisible()); await line.fill("A full classroom in Kampala"); await page.waitForTimeout(500); const white = await picture(); await line.fill("A full classroom in *Kampala*"); await page.waitForTimeout(500); ok("starred words change color", (await picture()) !== white); await page.shot("caption", false); await line.fill(before);
  await page.waitForTimeout(500); await page.shot("photo-backgrounds", false);
  await kinds.getByRole("button", { name: "Simple and matte" }).click(); await group("Background").getByRole("button", { name: "Hills", exact: true }).click(); ok("a drawn background can replace a full photo", (await group("Background").getByRole("button", { name: "Hills", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.getByRole("button", { name: "Save", exact: true }).click(); await page.waitForURL((u) => !/new/.test(u.pathname)); await page.reload({ waitUntil: "networkidle" }); ok("the background is still there after saving", (await group("Background").getByRole("button", { name: "Hills", exact: true }).getAttribute("aria-pressed")) === "true"); 
  // Three photos make a sun.
  for (const [slot, file] of [["second", files.wide], ["third", files.sky]]) { await page.getByRole("button", { name: `Add ${slot} photo` }).click(); await upload(page, file, { name: `${slot} photo` }); }
  await page.getByText("Adjust this look").click().catch(() => {}); await group("Layout").getByRole("button", { name: "Sun of photos" }).click(); await group("Background color").getByRole("button", { name: "New Year plum", exact: true }).click(); ok("three photos can fan out around a sun", (await group("Layout").getByRole("button", { name: "Sun of photos" }).getAttribute("aria-pressed")) === "true"); await page.waitForTimeout(600); await page.shot("sun", false);
  ok("backgrounds ran without errors", !page.errors.length, page.errors.join());
}

/* Every screen, on a phone and a computer */
async function looks(director) {
  const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
  await Promise.all([[1360, 900, "computer"], [390, 844, "phone"]].map(async ([width, height, where]) => {
    const page = await person({ storageState: director, viewport: { width, height }, isMobile: where === "phone" });
    for (const [name, path] of [["studio", "/marketing/studio"], ["editor", "/marketing/studio/new?template=delivery"], ["planner", "/marketing/planner"]]) {
      await page.goto(BRIDGE + path, { waitUntil: "load" }); await page.waitForTimeout(1500); await page.addScriptTag({ content: axe });
      const found = await page.evaluate(async () => { const wide = document.documentElement.scrollWidth - innerWidth, { violations } = await window.axe.run({ exclude: [["nextjs-portal"]] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }); return [...(wide > 0 ? [`${wide}px too wide`] : []), ...violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" , ")}`)]; });
      ok(`${name} on a ${where}`, !found.length, found.join("; ")); await page.shot(`${name}-${where}`);
    }
  }));
}

const director = await signIn("director@example.test").then(state);
await Promise.all([guard("access", strangers()), guard("studio", studio(director)), guard("speaker", speaker(director)), guard("pictures", pictures(director)), guard("planner", planner(director)), guard("backgrounds", backgrounds(director))]); await guard("looks", looks(director));
await done();
