export type SideState = "shown" | "hidden";

export type LayoutState = { sidebar: SideState; chat: SideState };

export const initialLayout: LayoutState = { sidebar: "shown", chat: "shown" };

export const toggleSidebar = (layout: LayoutState): LayoutState => ({
  ...layout,
  sidebar: flip(layout.sidebar),
});

export const toggleChat = (layout: LayoutState): LayoutState => ({
  ...layout,
  chat: flip(layout.chat),
});

function flip(side: SideState): SideState {
  return side === "shown" ? "hidden" : "shown";
}
