import type { DefaultError } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import type { Connection } from "../../../domain/entities/connection.entity";
import { SaveApiKeyInput } from "../../../domain/repositories/connection.repository";
import { useSaveApiKey } from "../../mutations/connection/use-save-api-key.mutation";

export type ApiKeyFormOptions = {
  onSaved: (connection: Connection) => void;
  onFailed: (error: DefaultError) => void;
};

const validator = Schema.toStandardSchemaV1(SaveApiKeyInput);

export function useApiKeyForm({ onSaved, onFailed }: ApiKeyFormOptions) {
  const saveApiKey = useSaveApiKey();
  return useForm({
    defaultValues: { key: "" },
    // onMount too, so Check key starts disabled on the empty field.
    validators: { onMount: validator, onChange: validator },
    onSubmit: async ({ value }) => {
      const input = Schema.decodeSync(SaveApiKeyInput)(value);
      // The failure reaches onFailed; the form itself has nothing more to do with it.
      await saveApiKey
        .mutateAsync(input, { onSuccess: onSaved, onError: onFailed })
        .catch(() => undefined);
    },
  });
}
