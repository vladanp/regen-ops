import {
  Form,
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useSubmit
} from "react-router";
import { Alert, AppShell, Button, HiddenField, Select } from "@regen-ops/design-system";
import type { Route } from "./+types/root";
import { boundaryContext, boundaryMiddleware } from "./context/boundary.server";
import "./app.css";

export const middleware: Route.MiddlewareFunction[] = [boundaryMiddleware];

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous"
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
  }
];

export async function loader({ context }: Route.LoaderArgs) {
  const { grainContext } = context.get(boundaryContext);
  return {
    actor: grainContext.actor,
    responders: grainContext.responders
  };
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const location = useLocation();
  const submit = useSubmit();
  const { actor, responders } = loaderData;

  const navItems = [
    {
      to: "/",
      label: "Directory",
      active: location.pathname === "/" || location.pathname.startsWith("/incidents/")
    },
    { to: "/insights", label: "Insights", active: location.pathname === "/insights" },
    {
      to: "/design-system",
      label: "Design System",
      active: location.pathname === "/design-system"
    },
    { to: "/provenance", label: "Provenance", active: location.pathname === "/provenance" }
  ];

  const returnTo = `${location.pathname}${location.search}`;

  return (
    <AppShell
      brandName="regen-ops"
      navItems={navItems}
      renderLink={(item, className) => (
        <Link to={item.to} className={className}>
          {item.label}
        </Link>
      )}
      rightSlot={
        <Form method="post" action="/set-actor" className="flex items-center gap-2">
          <HiddenField name="returnTo" value={returnTo} />
          <Select
            label="Active responder"
            hideLabel
            name="actorId"
            value={actor.id}
            onChange={(e) => {
              const form = e.currentTarget.form;
              if (form) submit(form);
            }}
            data-testid="actor-switcher"
            options={responders.map((r) => ({
              value: r.id,
              label: `${r.name} (${r.role})`
            }))}
            className="h-8 w-48 text-xs"
          />
          <noscript>
            <Button type="submit" size="sm" variant="secondary">
              Switch
            </Button>
          </noscript>
        </Form>
      }
    >
      <Outlet />
    </AppShell>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Unexpected operational error";
  let detail = "An unhandled error occurred inside the route shell.";

  if (isRouteErrorResponse(error)) {
    title = `${error.status} ${error.statusText}`;
    detail = typeof error.data === "string" ? error.data : detail;
  } else if (error instanceof Error) {
    detail = error.message;
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 space-y-4">
      <h1 className="text-xl font-semibold text-ink-primary">{title}</h1>
      <Alert variant="danger" title={title}>
        {detail}
      </Alert>
      <Button asChild variant="secondary">
        <Link to="/">Back to Directory</Link>
      </Button>
    </main>
  );
}
