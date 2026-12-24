import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { clean, departmentAt, firstHome, PERMISSIONS, permissionsFor, roleDefaults } from "../src/lib/team/permissions.ts";

test("directors keep the access they had", () => {
  assert.deepEqual(permissionsFor({ role: "Executive Director" }), [...PERMISSIONS]);
  assert.deepEqual(permissionsFor({ role: "Track Director" }), ["volunteers", "volunteers.manage"]); assert.deepEqual(permissionsFor({ role: "Chapter Director" }), ["volunteers"]);
});
test("a title alone gives nothing", () => { for (const role of ["Volunteer", "Marketing Director", "Team Leader", "executive director", "", null, undefined]) assert.deepEqual(permissionsFor({ role }), []); });
test("a saved choice replaces the role's usual access", () => {
  assert.deepEqual(permissionsFor({ role: "Marketing Director", saved: ["marketing"] }), ["marketing"]); assert.deepEqual(permissionsFor({ role: "Track Director", saved: [] }), []);
  assert.deepEqual(permissionsFor({ role: "Chapter Director", saved: ["volunteers", "marketing"] }), ["marketing", "volunteers"]);
});
test("the Executive Director can't be locked out", () => assert.deepEqual(permissionsFor({ role: "Executive Director", saved: [] }), [...PERMISSIONS]));
test("the club admin list means fundraising and nothing else", () => { assert.deepEqual(permissionsFor({ role: "Volunteer", listed: true }), ["fundraising"]); assert.deepEqual(permissionsFor({ role: null, saved: ["marketing"], listed: true }), ["marketing", "fundraising"]); });
test("unknown permissions are dropped", () => { assert.deepEqual(clean(["admin", "marketing", "marketing", 5, null]), ["marketing"]); assert.deepEqual(clean(["volunteers.manage"]), []); });
test("pages know their department", () => {
  assert.equal(departmentAt("/marketing/planner"), "marketing"); assert.equal(departmentAt("/team/projects"), "projects"); assert.equal(departmentAt("/team/access"), "overview"); assert.equal(departmentAt("/volunteers"), "volunteers");
  for (const own of ["/activities", "/profile", "/clubs", "/teammates", "/marketing-old"]) assert.equal(departmentAt(own), null);
});
test("people land in a department they have", () => { assert.equal(firstHome(["marketing"]), "/marketing/studio"); assert.equal(firstHome([]), null); assert.deepEqual(roleDefaults(null), []); });

/** Hiding a link isn't protection, so the code itself is checked: nothing on the team side may ship without a guard. */
test("every team page, route and action checks permission itself", () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
  const guard = /requirePermission\(|requireExecutive\(|requireMarketing\(|asMarketing\(|requireStaff\(|requireAdminDirector\(|allowed\("/, bare: string[] = [];
  for (const root of ["src/app/team", "src/app/marketing", "src/app/admin", "src/app/api/marketing", "src/app/api/admin"]) for (const f of files(root)) if (/\/(page\.tsx|route\.ts|actions\.ts)$/.test(f)) {
    const s = readFileSync(f, "utf8"); // A route may hand off to another one, which is checked by itself.
    if (!guard.test(s) && !/^export \{ GET \} from "\.\.\/[\w/]+\/route"/.test(s) && !/^import \{ redirect \}[\s\S]{0,140}redirect\(/.test(s)) bare.push(f);
  }
  assert.deepEqual(bare, []);
  for (const page of ["(leader)/review-hours", "(leader)/review-activities", "(leader)/review-applications", "(leader)/roundup", "create-activity", "volunteers", "insights"]) assert.match(readFileSync(`src/app/${page}/layout.tsx`, "utf8"), guard, page);
  // Every exported action, not only the first one in the file.
  for (const f of ["src/app/team/access/actions.ts", "src/app/admin/clubs/actions.ts"]) for (const body of readFileSync(f, "utf8").split("export async function ").slice(1)) assert.match(body, guard, `${f}: ${body.slice(0, 30)}`);
});
