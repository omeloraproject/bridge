/** Where everything in the sandbox runs. SANDBOX_OFFSET moves it all, so two copies can run side by side. */
const offset = Number(process.env.SANDBOX_OFFSET ?? 0), at = (port) => `http://localhost:${port + offset}`;
export const PORTS = { bridge: 3000 + offset, fundraise: 3100 + offset, site: 3200 + offset, web: 4010 + offset, db: 54329 + offset / 1000 };
export const BRIDGE = at(3000), FUNDRAISE = at(3100), SITE = at(3200), BOX = at(4010);
