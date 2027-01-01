import { NextResponse } from "next/server";
import { createProjectActivity } from "@/lib/airtable/activities";
import { getRecord, snapshotRecords } from "@/lib/airtable/client";
import { refreshActivitiesCache } from "@/lib/activitiesCache";
import { PROJECT_ACTIVITY_TEMPLATES, type ProjectActivityCategory } from "@/lib/activityTemplates";
import { currentDirector, requireAdminDirector } from "@/lib/directorAuth";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const [director, projects, partnerships] = await Promise.all([
      currentDirector({ admin: true }),
      snapshotRecords<Record<string, unknown>>("Projects"),
      snapshotRecords<Record<string, unknown>>("Partnerships", ["Name"]),
    ]);
    if (!director) return NextResponse.json({ error: "Director access required" }, { status: 403 });
    const options = projects
      .filter(project => !project.fields["Action Model"])
      .map(project => ({
        id: project.id,
        name: String(project.fields["Project Name"] || "Project"),
        location: "",
        country: "",
      }));

    const partners = partnerships.map(partner => ({
      id: partner.id,
      name: String(partner.fields["Name"] || "Unnamed partnership"),
    })).sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      centers: options,
      partners,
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
      const value = input[key] ?? (required ? undefined : "");
      if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error(`Please check ${key}.`);
      return value.trim();
    };
    const name = read("name", 200), track = read("track", 30), category = read("category", 50) as ProjectActivityCategory;
    const description = read("description", 5000), instructions = read("instructions", 15000), projectId = read("projectId", 50, false);
    const startDate = read("startDate", 10), endDate = read("endDate", 10, false);
    const source = read("source", 30, false) || (projectId ? "Project" : "Internal");
    const partnerId = read("partnerId", 50, false);
    const location = read("location", 200, false), time = read("time", 100, false);
    const applicationUrl = read("applicationUrl", 2000, false);
    const applicationCredit = input.applicationCredit === true;

    if (!["Project", "Partnership", "Internal"].includes(source)) {
      throw new Error("Choose a valid opportunity source.");
    }

    if (source === "Project" && !projectId) {
      throw new Error("Choose a linked project.");
    }

    if (source === "Partnership" && !partnerId) {
      throw new Error("Choose a linked partnership.");
    }

    if (partnerId) {
      if (!/^rec[a-zA-Z0-9]+$/.test(partnerId)) {
        throw new Error("Choose a valid partnership.");
      }
      const partner = await getRecord<Record<string, unknown>>("Partnerships", partnerId);
      if (!partner) throw new Error("Choose an existing partnership.");
    }

    if (applicationUrl) {
      let url: URL;
      try { url = new URL(applicationUrl); }
      catch { throw new Error("Enter a valid application URL."); }
      if (!["https:", "http:"].includes(url.protocol)) {
        throw new Error("Application links must use HTTP or HTTPS.");
      }
    }

    if (applicationCredit && (source !== "Partnership" || category !== "Service evidence" || !applicationUrl)) {
      throw new Error("Application credit requires a partnership, service evidence, and an application URL.");
    }

    const template = PROJECT_ACTIVITY_TEMPLATES[category];
    if (!template || !["Education", "Fundraising", "Programs"].includes(track)) throw new Error("Choose a valid activity type and track.");
    if ((projectId && !/^rec[a-zA-Z0-9]+$/.test(projectId)) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || (endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate))) throw new Error("Check the project and activity dates.");
    if (projectId) {
      const project = await getRecord<Record<string, unknown>>(
        "Projects", projectId
      );

      if (!project) throw new Error("Choose an existing project.");

      if (project.fields["Action Model"]) {
        throw new Error("Choose a current project.");
      }
    }

    const capacity = input.capacity, hoursValue = input.hoursValue;
    if (!Number.isSafeInteger(capacity) || Number(capacity) < 1 || Number(capacity) > 1000) throw new Error("Capacity must be a whole number between 1 and 1,000.");
    if (typeof hoursValue !== "number" || !Number.isFinite(hoursValue) || hoursValue < 0 || hoursValue > 1000) throw new Error("Check the activity hours value.");
    const activity = await createProjectActivity({
      "Activity Name": name,
      "Opportunity Source": source,
      "Application Credit": applicationCredit,
      ...(partnerId ? { "Linked Partnerships": [partnerId] } : {}),
      ...(applicationUrl ? { "Application URL": applicationUrl } : {}),
      Track: track,
      Type: template.type,
      Category: ["Letters", "Care Kits", "School Kits"].includes(category)
        ? category : "Other",
      "Completion Workflow": category === "Letters"
        ? "Letters" : category === "Service evidence" ? "Service Evidence" : "Photo Proof",
      Description: description,
      ...(location ? { Location: location } : {}),
      Instructions: [
        [time && `Time: ${time}`, location && `Location: ${location}`].filter(Boolean).join("\n"),
        instructions,
        template.guideUrl ? "Project guide: " + template.guideUrl : "",
      ].filter(Boolean).join("\n\n"),
      "Hours Value": hoursValue,
      "Slots Max": capacity as number,
      "Start Date": startDate,
      ...(endDate ? { "End Date": endDate } : {}),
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
