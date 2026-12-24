import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { accessOf } from "./access";
import type { Permission } from "./permissions";

/* Hiding a link isn't protection. Every page, route and action on the team side calls one of these. */

const signedIn = cache(async () => (await auth())?.user?.email?.trim().toLowerCase() || null);

/** For routes and actions: the person's email if they have the permission, or null. */
export async function allowed(permission: Permission): Promise<string | null> {
  const email = await signedIn();
  return email && (await accessOf(email)).has(permission) ? email : null;
}
/** For pages. Without the permission it looks the same as a page that doesn't exist. */
export async function requirePermission(permission: Permission, returnTo: string): Promise<string> {
  if (!(await signedIn())) redirect(`/signin?callbackUrl=${encodeURIComponent(returnTo)}`);
  return (await allowed(permission)) ?? notFound();
}
/** Only the Executive Director decides who can see what. */
export async function requireExecutive(): Promise<string> {
  const email = await signedIn(); if (!email) redirect("/signin?callbackUrl=%2Fteam%2Faccess");
  return (await accessOf(email)).executive ? email : notFound();
}
