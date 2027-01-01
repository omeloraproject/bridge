import type { ReactNode } from "react";
import { buttonClasses, InstagramIcon, QRCode } from "@omelora/sunrise";

/** Group chats only open in the Instagram app, so phones get a button and computers get a code to scan. */
export function GroupChat({ url, highSchool, children }: { url: string; highSchool: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <InstagramIcon size={52} className="shrink-0" />
        <div><h2 className="text-xl font-semibold tracking-tight">Join the Instagram group chat</h2><p className="mt-1 text-base text-muted-foreground">Connect with leaders of other clubs, share ideas and be the first to hear updates.</p></div>
      </div>
      <div className="hidden [@media(pointer:coarse)]:block"><a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline", size: "lg", className: "w-full" })}>Open in Instagram</a></div>
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-6 text-center [@media(pointer:coarse)]:hidden">
        <QRCode value={url} size={168} label="Code to join the Instagram group chat" />
        <p className="text-base">Scan this code with your phone to join.</p>
        <p className="text-base">Already on your phone? <a className="font-medium text-link underline underline-offset-4" href={url} target="_blank" rel="noopener noreferrer">Join the chat</a>.</p>
      </div>
      {children}
      {highSchool ? <p className="text-base text-muted-foreground">If you&apos;re in high school, please check with your advisor or a parent or guardian before joining.</p> : null}
    </div>
  );
}
