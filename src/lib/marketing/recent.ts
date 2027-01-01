import { byDate, type Post } from "./domain";

/** Colors, layouts, backgrounds and photo treatments in the three latest planned posts, so the next one looks different from them. */
export const recentLooks = (posts: Post[]) => [...new Set(posts.filter((p) => p.design && p.plannedOn).sort((a, b) => byDate(b, a)).slice(0, 3).flatMap((p) => [p.design!.palette.split("/")[0], p.design!.layout, p.design!.background, ...(p.design!.tone ? [p.design!.tone] : [])]))];
