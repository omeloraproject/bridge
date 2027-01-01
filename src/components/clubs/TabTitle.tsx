/** The tab above already names the page, so its title is only read aloud by screen readers. */
export const TabTitle = ({ children }: { children: string }) => <h1 className="sr-only">{children}</h1>;
