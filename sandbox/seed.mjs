// Made-up people and clubs. The two project IDs match production, because the apps know them.
import { BOX } from "./ports.mjs";
const photo = (id, url) => [{ id, url, filename: "photo.jpg", type: "image/jpeg", thumbnails: { large: { url }, full: { url } } }];
const PHOTOS = process.env.SANDBOX_PHOTOS ?? `${BOX}/photos`;
export const LAB = "recK4yJnH8E1buTX6";
export const GIFTS = "reclFURktqDPhrNWS";

export const seed = {
  People: {
    recDirector000001: { "First Name": "Dana", "Last Name": "Director", Email: "director@example.test", "Latest Role": ["Executive Director"], Status: "Active" },
    recTrackDirector1: { "First Name": "Tara", "Last Name": "Track", Email: "track@example.test", "Latest Role": ["Track Director"], Status: "Active" },
    recChapterDirect1: { "First Name": "Chris", "Last Name": "Chapter", Email: "chapter@example.test", "Latest Role": ["Chapter Director"], Status: "Active" },
    recMarketing00001: { "First Name": "Mara", "Last Name": "Marketing", Email: "mara@example.test", "Latest Role": ["Marketing Director"], Status: "Active" },
    recVolunteer00001: { "First Name": "Vic", "Last Name": "Volunteer", Email: "volunteer@example.test", "Latest Role": ["Volunteer"], Status: "Active" },
    recHelper00000001: { "First Name": "Amara", "Last Name": "Okafor", Email: "helper1@example.test", Status: "Active" },
    recHelper00000002: { "First Name": "Jonah", "Last Name": "Reyes", Email: "helper2@example.test", Status: "Active" },
    recHelper00000003: { "First Name": "Priya", "Last Name": "Shah", Email: "helper3@example.test", Status: "Active" },
    recHelper00000004: { "First Name": "Sofia", "Last Name": "Marin", Email: "helper4@example.test", Status: "Active" },
    recHelper00000005: { "First Name": "Theo", "Last Name": "Lang", Email: "helper5@example.test", Status: "Active" },
    recHelper00000006: { "First Name": "Mina", "Last Name": "Cho", Email: "helper6@example.test", Status: "Active" },
    recHelper00000007: { "First Name": "Eli", "Last Name": "Brooks", Email: "helper7@example.test", Status: "Active" },
    recHelper00000008: { "First Name": "Zuri", "Last Name": "Adeyemi", Email: "helper8@example.test", Status: "Active" },
  },
  Activities: {
    recActivity000001: { "Activity Name": "Write a science lesson", Type: "Virtual", Location: "Remote", Category: "Education", Status: "Active", "Hours Value": 2, "Opportunity Source": "Internal", "Linked Projects": [LAB] },
    recActivity000002: { "Activity Name": "Record books for young readers", Type: "Virtual", Location: "Remote", Category: "Literacy", Status: "Active", "Hours Value": 1, "Opportunity Source": "Internal", "Linked Projects": [LAB] },
    recActivity000003: { "Activity Name": "Pack school supplies", Type: "In Person", Location: "Houston, TX", Category: "Service", Status: "Active", "Hours Value": 3, "Opportunity Source": "Internal", "Linked Projects": [LAB] },
    recActivity000004: { "Activity Name": "Write letters to students", Type: "Submission", Location: "Virtual", Category: "Letters", Status: "Active", "Hours Value": 1, "End Date": "2099-12-31", "Opportunity Source": "Project", "Linked Partnerships": ["recPartner0000001"], "Linked Projects": [LAB], Description: "Write letters of encouragement for students at our partner center." },
    recActivity000005: { "Activity Name": "Translate lessons into Nepali", Type: "Participation", Location: "Virtual", Category: "Translation", Status: "Active", "Opportunity Source": "Partnership", "Linked Partnerships": ["recPartner0000004"], Languages: ["Nepali - NE"], "Application URL": "https://example.test/apply", Description: "Translate free lessons from English into Nepali. The partner manages applications, selection and training." },
    recActivity000006: { "Activity Name": "Letters that were due last year", Type: "Submission", Location: "Virtual", Category: "Letters", Status: "Active", "Hours Value": 1, "End Date": "2025-12-20", "Opportunity Source": "Internal" },
  },
  "Sign Ups": {
    recSignUp00000001: { "Linked Person": ["recHelper00000003"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000002: { "Linked Person": ["recHelper00000004"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000003: { "Linked Person": ["recHelper00000005"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000004: { "Linked Person": ["recHelper00000006"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000005: { "Linked Person": ["recHelper00000007"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000006: { "Linked Person": ["recHelper00000008"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000007: { "Linked Person": ["recHelper00000001"], "Linked Activity": ["recActivity000001"], Status: "Claimed" },
    recSignUp00000008: { "Linked Person": ["recHelper00000005"], "Linked Activity": ["recActivity000002"], Status: "Claimed" },
    recSignUp00000009: { "Linked Person": ["recHelper00000006"], "Linked Activity": ["recActivity000002"], Status: "Claimed" },
    recSignUp00000010: { "Linked Person": ["recHelper00000007"], "Linked Activity": ["recActivity000002"], Status: "Claimed" },
    recSignUp00000011: { "Linked Person": ["recHelper00000007"], "Linked Activity": ["recActivity000003"], Status: "Claimed" },
    recSignUp00000012: { "Linked Person": ["recHelper00000008"], "Linked Activity": ["recActivity000003"], Status: "Claimed" },
    recSignUp00000013: { "Linked Person": ["recHelper00000001"], "Linked Activity": ["recActivity000003"], Status: "Claimed" },
    recSignUp00000014: { "Linked Person": ["recHelper00000002"], "Linked Activity": ["recActivity000003"], Status: "Claimed" },
    recSignUp00000015: { "Linked Person": ["recHelper00000003"], "Linked Activity": ["recActivity000003"], Status: "Claimed" },
  },
  "People History": {}, Claims: {},
  Hours: {
    recHours000000001: { "Linked Person": ["recVolunteer00001"], "First Name": ["Vic"], "Last Name": ["Volunteer"], "Linked Activity": ["recActivity000003"], "Credit Type": "Volunteer Work", "Activity Details": "Packed 40 bags of school supplies", Hours: 3, "Requested Hours": 3, "Started Date": "2026-12-12", "Completed Date": "2026-12-12", "Submitted Date": "2026-12-13", Status: "Submitted" },
    recHours000000002: { "Linked Person": ["recVolunteer00001"], "First Name": ["Vic"], "Last Name": ["Volunteer"], "Linked Activity": ["recActivity000001"], "Credit Type": "Volunteer Work", "Activity Details": "Wrote a lesson on plants", Hours: 2, "Requested Hours": 2, "Started Date": "2026-12-01", "Completed Date": "2026-12-01", "Submitted Date": "2026-12-02", "Reviewed Date": "2026-12-03", Status: "Approved" },
  },
  Applications: {
    recApplication001: { "First Name": "Nia", "Last Name": "Newcomer", Email: "nia@example.test", Track: ["Education"], Status: "Submitted", Role: "Volunteer", School: "Maple College", State: "Ohio", Country: "United States", Languages: ["English"], "Interest Statement": "I tutor on weekends and want to write lessons.", "Application Date": "2026-12-18" },
  }, Submissions: {}, Chapters: {},
  Partnerships: {
    recPartner0000001: { Name: "Divine Wounds Orphanage", Location: "Nsukka, Enugu, Nigeria", Status: ["Active"], Description: "An after-school learning center." },
    recPartner0000003: { Name: "Meddraphil Love Support Foundation", Location: "Kampala, Uganda", Status: ["Active"] },
    recPartner0000004: { Name: "Open Lessons Foundation", Status: ["Active"], "Partnership Type": ["Volunteer Partner"], Description: "Free lessons online." },
    recPartner0000002: { Name: "Al Musa Charity Foundation", Location: "Budaka, Uganda", Status: ["Active"] },
  },
  Projects: {
    [LAB]: { "Project Name": "Build a computer lab in Nigeria", "Card title": "Build a computer lab in Nigeria", Slug: "computer-lab", Status: "Active", "Group Chat URL": "https://ig.me/j/SandboxOnly/", "Linked Center": ["recPartner0000001"], "Fundraising Goal": 20000, "Club Target": 100, "Campaign Start": "2026-12-15", "Campaign End": "2027-02-28", "Registration Open": true, Summary: "Students at this learning center share 30 computers. We're building them a lab of their own.", "Project Summary": "The center needs 250 computers and has 30. Clubs are raising $20,000 to help close the gap.", Thumbnail: photo("attLab00000000001", `${PHOTOS}/nigeria.jpg`) },
    recProjectHoliday: { "Project Name": "Holiday support for Wasima's Orphans", Slug: "holiday-support", Status: "Active", "Linked Center": ["recPartner0000002"], Summary: "Help Wasima's center in Uganda get the supplies its students need for class.", Thumbnail: photo("attHoliday0000001", `${PHOTOS}/how-support.jpg`) },
    rec7DT2ErkNy30Ekf: { "Project Name": "School supplies for Emmanuel's Orphans", Status: "Completed", "Linked Center": ["recPartner0000003"], Summary: "Help Emmanuel's center in Uganda get the supplies its students need for class.", "Impact Report": "280", Thumbnail: photo("attEmmanuel000001", `${PHOTOS}/mlsf.jpg`) },
    rectGEGtmhox34xT4: { "Project Name": "School supplies for Martina's Students", Status: "Completed", "Linked Center": ["recPartner0000001"], "Project Summary": "480 books, 200 care items, 100 school supplies, $800+", "Impact Report": "192", Thumbnail: photo("attSupply00000001", `${PHOTOS}/how-mobilize.jpg`) },
    recST5oEjd6o9GOwv: { "Project Name": "Care supplies for 100 Bronx kids", Status: "Completed", "Project Summary": "$300 in care supplies packed into 100 kits, and the remaining boxes delivered.", Thumbnail: photo("attCare0000000001", `${PHOTOS}/how-equip.jpg`) },
    [GIFTS]: { "Project Name": "Christmas gifts for Martina's Orphans", Slug: "martina-gifts", Status: "Completed", "Linked Center": ["recPartner0000001"], "Fundraising Goal": 1500, "Campaign Start": "2026-11-01", "Campaign End": "2026-12-14", Summary: "Clubs raised money for Christmas gifts for the children in Nsukka.", Thumbnail: photo("attGifts000000001", `${PHOTOS}/uganda.jpg`) },
  },
  Teams: {
    recTeamReturning1: { "Team Name": "Riverside Key Club", Status: "Approved", Location: "Columbus, OH", City: "Columbus", State: "OH", "Organization Type": "School Club", "Reported Raised": 340 },
    recTeamInvited001: { "Team Name": "Lakeside Circle K", Status: "Approved", City: "Ann Arbor", State: "MI", "Organization Type": "University Organization" },
    recTeamTaken00001: { "Team Name": "Hillcrest UNICEF Club", Status: "Approved", City: "Austin", State: "TX" },
  },
  Captains: {
    recCaptainReturn1: { Name: "Riley Return", Email: "riley@example.test", "Identity Key": "email:riley@example.test" },
    recCaptainTaken01: { Name: "Taylor Taken", Email: "taylor@example.test" },
  },
  "Teams History": {
    recHistoryReturn1: { Key: JSON.stringify([GIFTS, "recTeamReturning1"]), Team: ["recTeamReturning1"], Project: [GIFTS], Stage: "Registered", "Registered Date": "2026-11-05", "Reported Cents": 34000, "Goal Cents": 30000, "Fundraiser Idea": "Bake sale", "Fundraiser Type": "offline" },
  },
  "Captains History": {
    recTermReturn0001: { Key: "phase1", Captain: ["recCaptainReturn1"], Team: ["recTeamReturning1"], Participation: ["recHistoryReturn1"], "Start Date": "2026-11-05", "Access Status": "approved" },
    recTermTaken00001: { Key: "phase1-b", Captain: ["recCaptainTaken01"], Team: ["recTeamTaken00001"], "Start Date": "2026-11-05", "Access Status": "approved" },
  },
  "Team Fundraisers": {
    recFundReturn0001: { Name: "Riverside Key Club", Slug: "riverside-key-club", "Givebutter Code": "PHASE1", "Givebutter Campaign ID": "9001", "Linked Team": ["recTeamReturning1"], "Linked Project": [GIFTS], "Teams History": ["recHistoryReturn1"], "Fundraising Goal": 300 },
  },
  Donations: {
    recDonationPhase1: { Value: 120, Status: "Verified", "Donor Name": "Pat Parent", "Donation Date": "2026-11-20T15:00:00.000Z", "Linked Project": [GIFTS], "Linked Team Project": ["recFundReturn0001"], "Givebutter Transaction ID": "phase1-1" },
  },
  Recruitments: {
    recInviteLakeside: { Project: [LAB], Team: ["recTeamInvited001"], "Club Name": "Lakeside Circle K", "Club Location": "Ann Arbor, MI", "Recruitment Status": "Contacted", "Liaison Term": ["recLiaisonTerm001"] },
    recInviteTaken001: { Project: [LAB], Team: ["recTeamTaken00001"], "Club Name": "Hillcrest UNICEF Club", "Recruitment Status": "Contacted" },
  },
  Liaisons: { recLiaison0000001: { Name: "Lee Liaison", Email: "liaison@example.test" } },
  "Liaisons History": { recLiaisonTerm001: { Liaison: ["recLiaison0000001"], Division: "Michigan" } },
  Advisors: { recAdvisor0000001: { Name: "Avery Advisor", Email: "advisor@example.test" } },
  "Advisors History": { recAdvisorTerm001: { Advisor: ["recAdvisor0000001"], Team: ["recTeamReturning1"], "Start Date": "2026-11-05", Verification: "Approved" } },
  "Group Chats": {}, "Team Chats": {},
};
