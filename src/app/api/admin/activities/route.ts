import { NextResponse } from "next/server";
import { createProjectActivity } from "@/lib/airtable/activities";
import { asStringArray, getRecord, listAllRecords } from "@/lib/airtable/client";
import { refreshActivitiesCache } from "@/lib/activitiesCache";
import { PROJECT_ACTIVITY_TEMPLATES, type ProjectActivityCategory } from "@/lib/activityTemplates";
import { requireAdminDirector } from "@/lib/directorAuth";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!await requireAdminDirector()) {
    return NextResponse.json(
      { error: "Director access required" }, { status: 403 }
    );
  }

  try {
    const [partners, projects] = await Promise.all([
      listAllRecords<Record<string, unknown>>("tblq49ch2857Y1mGv"),
      listAllRecords<Record<string, unknown>>("tbl8zopFSkXIzDKpQ"),
    ]);

    const accepted = new Map(
      partners
        .filter(r => asStringArray(r.fields.Status).includes("Accepted"))
        .map(r => [r.id, r.fields])
    );

    const options = projects.flatMap(project => {
      const centers = asStringArray(project.fields["Linked Center"])
        .map(id => accepted.get(id))
        .filter(Boolean);

      if (!centers.length) return [];

      return [{
        id: project.id,
        name: String(project.fields["Project Name"] || "Project"),
        location: centers.map(c => String(c?.Name || "")).join(", "),
        country: "",
      }];
    });

    return NextResponse.json({
      centers: options,
      categories: Object.keys(PROJECT_ACTIVITY_TEMPLATES),
    });
  } catch (error) {
    console.error("[activity-projects]", error);
    return NextResponse.json(
      { error: "Unable to load eligible projects." }, { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  const director = await requireAdminDirector();
  if (!director) return NextResponse.json({ error: "Director access required" }, { status: 403 });
  try {
    const input = await request.json() as Record<string, unknown>;
    const read = (key: string, max: number, required = true) => {
      const value = input[key];
      if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error(`Check ${key}.`);
      return value.trim();
    };
    const name = read("name", 200), track = read("track", 30), category = read("category", 50) as ProjectActivityCategory;
    const description = read("description", 5000), instructions = read("instructions", 15000), projectId = read("projectId", 50, false);
    const startDate = read("startDate", 10), endDate = read("endDate", 10);
    const template = PROJECT_ACTIVITY_TEMPLATES[category];
    if (!template || !["Education", "Fundraising", "Programs"].includes(track)) throw new Error("Choose a valid activity type and track.");
    if ((projectId && !/^rec[a-zA-Z0-9]+$/.test(projectId)) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) throw new Error("Check the project and activity dates.");
    if (projectId) {
      const project = await getRecord<Record<string, unknown>>(
        "tbl8zopFSkXIzDKpQ", projectId
      );

      if (!project) throw new Error("Choose an existing project.");

      const partnerIds = asStringArray(project.fields["Linked Center"]);
      const partners = await Promise.all(
        partnerIds.map(id =>
          getRecord<Record<string, unknown>>("tblq49ch2857Y1mGv", id)
        )
      );

      if (!partners.some(p =>
        p && asStringArray(p.fields.Status).includes("Accepted")
      )) {
        throw new Error("Choose a project linked to an accepted partner.");
      }

    }
    const capacity = input.capacity, hoursValue = input.hoursValue;
    if (!Number.isSafeInteger(capacity) || Number(capacity) < 1 || Number(capacity) > 1000) throw new Error("Capacity must be a whole number between 1 and 1,000.");
    if (typeof hoursValue !== "number" || !Number.isFinite(hoursValue) || hoursValue < 0 || hoursValue > 1000) throw new Error("Check the activity hours value.");
    const activity = await createProjectActivity({
      "Activity Name": name,
      Track: track,
      Type: template.type,
      Category: ["Letters", "Care Kits", "School Kits"].includes(category)
        ? category : "Other",
      "Completion Workflow": category === "Letters"
        ? "Letters" : "Photo proof",
      Description: description,
      Instructions: [
        instructions,
        template.guideUrl ? "Project guide: " + template.guideUrl : "",
      ].filter(Boolean).join("\\n\\n"),
      "Hours Value": hoursValue,
      "Slots Max": capacity as number,
      "Start Date": startDate,
      "End Date": endDate,
      Status: "Submitted",
      ...(projectId ? { "Linked Projects": [projectId] } : {}),
    });

    try {
      await refreshActivitiesCache();
    } catch (error) {
      console.error("[activity-cache-refresh]", error);
    }

    return NextResponse.json({ activity }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create the activity." }, { status: 422 });
  }
}
