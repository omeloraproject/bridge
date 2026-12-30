import type { ReactNode } from "react";
import { buttonClasses, InstagramIcon, QRCode } from "@omelora/sunrise";

/** Group chats only open in the Instagram app, so phones get a button and computers get a code to scan. */
export function GroupChat({ url, highSchool, children }: { url: string; highSchool: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <InstagramIcon size={52} className="shrink-0" />
        <div><h2 className="text-xl font-semibold tracking-tight">Join the Instagram group chat</h2><p className="mt-1 text-base text-muted-foreground">It&apos;s for leaders of clubs raising money with us. Swap ideas and hear news first.</p></div>
      </div>
      <div className="hidden [@media(pointer:coarse)]:block"><a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline", size: "lg", className: "w-full" })}>Open in Instagram</a></div>
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-6 text-center [@media(pointer:coarse)]:hidden">
        <QRCode value={url} size={168} label="Code to join the Instagram group chat" />
        <p className="text-base">Scan this with your phone&apos;s camera to join.</p>
        <p className="text-base">On your phone already? <a className="font-medium text-link underline underline-offset-4" href={url} target="_blank" rel="noopener noreferrer">Tap here to join</a>.</p>
      </div>
      {children}
      {highSchool ? <p className="text-base text-muted-foreground">In high school? Check with your advisor or a parent before you join.</p> : null}
    </div>
  );
}
