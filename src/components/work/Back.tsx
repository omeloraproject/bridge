import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Up one page. */
export const Back = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="-mb-4 inline-flex min-h-10 w-fit items-center gap-1.5 text-base font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden="true" />{children}</Link>;
