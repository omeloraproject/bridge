import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@omelora/sunrise";
import { ReviewDialog } from "../shared/ReviewDialog";
import { announcement, DISCORD_LIMIT } from "@/lib/opportunities/announcement";
import { SITE_URL } from "@/lib/urls";
import type { ReviewActivity } from "./types";

export function DiscordDialog({ activity, onClose }: { activity: ReviewActivity; onClose: () => void }) {
  const [text, setText] = useState(() => announcement(activity, SITE_URL));
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false), long = text.length > DISCORD_LIMIT;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { return setFailed(true); }
    setCopied(true); setFailed(false);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ReviewDialog
      title="Announcement"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-3 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" onClick={() => void copy()}>
            {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
            {copied ? "Copied" : "Copy announcement"}
          </Button>
        </div>
      }
    >
      <label htmlFor="discord-post" className="mb-2 block text-sm text-muted-foreground">Edit this however you like, then copy it into Discord. Nothing is posted for you.</label>
      <textarea id="discord-post" className="h-64 w-full resize-none rounded-lg border border-input bg-background p-3 font-mono text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring" value={text} onChange={(event) => setText(event.target.value)} aria-describedby="discord-length" />
      <p id="discord-length" role={long || failed ? "alert" : undefined} className={`mt-2 text-sm ${long || failed ? "font-medium text-destructive" : "text-muted-foreground"}`}>{failed ? "We couldn't copy it. Please select the text and copy it yourself." : `${text.length.toLocaleString()} of ${DISCORD_LIMIT.toLocaleString()} characters${long ? ". Discord won't accept a message this long." : ""}`}</p>
    </ReviewDialog>
  );
}
