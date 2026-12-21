import { Node } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeViewWrapper, type ReactNodeViewProps, ReactNodeViewRenderer } from "@tiptap/react";
import type { PassageSegment } from "../../../domain/value-objects/message.vo";
import { PassageToken } from "./PassageToken";

export type PassageNodeProps = ReactNodeViewProps;

/** The composer's view of a passage node: its token. */
export function PassageNode({ node }: PassageNodeProps) {
  return (
    <NodeViewWrapper as="span">
      <PassageToken passage={passageOfNode(node)} />
    </NodeViewWrapper>
  );
}

/**
 * A passage in the composer, which the cursor steps over and ⌫ removes whole. `id` names the
 * pending passage it came from, null once restored from an unsent message.
 */
export const Passage = Node.create({
  name: "passage",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { id: { default: null }, text: { default: "" }, source: { default: null } };
  },
  renderHTML({ node }) {
    return ["span", { "data-passage": "" }, String(node.attrs.text)];
  },
  renderText({ node }) {
    return String(node.attrs.text);
  },
  addNodeView() {
    return ReactNodeViewRenderer(PassageNode, { as: "span" });
  },
  addKeyboardShortcuts() {
    return {
      // The browser would leave a non-editable token to the editor, so ⌫ removes it here.
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        const before = selection.$from.nodeBefore;
        if (!selection.empty || before?.type.name !== this.name) return false;
        return editor.commands.deleteRange({
          from: selection.from - before.nodeSize,
          to: selection.from,
        });
      },
    };
  },
});

/** The passage a composer's passage node holds. */
export function passageOfNode(node: ProseMirrorNode): PassageSegment {
  return { _tag: "Passage", text: node.attrs.text, source: node.attrs.source };
}
