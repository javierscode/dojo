# DTOs

A DTO is a schema for what a frontend and its API send over HTTP: a request, a response or an error response. The rules for writing one hold in every project shape; only where it lives changes.

## Writing a DTO

Each DTO lives in its own file, named `<name>.dto.ts`, or `<name>-error.dto.ts` for an error DTO.

- **Request DTOs** are `Schema.Struct`s of VOs. The backend's controller decodes raw input with one, and the frontend's HTTP adapter builds the request body with one.
- **Response DTOs** are flat structs carrying only the fields their consumers read. A nested object, such as a playlist's `owner`, gets its own DTO, and a response never wraps or spreads another response.
- **Error DTOs** cover every error a client can receive, plus the shared `invalid-request-error.dto.ts` and `internal-error.dto.ts`.

Every field is a JSON value: strings, numbers, booleans, branded VOs over those, nested DTOs, and arrays of them. A date travels as an ISO string VO.

An error DTO is a `Schema.TaggedStruct`, so it is plain JSON in the HTTP body, and its `_tag` tells the errors of an endpoint apart once decoded.

Its `_tag` names the error without a suffix. The backend exception it reports and the frontend exception the HTTP adapter translates it to keep their own names, such as `PlaylistNotFoundException`.

## In a monorepo

A change to a DTO in the API schema package breaks the compilation of both apps in the same commit. Consumers import the package as a namespace, `import * as Api from "@acme/api-schema"` with the project's own scope, so every DTO reads as `Api.<Name>` and stands apart from the domain types.
