// components/RichEditor.tsx
"use client";
import React, { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Heading from "@tiptap/extension-heading";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import HardBreak from "@tiptap/extension-hard-break";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import { Extension } from "@tiptap/core";
// Removed lowlight-based highlighting to fix build export error
import styles from "./RichEditor.module.scss";
  
type Props = {
  initialJSON?: any;
  onChange?: (json: any, html: string) => void;
  maxChars?: number;
};

const HEADING_LEVELS = [1, 2, 3] as const;


const Shortcuts = Extension.create({
  name: "shortcuts",
  addKeyboardShortcuts() {
    return {
      "Mod-b": () => this.editor.chain().focus().toggleBold().run(),
      "Mod-i": () => this.editor.chain().focus().toggleItalic().run(),
      "Mod-u": () => this.editor.chain().focus().toggleUnderline().run(),
      "Mod-e": () => this.editor.chain().focus().toggleCode().run(),
      "Mod-k": () => {
        const previous = this.editor.getAttributes("link").href as string | undefined;
        const input = window.prompt("Enter URL", previous ?? "");
        if (input === null) return true;
        const raw = input.trim();
        if (!raw) return true;
        const hasProtocol = /^(https?:|mailto:|tel:)/i.test(raw);
        const href = hasProtocol ? raw : `https://${raw}`;
        this.editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
        return true;
      },
      "Shift-Enter": () => this.editor.chain().focus().setHardBreak().run(),
    } as const;
  },
});

export default function RichEditor({ initialJSON, onChange, maxChars = 0 }: Props) {
  const editor = useEditor({
    extensions: [
      // Re-enable default codeBlock by using StarterKit without lowlight
      StarterKit.configure({ heading: false }),
      Heading.configure({ levels: [...HEADING_LEVELS] }),
      Underline,
      Link.configure({
        openOnClick: true,
        autolink: true,
        linkOnPaste: true,
        protocols: ["http", "https", "mailto", "tel"],
        HTMLAttributes: { class: "tiptap-link", rel: "noopener noreferrer nofollow" },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "Write your post - use headings, lists, links" }),
      CharacterCount.configure({ limit: maxChars || null }),
      // No CodeBlockLowlight: default code block without syntax highlighting
      HardBreak,
      HorizontalRule,
      Shortcuts,
    ],
    editorProps: { attributes: { class: styles.editorSurface } },
    content: initialJSON || { type: "doc", content: [{ type: "paragraph" }] },
    onUpdate({ editor }) {
      onChange?.(editor.getJSON(), editor.getHTML());
    },
  });

  // Force toolbar to re-render when selection or transactions change
  const [, forceUpdate] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const rerender = () => forceUpdate((x) => x + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
    };
  }, [editor]);

  if (!editor) return null;

  const Btn = ({
    active,
    onClick,
    label,
    title,
    disabled,
  }: {
    active?: boolean;
    onClick: () => void;
    label: React.ReactNode;
    title?: string;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      className={styles.btn}
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        if (!disabled) onClick();
      }}
      disabled={disabled}
      aria-pressed={active ? "true" : "false"}
      data-active={active ? "true" : "false"}
    >
      {label}
    </button>
  );

  const applyHeadingOnCurrentLine = (level: 1 | 2 | 3) => {
    if (!editor) return;
    const { from } = editor.state.selection;
    editor
      .chain()
      .focus()
      .setTextSelection({ from, to: from })
      .toggleHeading({ level })
      .run();
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.toolbar}>
        <Btn title="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} label={<b>B</b>} />
        <Btn title="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} label={<i>I</i>} />
        <Btn title="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} label={<u>U</u>} />

        <span className={styles.divider} />

        {HEADING_LEVELS.map((lvl) => (
          <Btn key={lvl} title={`H${lvl}`} active={editor.isActive("heading", { level: lvl })} onClick={() => applyHeadingOnCurrentLine(lvl)} label={`H${lvl}`} />
        ))}

        <span className={styles.divider} />

        <Btn title="Bullet List" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} label="• List" />
        <Btn title="Ordered List" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} label="1. List" />
        <Btn title="Blockquote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} label="❝" />
        <Btn title="Code Block" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()} label={"</>"} />

        <span className={styles.divider} />

        <Btn title="Align Left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()} label="⟸" />
        <Btn title="Align Center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()} label="≡" />
        <Btn title="Align Right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()} label="⟹" />

        <span className={styles.divider} />

        <Btn
          title="Add or Edit Link"
          onClick={() => {
            const previous = editor.getAttributes("link").href as string | undefined;
            const input = window.prompt("Enter URL", previous ?? "");
            if (input === null) return;
            const raw = input.trim();
            if (!raw) return;
            const hasProtocol = /^(https?:|mailto:|tel:)/i.test(raw);
            const href = hasProtocol ? raw : `https://${raw}`;
            editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
          }}
          label="🔗"
        />
        <Btn title="Remove Link" onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()} label="Unlink" />

        <span className={styles.divider} />

        <Btn title="Undo" onClick={() => editor.chain().focus().undo().run()} label="↶" />
        <Btn title="Redo" onClick={() => editor.chain().focus().redo().run()} label="↷" />
      </div>

      <EditorContent editor={editor} />

      <div className={styles.counter}>
        {(() => {
          const text = editor.getText();
          const count = text.trim() ? text.trim().split(/\s+/).length : 0;
          return `${count} words`;
        })()}
        {maxChars ? ` • ${editor.storage.characterCount.characters()}/${maxChars} characters` : ""}
      </div>
    </div>
  );
}
