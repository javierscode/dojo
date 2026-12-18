---
name: ts-handbook
description: House rules for TypeScript apps on Effect and React, covering file layout, naming and tests. Use when writing or reviewing backend, frontend, DTO or test code.
---

# TS handbook

The house rules for TypeScript apps. An **app** is either a backend on Effect or a frontend on React that renders in the client and calls its API through Effect. Where the project's own `AGENTS.md` or `CLAUDE.md` says otherwise, follow the project.

## Stack

This table is the only list of the stack, and a library outside it is added with the user, never improvised. The project's `package.json` holds the exact versions.

| Library | Major | App | Role |
|---|---|---|---|
| Effect | 4 | both | Backend: services, layers, typed errors and validation through `Schema`. Frontend: `Schema` and the API layer only, to keep the client bundle small, as [`frontend.md`](references/frontend.md) explains. |
| Vitest, `@effect/vitest` | 5, 4 | both | Test runner and `it.effect`. |
| React | 19 | frontend | UI. |
| TanStack Query | 5 | frontend | Server state. |
| TanStack Form | 1 | frontend | Forms, validated with the port's input schema through Standard Schema. |
| `react-selective-context` | 1 | frontend | State a subtree shares. |
| Tailwind CSS | 4 | frontend | Styling. |
| happy-dom, Testing Library | 21, 16 | frontend | Page tests without a browser. |

Before writing Effect code, read `node_modules/effect/AGENTS.md`. Use an Effect API only when its declaration in `node_modules/effect/dist/` carries `@stability stable`, and pin Effect's minor version.

The project chooses the HTTP framework and the database, and only `infrastructure/` and the composition root import them. It also chooses the frontend's router among Next.js, TanStack Router and React Router, and [`frontend.md`](references/frontend.md) says what imports it.

## Project shapes

- **One app**: a backend alone, or a frontend alone against an API it does not own. A frontend whose backend lives in another repository counts as this shape, even when you wrote that backend.
- **Monorepo**: one workspace per app in `apps/`, named as the project chooses, joined by two packages. `packages/api-schema`, the **API schema package**, holds the value objects, or VOs, and data transfer objects, or DTOs, both apps share. `packages/ui` holds the primitives.

Each app follows the same layers and folders whatever the shape. The shape decides only where the DTOs and the primitives live.

## Layers

Each app has these layers, and imports point inward:

| Layer | Holds | Imports |
|---|---|---|
| `domain` | entities, VOs, ports, exceptions, domain services; the frontend adds states | the API schema package's VOs |
| `application` | backend: use cases. Frontend: queries, mutations, forms, contexts | `domain`, the API schema package's VOs |
| `infrastructure` | adapters in both directions: controllers, routes, repository adapters, fakes, composition | everything |
| `ui`, frontend only | components and primitives in `ui/`, pages in the router's folder | `application`, primitives, the router, and types only from `domain`, except the VOs a page decodes its params with |

The composition root sits outside the layers and may import any of them. It is a backend's `main.ts`, and a frontend's root route, the router's top layout file.

## Folder map

Folders go by role first, then by aggregate, written `<agg>`. The domain's role folders are flat. Each line names the role suffix its folder holds:

```
backend: src/
  domain/
    entities/              .entity.ts
    value-objects/         .vo.ts, with base VOs in shared/
    repositories/          .repository.ts, the ports
    exceptions/            .exception.ts
    services/              .service.ts
  application/
    use-cases/<agg>/       .use-case.ts
    exceptions/<agg>/      .exception.ts
  infrastructure/
    controllers/<agg>/     .controller.ts
    routes/                .routes.ts
    repositories/<agg>/    .repository.ts, the adapters and the fake, and .repository.conformance.ts
    app.layer.ts
  main.ts

frontend: src/
  domain/                  as in the backend, plus:
    states/                .state.ts
  application/
    queries/<agg>/         .query.ts
    mutations/<agg>/       .mutation.ts
    forms/<agg>/           .form.ts
    contexts/<agg>/        .context.ts, and contexts/app/runtime.context.ts
  infrastructure/
    repositories/<agg>/    .repository.ts, the HTTP adapter and the fake, and .repository.conformance.ts
    app.layer.ts
  ui/
    components/<agg>/      PascalCase .tsx
    components/shared/     PascalCase .tsx
    primitives/            shadcn files and utils.ts
  app/ or routes/          the pages, named as the router requires
  tanstack-query.d.ts
```

- A test and a mother sit beside the file they cover.
- Without an API schema package, DTOs sit beside the controllers or the HTTP adapter that use them, and the backend's two shared error DTOs, `InvalidRequest` and `InternalError`, go in `infrastructure/controllers/shared/`.
- In a monorepo, each app keeps this layout in its own folder in `apps/`, and the frontend drops `ui/primitives/`. `packages/api-schema/src/` holds `value-objects/` with their bases in `shared/`, `dtos/<agg>/`, `dtos/shared/` for those two error DTOs, and an `index.ts` that exports all of it. A VO moves there from the backend the first time the frontend needs it.

## Roles

A file name is the kebab-case name of the one concept it holds, then its role suffix: `playlist-name.vo.ts` holds `PlaylistName`. The suffixes in the folder map, plus `.dto.ts`, `.mother.ts`, `.test.ts` and `.test.tsx`, are the whole list, and the references say what each role holds. A file that defines a schema exports the schema and its type under one name. In every file, private helpers sit below the export and are named for what they do.

Entry files keep their conventional names: a backend's `main.ts`, an app's `app.layer.ts`, a package's `index.ts`, and the files a frontend's router requires.

A type that serves one concept lives in that concept's file: a use case's request type, a service's result type. A file that fits no role is either such a type or a new role, and a new role is added to the folder map with the user, never improvised.

Three families keep their own names:

- **React components** are PascalCase: `PlaylistCard.tsx`, `PlaylistCard.test.tsx`.
- **Pages** take the names their router requires, such as `page.tsx` or `playlists.$id.tsx`.
- **shadcn primitives** keep the names the shadcn CLI generates, so `shadcn add` can still update them.

## Where to read next

- Before writing or reviewing code in a backend app, read [`references/backend.md`](references/backend.md).
- Before writing or reviewing code in a frontend app, and before tracing a request from it to its API, read [`references/frontend.md`](references/frontend.md).
- Before adding or changing a DTO or a VO both apps share, read [`references/dtos.md`](references/dtos.md).
- Before writing or reviewing a test, mother, fake or conformance suite, read [`references/testing.md`](references/testing.md).
