import { DojoTopic } from "@dojo/api-schema";
import type { DefaultError } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { CreateDojoInput } from "../../../domain/repositories/dojo.repository";
import { useCreateDojo } from "../../mutations/dojo/use-create-dojo.mutation";

export type CreateDojoFormOptions = {
  /** The model and effort the new Dojo starts with, read when the form submits. */
  choice: Pick<CreateDojoInput, "model" | "effort">;
  onCreated: (dojo: Dojo) => void;
  onFailed: (error: DefaultError) => void;
};

const TopicInput = Schema.Struct({ topic: DojoTopic });
const validator = Schema.toStandardSchemaV1(TopicInput);

export function useCreateDojoForm({ choice, onCreated, onFailed }: CreateDojoFormOptions) {
  const createDojo = useCreateDojo();
  return useForm({
    defaultValues: { topic: "" },
    // onMount too, so Start begins disabled on the empty box.
    validators: { onMount: validator, onChange: validator },
    onSubmit: async ({ value }) => {
      const { topic } = Schema.decodeSync(TopicInput)(value);
      // The failure reaches onFailed; the form itself has nothing more to do with it.
      await createDojo
        .mutateAsync({ topic, ...choice }, { onSuccess: onCreated, onError: onFailed })
        .catch(() => undefined);
    },
  });
}
