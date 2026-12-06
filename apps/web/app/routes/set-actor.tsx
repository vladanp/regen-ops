import { redirect } from "react-router";
import { SEED_RESPONDERS } from "@regen-ops/contracts";
import type { Route } from "./+types/set-actor";
import { ACTOR_COOKIE_NAME } from "../context/boundary.server";

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const requestedActor = String(formData.get("actorId") ?? "");
  const returnToRaw = String(formData.get("returnTo") ?? "/");
  const returnTo = returnToRaw.startsWith("/") && !returnToRaw.startsWith("//") ? returnToRaw : "/";

  const valid = SEED_RESPONDERS.find((r) => r.id === requestedActor) ?? SEED_RESPONDERS[0]!;
  return redirect(returnTo, {
    headers: {
      "Set-Cookie": `${ACTOR_COOKIE_NAME}=${encodeURIComponent(valid.id)}; Path=/; SameSite=Lax`
    }
  });
}

export async function loader() {
  return redirect("/");
}
