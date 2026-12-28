/** The browser never needs the session itself, so page scripts cannot read it, and it only travels over HTTPS. */
export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" } as const;
