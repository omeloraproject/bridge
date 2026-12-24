"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronsUpDown, LogOut } from "lucide-react";
import { Button, MobileNavigation, PageShell, cn, textColor, typography, type NavigationItem } from "@omelora/sunrise";
import type { Workspace } from "./navigation";

type Props = { workspaces: Workspace[]; current?: Workspace; title: string; navItems: NavigationItem[]; pathname: string; logoUrl: string; displayName: string; email: string; initials: string; onSignOut: () => void; children: ReactNode };

/** Sunrise's shell for people with a department. The name at the top opens the list of places they can go. */
export function WorkspaceShell({ children, ...p }: Props) {
  return (
    <>
      <PageShell constrain={false} className="bg-background" sidebar={
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-border bg-background md:flex">
          <div className="px-3 pb-2 pt-4"><Switcher {...p} /></div>
          <nav aria-label={p.title} className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pt-2">
            {p.navItems.map((item) => { const on = active(item, p.pathname); return (
              <Link key={item.path} href={item.path} aria-current={on ? "page" : undefined} className={cn("flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left font-medium transition-colors", typography.body, on ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><item.icon className="h-5 w-5 shrink-0" />{item.label}</Link>
            ); })}
          </nav>
          <div className="border-t border-border px-5 py-4"><Account {...p} /></div>
        </aside>
      }>
        <div className="min-h-screen w-full bg-background pb-24 md:pb-0">
          <div className="sticky top-0 z-40 flex h-16 items-center border-b border-border bg-background gap-1 px-3 md:hidden"><div className="min-w-0 flex-1"><Switcher {...p} /></div><AccountMenu {...p} /></div>
          {children}
        </div>
      </PageShell>
      <MobileNavigation pathname={p.pathname} navItems={p.navItems} link={Link} />
    </>
  );
}
const active = (item: NavigationItem, path: string) => path === item.path || (item.aliases ?? []).includes(path) || (!item.exact && path.startsWith(`${item.path}/`));

function Account({ displayName, email, initials, onSignOut }: Pick<Props, "displayName" | "email" | "initials" | "onSignOut">) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-link text-primary-foreground", typography.status)}>{initials}</div>
        <div className="min-w-0 flex-1"><p className={cn("truncate", typography.label, textColor.primary)}>{displayName}</p><p className={cn("truncate", typography.helper, textColor.secondary)}>{email}</p></div>
      </div>
      <Button type="button" variant="ghost" size="sm" className="w-full" onClick={onSignOut}>Sign out<LogOut className="h-4 w-4" /></Button>
    </div>
  );
}

/** A panel that closes when you click away, tab away or press Escape. */
function usePanel() {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  return { open, setOpen, box, button, id };
}

/** Phones have no sidebar, so signing out lives here. */
function AccountMenu(p: Pick<Props, "displayName" | "email" | "initials" | "onSignOut">) {
  const { open, setOpen, box, button, id } = usePanel();
  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" aria-label={`Your account, ${p.displayName}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span aria-hidden="true" className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-link text-primary-foreground", typography.status)}>{p.initials}</span>
      </button>
      <div id={id} hidden={!open} className="absolute right-0 top-full z-50 mt-1 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border bg-background p-4 shadow-lg"><Account {...p} /></div>
    </div>
  );
}

function Switcher({ workspaces, current, title, logoUrl }: Pick<Props, "workspaces" | "current" | "title" | "logoUrl">) {
  const { open, setOpen, box, button, id } = usePanel();
  const list = (items: Workspace[], label: string) => items.length ? (
    <div className="flex flex-col gap-0.5"><p className={cn("px-3 pb-1 pt-2", typography.helper, textColor.secondary)}>{label}</p>
      {items.map((w) => <Link key={w.id} href={w.path} aria-current={w.id === current?.id ? "true" : undefined} onClick={() => setOpen(false)} className={cn("flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-base font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", w.id === current?.id && "bg-muted")}><w.icon className="h-5 w-5 shrink-0" /><span className="flex-1">{w.name}</span>{w.id === current?.id ? <Check className="h-4 w-4" aria-hidden="true" /> : null}</Link>)}
    </div>
  ) : null;
  return (
    <div ref={box} className="relative w-full">
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} aria-label={`${title}. Switch to another part of Bridge`} onClick={() => setOpen(!open)} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
        <span className="min-w-0 flex-1"><span className={cn("block truncate", typography.sectionTitle, textColor.primary)}>{title}</span><span className={cn("block", typography.metadata, textColor.secondary)}>Bridge</span></span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      <div id={id} hidden={!open} className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[80dvh] overflow-y-auto rounded-2xl border border-border bg-background p-2 shadow-lg">
        {list(workspaces.filter((w) => w.team), "Team")}{list(workspaces.filter((w) => !w.team), "You")}
      </div>
    </div>
  );
}
