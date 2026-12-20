import type { DefaultError } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { CreateDojoInput } from "../../../domain/repositories/dojo.repository";
import { useCreateDojo } from "../../mutations/dojo/use-create-dojo.mutation";

export type CreateDojoFormOptions = {
  onCreated: (dojo: Dojo) => void;
  onFailed: (error: DefaultError) => void;
};

const validator = Schema.toStandardSchemaV1(CreateDojoInput);

export function useCreateDojoForm({ onCreated, onFailed }: CreateDojoFormOptions) {
  const createDojo = useCreateDojo();
  return useForm({
    defaultValues: { topic: "" },
    // onMount too, so Start begins disabled on the empty box.
    validators: { onMount: validator, onChange: validator },
    onSubmit: async ({ value }) => {
      const input = Schema.decodeSync(CreateDojoInput)(value);
      // The failure reaches onFailed; the form itself has nothing more to do with it.
      await createDojo
        .mutateAsync(input, { onSuccess: onCreated, onError: onFailed })
        .catch(() => undefined);
    },
  });
}
