/**
 * Edge middleware: serve the SPA shell with HTTP 404 for unknown paths.
 * Known routes and static assets pass through unchanged.
 */
import { KNOWN_SEO_PATHS } from "./src/config/seoKnownPaths.js";

const STATIC_EXT_RE =
  /\.(?:pdf|xml|txt|json|svg|ico|png|jpe?g|webp|avif|gif|css|js|mjs|woff2?|mp4|webm|tex|webmanifest|map)$/i;

export const config = {
  matcher: ["/((?!api/|assets/|Images/|favicons/|videos/).*)"],
};

export default async function middleware(request) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/contact" || pathname === "/contact/") {
    return Response.redirect(new URL("/services#inquiry", url.origin), 308);
  }

  if (pathname !== "/" && pathname.endsWith("/")) {
    url.pathname = pathname.replace(/\/+$/, "") || "/";
    return Response.redirect(url, 308);
  }

  if (STATIC_EXT_RE.test(pathname) || KNOWN_SEO_PATHS.has(pathname)) {
    return;
  }

  let shell = await fetch(new URL("/404.html", url.origin));
  if (!shell.ok) {
    shell = await fetch(new URL("/index.html", url.origin));
  }
  const headers = new Headers(shell.headers);
  headers.set("x-portfolio-not-found", "1");
  headers.set("x-robots-tag", "noindex, follow");
  headers.set("cache-control", "no-store");

  return new Response(shell.body, {
    status: 404,
    statusText: "Not Found",
    headers,
  });
}
