"use client";
import React, { useCallback, useMemo, useState } from "react";
import styles from "./SlateEditor.module.scss";

import { createEditor, Descendant, Editor, Element as SlateElement, Transforms, Range, Text, Node } from "slate";
import { Slate, Editable, withReact, useSlate } from "slate-react";
import { HistoryEditor, withHistory } from "slate-history";
import { useFormikContext } from "formik";

type Props = {
  initialValue?: Descendant[];
  onChange?: (json: Descendant[], html: string) => void;
  placeholder?: string;
};

type Align = "left" | "center" | "right";
type ParagraphElement = { type: "paragraph"; align?: Align; children: Descendant[] };
type HeadingOneElement = { type: "heading-one"; align?: Align; children: Descendant[] };
type HeadingTwoElement = { type: "heading-two"; align?: Align; children: Descendant[] };
type HeadingThreeElement = { type: "heading-three"; align?: Align; children: Descendant[] };
type BulletedListElement = { type: "bulleted-list"; align?: Align; children: Descendant[] };
type NumberedListElement = { type: "numbered-list"; align?: Align; children: Descendant[] };
type ListItemElement = { type: "list-item"; align?: Align; children: Descendant[] };
type BlockQuoteElement = { type: "block-quote"; align?: Align; children: Descendant[] };
type CodeBlockElement = { type: "code-block"; children: Descendant[] };
type DividerElement = { type: "divider"; children: Descendant[] };
type LinkElement = { type: "link"; url: string; children: Descendant[] };

type CustomElement =
  | ParagraphElement
  | HeadingOneElement
  | HeadingTwoElement
  | HeadingThreeElement
  | BulletedListElement
  | NumberedListElement
  | ListItemElement
  | BlockQuoteElement
  | CodeBlockElement
  | DividerElement
  | LinkElement;

type CustomText = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; code?: boolean };

declare module "slate" {
  interface CustomTypes {
    Element: CustomElement;
    Text: CustomText;
  }
}

const LIST_TYPES = ["numbered-list", "bulleted-list"] as const;

function isMarkActive(editor: Editor, format: keyof Omit<CustomText, "text">) {
  const marks = Editor.marks(editor) as any;
  return marks ? marks[format] === true : false;
}

function toggleMark(editor: Editor, format: keyof Omit<CustomText, "text">) {
  const isActive = isMarkActive(editor, format);
  if (isActive) Editor.removeMark(editor, format);
  else Editor.addMark(editor, format, true);
}

function isBlockActive(editor: Editor, format: CustomElement["type"]) {
  const [match] = Array.from(
    Editor.nodes(editor, {
      at: editor.selection ?? undefined,
      match: (n: any) => SlateElement.isElement(n) && (n as CustomElement).type === format,
    })
  );
  return !!match;
}

function toggleBlock(editor: Editor, format: CustomElement["type"]) {
  const isActive = isBlockActive(editor, format);
  const isList = (LIST_TYPES as readonly string[]).includes(format);

  Transforms.unwrapNodes(editor, {
    match: (n: any) => SlateElement.isElement(n) && (LIST_TYPES as readonly string[]).includes((n as any).type),
    split: true,
  });

  let newType: any = isActive ? "paragraph" : isList ? "list-item" : format;
  Transforms.setNodes(editor, { type: newType } as any, {
    match: (n: any) => SlateElement.isElement(n) && !(n as any).type?.startsWith("heading"),
  });

  if (!isActive && isList) {
    const block = { type: format, children: [] } as any;
    Transforms.wrapNodes(editor, block);
  }
}

function setAlign(editor: Editor, align: Align) {
  Transforms.setNodes(
    editor,
    { align } as any,
    {
      match: (n: any) =>
        SlateElement.isElement(n) &&
        [
          "paragraph",
          "heading-one",
          "heading-two",
          "heading-three",
          "list-item",
          "bulleted-list",
          "numbered-list",
          "block-quote",
        ].includes((n as any).type),
      split: true,
    }
  );
}

function unwrapLink(editor: Editor) {
  Transforms.unwrapNodes(editor, {
    match: (n: any) => SlateElement.isElement(n) && (n as any).type === "link",
    split: true,
  });
}

function wrapLink(editor: Editor, url: string) {
  if (isLinkActive(editor)) {
    unwrapLink(editor);
  }

  const { selection } = editor;
  const href = normalizeHref(url);

  const link: LinkElement = {
    type: "link",
    url: href,
    children: [],
  } as any;

  if (selection && Range.isCollapsed(selection)) {
    Transforms.insertNodes(editor, { ...link, children: [{ text: href }] } as any);
  } else {
    Transforms.wrapNodes(editor, link, { split: true });
    Transforms.collapse(editor, { edge: "end" });
  }
}

function isLinkActive(editor: Editor) {
  const [link] = Array.from(
    Editor.nodes(editor, {
      match: (n: any) => SlateElement.isElement(n) && (n as any).type === "link",
    })
  );
  return !!link;
}

function normalizeHref(raw: string) {
  const trimmed = raw.trim();
  const hasProtocol = /^(https?:|mailto:|tel:)/i.test(trimmed);
  return hasProtocol ? trimmed : `https://${trimmed}`;
}

function isLikelyUrl(text: string) {
  const t = text.trim();
  if (!t) return false;
  return /^(https?:\/\/|mailto:|tel:|www\.)\S+$/i.test(t);
}

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function serializeToHtml(nodes: Descendant[]): string {
  const serializeNode = (node: Descendant): string => {
    if (Text.isText(node)) {
      let text = escapeHtml(node.text).replace(/\n/g, "<br/>");
      if ((node as CustomText).bold) text = `<strong>${text}</strong>`;
      if ((node as CustomText).italic) text = `<em>${text}</em>`;
      if ((node as CustomText).underline) text = `<u>${text}</u>`;
      if ((node as CustomText).code) text = `<code>${text}</code>`;
      return text;
    }

    const el = node as CustomElement;
    const children = (el.children || []).map(serializeNode).join("");
    const align = (el as any).align ? ` style="text-align:${(el as any).align}"` : "";

    switch (el.type) {
      case "paragraph":
        return `<p${align}>${children}</p>`;
      case "heading-one":
        return `<h1${align}>${children}</h1>`;
      case "heading-two":
        return `<h2${align}>${children}</h2>`;
      case "heading-three":
        return `<h3${align}>${children}</h3>`;
      case "bulleted-list":
        return `<ul${align}>${children}</ul>`;
      case "numbered-list":
        return `<ol${align}>${children}</ol>`;
      case "list-item":
        return `<li>${children}</li>`;
      case "block-quote":
        return `<blockquote${align}>${children}</blockquote>`;
      case "code-block":
        return `<pre><code>${children}</code></pre>`;
      case "divider":
        return `<hr/>`;
      case "link": {
        const url = escapeHtml((el as LinkElement).url);
        return `<a href="${url}" rel="noopener noreferrer nofollow" target="_blank">${children}</a>`;
      }
      default:
        return children;
    }
  };

  return nodes.map(serializeNode).join("");
}

function Element(props: any) {
  const { attributes, children, element } = props;
  const style = (element as any).align ? { textAlign: (element as any).align } : undefined;
  switch (element.type) {
    case "heading-one":
      return (
        <h1 {...attributes} style={style}>
          {children}
        </h1>
      );
    case "heading-two":
      return (
        <h2 {...attributes} style={style}>
          {children}
        </h2>
      );
    case "heading-three":
      return (
        <h3 {...attributes} style={style}>
          {children}
        </h3>
      );
    case "bulleted-list":
      return (
        <ul {...attributes} style={style}>
          {children}
        </ul>
      );
    case "numbered-list":
      return (
        <ol {...attributes} style={style}>
          {children}
        </ol>
      );
    case "list-item":
      return <li {...attributes}>{children}</li>;
    case "block-quote":
      return (
        <blockquote {...attributes} style={style}>
          {children}
        </blockquote>
      );
    case "code-block":
      return (
        <pre {...attributes}>
          <code>{children}</code>
        </pre>
      );
    case "divider":
      return (
        <div {...attributes} contentEditable={false}>
          <hr />
          {children}
        </div>
      );
    case "link":
      return (
        <a {...attributes} href={element.url} rel="noopener noreferrer nofollow" target="_blank">
          {children}
        </a>
      );
    default:
      return (
        <p {...attributes} style={style}>
          {children}
        </p>
      );
  }
}

function Leaf({ attributes, children, leaf }: any) {
  if (leaf.bold) children = <strong>{children}</strong>;
  if (leaf.italic) children = <em>{children}</em>;
  if (leaf.underline) children = <u>{children}</u>;
  if (leaf.code) children = <code>{children}</code>;
  return <span {...attributes}>{children}</span>;
}

function Toolbar() {
  const editor = useSlate();

  const Btn = ({ label, title, onMouseDown, active }: { label: React.ReactNode; title?: string; onMouseDown: (e: React.MouseEvent) => void; active?: boolean }) => (
    <button
      type="button"
      className={styles.btn}
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown(e);
      }}
      data-active={active ? "true" : "false"}
      aria-pressed={active ? "true" : "false"}
    >
      {label}
    </button>
  );

  return (
    <div className={styles.toolbar}>
      <Btn title="Bold" label={<b>B</b>} active={isMarkActive(editor, "bold")} onMouseDown={() => toggleMark(editor, "bold")} />
      <Btn title="Italic" label={<i>I</i>} active={isMarkActive(editor, "italic")} onMouseDown={() => toggleMark(editor, "italic")} />
      <Btn title="Underline" label={<u>U</u>} active={isMarkActive(editor, "underline")} onMouseDown={() => toggleMark(editor, "underline")} />

      <span className={styles.divider} />

      <Btn title="Blockquote" label="Blockquote" onMouseDown={() => toggleBlock(editor, "block-quote")} />
      <Btn title="Code Block" label={"</>"} onMouseDown={() => toggleBlock(editor, "code-block")} />

      <span className={styles.divider} />

      <Btn title="H1" label="H1" onMouseDown={() => Transforms.setNodes(editor, { type: "heading-one" } as any)} />
      <Btn title="H2" label="H2" onMouseDown={() => Transforms.setNodes(editor, { type: "heading-two" } as any)} />
      <Btn title="H3" label="H3" onMouseDown={() => Transforms.setNodes(editor, { type: "heading-three" } as any)} />
      <Btn title="Paragraph" label="¶" onMouseDown={() => Transforms.setNodes(editor, { type: "paragraph" } as any)} />

      <span className={styles.divider} />

      <Btn title="Bulleted List" label="• List" onMouseDown={() => toggleBlock(editor, "bulleted-list")} />
      <Btn title="Numbered List" label="1. List" onMouseDown={() => toggleBlock(editor, "numbered-list")} />

      <span className={styles.divider} />

      <Btn
        title="Add or Edit Link"
        label="🔗"
        onMouseDown={() => {
          const input = window.prompt("Enter URL", "https://");
          if (input == null) return;
          const raw = input.trim();
          if (!raw) return;
          wrapLink(editor, raw);
        }}
      />
      <Btn title="Remove Link" label="Unlink" onMouseDown={() => unwrapLink(editor)} />

      <span className={styles.divider} />
      <Btn title="Align Left" label="⟸" onMouseDown={() => setAlign(editor, "left")} />
      <Btn title="Align Center" label="≡" onMouseDown={() => setAlign(editor, "center")} />
      <Btn title="Align Right" label="⟹" onMouseDown={() => setAlign(editor, "right")} />

      <span className={styles.divider} />
      <Btn title="Undo" label="↶" onMouseDown={() => HistoryEditor.undo(editor as any)} />
      <Btn title="Redo" label="↷" onMouseDown={() => HistoryEditor.redo(editor as any)} />
    </div>
  );
}

export default function SlateEditor({ initialValue, onChange, placeholder = "Write your post - headings, lists, links" }: Props) {
  const withLinks = useCallback((ed: Editor) => {
    const { isInline, insertData } = ed as any;
    (ed as any).isInline = (element: any) => (element.type === "link" ? true : isInline(element));
    (ed as any).insertData = (data: DataTransfer) => {
      const text = data.getData("text/plain");
      if (text && isLikelyUrl(text)) {
        const href = normalizeHref(text);
        wrapLink(ed, href);
        return;
      }
      insertData(data);
    };
    return ed;
  }, []);

  const formik = useFormikContext<any>();

  const editor = useMemo(() => withLinks(withHistory(withReact(createEditor() as Editor))), [withLinks]);

  const initialSlateValue = useMemo<Descendant[]>(
    () => initialValue || ([{ type: "paragraph", children: [{ text: "" }] }] as unknown as Descendant[]),
    [initialValue]
  );

  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      const isMod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (isMod && key === "b") {
        event.preventDefault();
        toggleMark(editor, "bold");
      } else if (isMod && key === "i") {
        event.preventDefault();
        toggleMark(editor, "italic");
      } else if (isMod && key === "u") {
        event.preventDefault();
        toggleMark(editor, "underline");
      } else if (isMod && key === "k") {
        event.preventDefault();
        const input = window.prompt("Enter URL", "https://");
        if (input) wrapLink(editor, input);
      } else if (isMod && key === "e") {
        event.preventDefault();
        toggleMark(editor, "code");
      } else if (isMod && key === "z") {
        event.preventDefault();
        HistoryEditor.undo(editor as any);
      } else if (isMod && key === "y") {
        event.preventDefault();
        HistoryEditor.redo(editor as any);
      } else if (event.shiftKey && event.key === "Enter") {
        event.preventDefault();
        editor.insertText("\n");
      }
    },
    [editor]
  );

  const onChangeInternal = useCallback(
    (v: Descendant[]) => {
      const html = serializeToHtml(v);
      const plain = v.map((n) => Node.string(n as any)).join("\n");
      setCharCount(plain.length);
      setWordCount(plain.trim() ? plain.trim().split(/\s+/).length : 0);
      onChange?.(v, html);
      try {
        formik.setFieldValue?.("content_json", v);
        formik.setFieldValue?.("content_html", html);
      } catch {}
    },
    [onChange, formik]
  );

  return (
    <div className={styles.wrapper}>
      <Slate editor={editor as any} initialValue={initialSlateValue} onChange={onChangeInternal}>
        <Toolbar />
        <Editable
          className={styles.editorSurface}
          renderElement={(props: any) => <Element {...props} />}
          renderLeaf={(props: any) => <Leaf {...props} />}
          placeholder={placeholder}
          spellCheck
          autoFocus={false}
          onKeyDown={handleKeyDown}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text/plain");
            if (text && isLikelyUrl(text)) {
              e.preventDefault();
              wrapLink(editor as unknown as Editor, text);
            }
          }}
        />
      </Slate>

      <div className={styles.counter}>
        {wordCount} words{charCount ? ` • ${charCount} characters` : ""}
      </div>
    </div>
  );
}
