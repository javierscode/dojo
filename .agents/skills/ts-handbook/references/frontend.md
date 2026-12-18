# Frontend

The rules for a frontend app. The frontend has its own domain, and its HTTP adapter is the only code that reads or writes DTOs. Names in the rules follow one aggregate, `Playlist`.

## Bundle size

The frontend uses Effect to model its domain and to type its API calls and their failures. The client bundle must stay small, and two rules keep Effect's share of it small:

1. **Effect is limited to `Schema` and the API layer.** `Schema` defines entities, VOs and write inputs. The API layer is the ports, the HTTP adapters, the runtime, and the query, mutation and form hooks that run them. States are plain TypeScript. Components import nothing from `effect`, and a page imports only `effect/Schema`, to decode its params.
2. **Client code imports Effect by module path,** as in `import * as Schema from "effect/Schema"`, and never from the `effect` barrel. The rule covers the frontend app and the API schema package. Some bundlers keep far more of the barrel than the code uses. With esbuild, Schema alone measured about 26 kB gzip from its module path and over 100 kB through the barrel.

For a case these rules do not name, such as a `Stream` in a hook or a new Effect module in the client, weigh the kilobytes it adds against what it does, and leave it out when it does not pay for them.

## One request, step by step

A request goes through these layers and back. Each step has its own section below.

1. **Page.** It calls a query hook with VOs it decoded from its params.
2. **Query.** It builds an effect that calls the port, and runs it on the runtime.
3. **Port.** It declares the call in domain types. The runtime binds it to the HTTP adapter, so the query never imports `fetch`.
4. **HTTP adapter.** It sends the request, decodes the answer with its DTO, and returns an entity or fails with a frontend exception.
5. **Page.** It renders the data, or switches on `error._tag`.

## Domain

- **Entities** are `Schema.Class`es in `domain/entities/`, written as in [`backend.md`](backend.md). Their methods are pure and compute what the UI needs, such as `canArchive()`. A business change goes to the server through a mutation, so no method returns an `Effect`.
- **VOs** are written as in [`backend.md`](backend.md). The VOs shared through the API schema package let the frontend validate input with the backend's rules.
- **Exceptions** are `Schema.TaggedError`s in `domain/exceptions/`. There is one per error the page can act on, such as `PlaylistNotFoundException`, which the HTTP adapter builds from `PlaylistNotFoundErrorDto`. `InfrastructureException` covers network failures, timeouts, server errors and bodies that break their DTO.
- **States** model the lifecycle of a UI flow, one per `domain/states/<name>.state.ts`. The file holds a union whose variants carry a `status`, in plain TypeScript, and the pure transitions between the variants. A transition returns the state unchanged when it does not apply, so the same function works as a reducer for `useReducer` or as a context's setter. Each state's `.state.test.ts` tests its transitions.

## Ports

- A port is a `Context.Service` in `domain/repositories/`, named `<Concept>Repository` like any port.
- Its signatures use domain types only. Reads return entities, writes take an entity or an input, and every method fails with frontend exceptions and `InfrastructureException`.
- A write's input is a `Schema.Struct` of VOs, exported from the port's file. The form validates with the same schema.

## HTTP adapter

- `infrastructure/repositories/<agg>/http-<concept>.repository.ts` implements a port over the API and exports one `layer`. Each method sends its request through one private `send`, decodes the answer with its DTO and maps it to the domain.
- `send` owns the transport, with a timeout, the query's abort signal and an exponential retry. Network failures, timeouts and 5xx answers become `InfrastructureException`, and only those are retried, because a 4xx gives the same answer twice.
- An error answer is decoded with the error DTOs its endpoint documents and becomes the matching exception. Any other body becomes `InfrastructureException`, including `InvalidRequest`, which means a bug in the frontend.

## Runtime

- The root route, as the composition root, builds one `ManagedRuntime` from `app.layer.ts` and passes it to `RuntimeProvider`, from `application/contexts/app/runtime.context.ts`, with TanStack's `QueryClientProvider` beside it.
- Hooks run their effects on that runtime with the query's abort signal. A failure reaches TanStack as the exception itself, and `src/tanstack-query.d.ts` types every `error` as the union of the frontend exceptions.

## Queries and mutations

- Each hook has its own file, `application/queries/<agg>/use-<name>.query.ts` or `application/mutations/<agg>/use-<name>.mutation.ts`.
- A query key starts with the aggregate, as in `["playlists", id]`.
- TanStack's own retry is off with `retry: false`. The adapter retries instead, and only when the transport fails.
- A mutation invalidates the keys of the aggregate it changed in `onSuccess`.

## Forms

- Each form has one TanStack Form hook in `application/forms/<agg>/use-<name>.form.ts`. The hook owns the default values, the validation, the submit and the server errors.
- The form validates with the port's input through `Schema.toStandardSchemaV1`. It works on the input's `Encoded` side, where a date is a string, and the submit decodes the values with the same schema before it calls the mutation.
- The form component renders fields, field errors and the submit state from the hook, and holds no logic of its own.

## Client state

- State that a subtree shares goes in a selective context in `application/contexts/<agg>/<name>.context.ts`. The file holds the context, its selector hook and its setter hook, created with `createSelectiveContext`, `createContextSelector` and `createContextSetter`. When the context holds a UI flow, its value is a state from `domain/states/` and its setter applies that state's transitions. The page that owns the subtree mounts the provider.
- Server data lives in TanStack Query and form data in TanStack Form, so a context holds neither.

## Pages

- A page is a route file of the router's file-system routing, in the folder and with the name the router requires. The frontend renders in the client, so server components that fetch data, server actions and route handlers stay out.
- A page reads its params, decodes them with their VOs and passes them to application hooks, and holds no other logic. A param that fails to decode renders as a missing resource.
- A page gets its data only through queries, never through a router loader or prefetch.
- Pages and components may use the router's navigation API, such as `Link` and `useNavigate`. Only pages read params.
- A page's test sits beside it, and the router is configured to skip test files.

## Components

- Each component has its own PascalCase file, with a named function export and an exported `<Name>Props` type.
- Components get their data from props or from application hooks, such as queries, mutations, forms and contexts. They never call a port or the runtime, and they import only types from `domain/`.
- A page or component that shows an error switches on `error._tag`, and one that shows a state switches on `state.status`, with one branch per variant.
- Components compose primitives and leave the primitive files as the shadcn CLI generated them.
