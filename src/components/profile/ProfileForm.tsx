import { Button, Input, Select } from "@omelora/sunrise";
import type { Profile, ProfileDraft } from "./types";

const GENDERS = ["Female", "Male", "Other"];
const COUNTRIES = ["United States", "Canada", "Nigeria"];

function optionsWithCurrent(options: string[], current: string) {
  return current && !options.includes(current) ? [current, ...options] : options;
}

type ProfileFormProps = {
  profile: Profile;
  draft: ProfileDraft;
  saving: boolean;
  onChange: (field: keyof ProfileDraft, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
};

export function ProfileForm({ profile, draft, saving, onChange, onSave, onCancel }: ProfileFormProps) {
  return (
    <div className="flex flex-col gap-5">
      <Input label="Email" name="email" value={profile.email} disabled />
      <div className="grid grid-cols-2 gap-4"><Input label="First Name" name="firstName" value={profile.firstName} disabled /><Input label="Last Name" name="lastName" value={profile.lastName} disabled /></div>
      <Input label="Discord" name="discord" value={draft.discord} onChange={(event) => onChange("discord", event.target.value)} placeholder="username#1234" />
      <Input label="Birthday" name="birthday" type="date" value={draft.birthday} onChange={(event) => onChange("birthday", event.target.value)} />
      <Select label="Gender" id="gender" value={draft.gender} onChange={(event) => onChange("gender", event.target.value)}><option value="">—</option>{optionsWithCurrent(GENDERS, draft.gender).map((option) => <option key={option} value={option}>{option}</option>)}</Select>
      <div className="grid grid-cols-2 gap-4">
        <Input label="State" name="state" value={draft.state} onChange={(event) => onChange("state", event.target.value)} />
        <Select label="Country" id="country" value={draft.country} onChange={(event) => onChange("country", event.target.value)}><option value="">—</option>{optionsWithCurrent(COUNTRIES, draft.country).map((option) => <option key={option} value={option}>{option}</option>)}</Select>
      </div>
      <div className="flex gap-3 pt-2"><Button type="button" variant="primary" onClick={onSave} disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button><Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button></div>
    </div>
  );
}
