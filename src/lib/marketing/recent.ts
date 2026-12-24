import { byDate, type Post } from "./domain";

/** Colors in the three latest planned posts, so new ones don't look the same. */
export const recentColors = (posts: Post[]) => [...new Set(posts.filter((p) => p.design && p.plannedOn).sort((a, b) => byDate(b, a)).slice(0, 3).map((p) => p.design!.palette))];
