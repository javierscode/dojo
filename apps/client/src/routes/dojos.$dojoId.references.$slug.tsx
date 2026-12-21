import { DojoId, ReferenceSlug } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useReference } from "../application/queries/files/use-reference.query";
import { ReferenceReader } from "../ui/components/dojo/ReferenceReader";

export const Route = createFileRoute("/dojos/$dojoId/references/$slug")({
  component: ReferencePage,
});

function ReferencePage() {
  const { dojoId, slug } = Route.useParams();
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null;
  // A slug that fails to decode names no file in `reference/`, so it is a reference that doesn't
  // exist, and main is never asked.
  const valid = Schema.is(ReferenceSlug)(slug) ? slug : null;
  const { data: reference } = useReference(id, valid);
  if (id === null) return null;
  if (valid === null) return <ReferenceReader dojoId={id} reference={{ kind: "missing" }} />;
  return reference === undefined ? null : <ReferenceReader dojoId={id} reference={reference} />;
}
