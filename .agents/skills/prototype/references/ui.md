# UI prototype

A UI prototype shows several variants of one piece of UI, one at a time and at full size. A switcher changes between them.

## Where it goes

Build the variants into the **real page**, with its real header, data and density. On an empty page the user cannot see how a variant fits with what surrounds it. Keep the page's data fetching, params and auth, and change only the piece in question with `?variant=<name>`. When the piece does not exist yet, build it into the page that would hold it.

Add a route only when no existing page could hold the piece. Follow the project's routing convention and put `prototype` in the path.

## The variants

Build 3 variants, or as many as the user asks for up to 5. Before you write code, list each variant with its name and its direction:

- **Name the variant after its direction**, as in "Quiet", "Dense" or "Editorial". Never use "A", "B", "C" or "Option 1".
- **Make the variants differ in structure.** Change the layout, the order of the information, the main action or the way the user interacts. Two variants that differ only in colour or copy count as one, so replace one of them.
- **Use the project's components and tokens**, with realistic content.

Variants may share small components. Each variant has its own layout.

When two variants end up alike while you build them, cut one and tell the user.

## The switcher

The switcher is a small bar fixed at the bottom centre of the screen. Move it to the top when a variant uses the bottom. Style it differently from the variants, so the user does not judge it as part of the design.

- It has one button per variant, labelled with the variant's name. The current one is marked.
- A click switches with no transition, remounts the variant and updates `?variant=` through the project's router. A reload or a shared link then opens the same variant.
- The number keys also switch, except while the focus is in a field.

## The handover

Give the user the URL and a table of the variants:

| Variant | Direction | Wins when | Costs |
| --- | --- | --- | --- |
| Quiet | Borders instead of shadows, one action in view | People use the page all day | New users may miss the action |
| Dense | A table with inline actions | People compare many rows | Hard to use on a phone |

State what each variant costs as well as when it wins, and name no favourite.

Users often answer with a mix, such as "the header from Quiet with the table from Dense". Build the mix as one more variant, so the user can try it before deciding.
