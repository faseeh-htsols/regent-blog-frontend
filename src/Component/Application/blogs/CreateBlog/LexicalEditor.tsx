"use client";
import React, { useCallback, useEffect, useMemo, useState, useContext, StrictMode } from "react";
import styles from "./LexicalEditor.module.scss";

// Lexical core & react
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import type { InitialConfigType } from "@lexical/react/LexicalComposer";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { AutoLinkPlugin, createLinkMatcherWithRegExp, type LinkMatcher } from "@lexical/react/LexicalAutoLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";

import type { EditorState } from "lexical";
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  FORMAT_TEXT_COMMAND,
  FORMAT_ELEMENT_COMMAND,
  UNDO_COMMAND,
  REDO_COMMAND,
} from "lexical";

// Nodes / Commands
import { HeadingNode, QuoteNode } from "@lexical/rich-text";
import { $createHeadingNode, $createQuoteNode } from "@lexical/rich-text";
import {
  ListItemNode,
  ListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
} from "@lexical/list";
import { LinkNode, TOGGLE_LINK_COMMAND, AutoLinkNode } from "@lexical/link";
import { CodeNode, $createCodeNode } from "@lexical/code";

// HTML serialization helpers
import { $generateHtmlFromNodes, $generateNodesFromDOM } from "@lexical/html";
import { $setBlocksType } from "@lexical/selection";
import { FormikContext, type FormikContextType } from "formik";

type Props = {
  initialHTML?: string;
  onChange?: (json: any, html: string) => void;
  placeholder?: string;
};

const HEADING_LEVELS = [1, 2, 3] as const;

function Toolbar() {
  const [editor] = useLexicalComposerContext();
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }: { editorState: EditorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          setIsBold(selection.hasFormat("bold"));
          setIsItalic(selection.hasFormat("italic"));
          setIsUnderline(selection.hasFormat("underline"));
        }
      });
    });
  }, [editor]);

  const Btn = ({
    label,
    title,
    onClick,
    active,
  }: {
    label: React.ReactNode;
    title?: string;
    onClick: () => void;
    active?: boolean;
  }) => (
    <button
      type="button"
      className={styles.btn}
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      data-active={active ? "true" : "false"}
      aria-pressed={active ? "true" : "false"}
    >
      {label}
    </button>
  );

  return (
    <div className={styles.toolbar}>
      <Btn
        title="Bold"
        label={<b>B</b>}
        active={isBold}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")}
      />
      <Btn
        title="Italic"
        label={<i>I</i>}
        active={isItalic}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")}
      />
      <Btn
        title="Underline"
        label={<u>U</u>}
        active={isUnderline}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline")}
      />

      <span className={styles.divider} />

      {HEADING_LEVELS.map((lvl) => (
        <Btn
          key={lvl}
          title={`H${lvl}`}
          label={`H${lvl}`}
          onClick={() =>
            editor.update(() => {
              const selection = $getSelection();
              if ($isRangeSelection(selection)) {
                $setBlocksType(selection, () => $createHeadingNode(`h${lvl}` as any));
              }
            })
          }
        />
      ))}

      <Btn
        title="Paragraph"
        label="¶"
        onClick={() =>
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createParagraphNode());
            }
          })
        }
      />

      <span className={styles.divider} />

      <Btn
        title="Blockquote"
        label="Blockquote"
        onClick={() =>
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createQuoteNode());
            }
          })
        }
      />
      <Btn
        title="Code Block"
        label={"</>"}
        onClick={() =>
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createCodeNode());
            }
          })
        }
      />

      <span className={styles.divider} />

      <Btn title="Align Left" label="Left" onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "left")} />
      <Btn title="Align Center" label="Center" onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "center")} />
      <Btn title="Align Right" label="Right" onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "right")} />

      <span className={styles.divider} />

      <Btn title="Undo" label="Undo" onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)} />
      <Btn title="Redo" label="Redo" onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)} />

      <Btn
        title="Bullet List"
        label="• List"
        onClick={() => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)}
      />
      <Btn
        title="Ordered List"
        label="1. List"
        onClick={() => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)}
      />

      <span className={styles.divider} />

      <Btn
        title="Add or Edit Link"
        label="🔗"
        onClick={() => {
          const input = window.prompt("Enter URL", "https://");
          if (input == null) return;
          const raw = input.trim();
          if (!raw) return;
          const hasProtocol = /^(https?:|mailto:|tel:)/i.test(raw);
          const href = hasProtocol ? raw : `https://${raw}`;
          editor.dispatchCommand(TOGGLE_LINK_COMMAND, href);
        }}
      />
      <Btn
        title="Remove Link"
        label="Unlink"
        onClick={() => editor.dispatchCommand(TOGGLE_LINK_COMMAND, null)}
      />
    </div>
  );
}

function Keybindings({ onLinkPrompt }: { onLinkPrompt: (editor: any) => void }) {
  const [editor] = useLexicalComposerContext();

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod) {
        const key = e.key.toLowerCase();
        if (key === "b") {
          e.preventDefault();
          editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold");
          return;
        }
        if (key === "i") {
          e.preventDefault();
          editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic");
          return;
        }
        if (key === "u") {
          e.preventDefault();
          editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline");
          return;
        }
        if (key === "e") {
          e.preventDefault();
          editor.dispatchCommand(FORMAT_TEXT_COMMAND, "code");
          return;
        }
        if (key === "k") {
          e.preventDefault();
          onLinkPrompt(editor);
          return;
        }
        if (key === "z") {
          e.preventDefault();
          editor.dispatchCommand(UNDO_COMMAND, undefined);
          return;
        }
        if (key === "y" || (e.shiftKey && key === "z")) {
          e.preventDefault();
          editor.dispatchCommand(REDO_COMMAND, undefined);
          return;
        }
        // Add shortcuts for headings
        if (key === "1" && e.altKey) {
          e.preventDefault();
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createHeadingNode("h1"));
            }
          });
          return;
        }
        if (key === "2" && e.altKey) {
          e.preventDefault();
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createHeadingNode("h2"));
            }
          });
          return;
        }
        if (key === "3" && e.altKey) {
          e.preventDefault();
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createHeadingNode("h3"));
            }
          });
          return;
        }
      }
      if (e.shiftKey && e.key === "Enter") {
        e.preventDefault();
        // Insert a soft line break
        editor.update(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) {
            selection.insertText("\n");
          }
        });
      }
    },
    [editor, onLinkPrompt]
  );

  useEffect(() => {
    const el = editor.getRootElement();
    if (!el) return;
    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, [editor, onKeyDown]);

  return null;
}

function InitialHTML({ html }: { html?: string }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    if (!html) return;
    editor.update(() => {
      const parser = new DOMParser();
      const dom = parser.parseFromString(html, "text/html");
      const nodes = $generateNodesFromDOM(editor, dom);
      const root = $getRoot();
      root.clear();
      nodes.forEach((n: any) => root.append(n));
      if (!root.getFirstChild()) {
        root.append($createParagraphNode());
      }
    });
  }, [editor, html]);
  return null;
}

// Custom error boundary component using React's Component class
class CustomErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Lexical Editor error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', border: '1px solid #f56565', borderRadius: '5px', backgroundColor: '#fff5f5', color: '#c53030' }}>
          <h4>Something went wrong with the editor</h4>
          <p>{this.state.error?.message || 'Unknown error'}</p>
          <button 
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{ padding: '8px 12px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function LexicalEditor({ initialHTML, onChange, placeholder = "Write your post - headings, lists, links" }: Props) {
  // Safely read Formik context if available to avoid crashes when used outside <Formik>
  const formik = useContext(FormikContext) as FormikContextType<any> | null;
  const initialConfig: InitialConfigType = useMemo(() => ({
    namespace: "LexicalSimpleEditor",
    theme: {
      root: 'editor-root',
      paragraph: 'editor-paragraph',
      heading: {
        h1: 'editor-heading-h1',
        h2: 'editor-heading-h2',
        h3: 'editor-heading-h3',
      },
      text: {
        bold: 'editor-text-bold',
        italic: 'editor-text-italic',
        underline: 'editor-text-underline',
        code: 'editor-text-code',
      },
      list: {
        ul: 'editor-list-ul',
        ol: 'editor-list-ol',
        listitem: 'editor-listitem',
      },
      quote: 'editor-quote',
      link: 'editor-link',
      code: 'editor-code',
    },
    onError(error: Error, _editor) {
      console.error('Lexical Editor Error:', error);
    },
    nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode, AutoLinkNode, CodeNode],
  }), []);

  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  const handleChange = useCallback(
    (editorState: EditorState, editor: any) => {
      try {
        let html = "";
        let json: any = null;
        editorState.read(() => {
          try {
            html = $generateHtmlFromNodes(editor);
            // Ensure all anchors open in new tab with safe rel
            if (html) {
              html = html.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer nofollow" ');
            }
            json = editorState.toJSON();
            const text = $getRoot().getTextContent().trim();
            setCharCount(text.length);
            setWordCount(text ? text.split(/\s+/).length : 0);
          } catch (innerError) {
            console.error('Error in editor state read:', innerError);
          }
        });
        
        // Only call onChange if we successfully generated content
        if (html && json) {
          onChange?.(json, html);
          if (formik) {
            try {
              formik.setFieldValue?.("content_json", json);
              formik.setFieldValue?.("content_html", html);
            } catch (formikError) {
              console.error('Error updating Formik values:', formikError);
            }
          }
        }
      } catch (error) {
        console.error('Error in handleChange:', error);
      }
    },
    [onChange, formik]
  );

  const linkPrompt = useCallback((editor: any) => {
    const input = window.prompt("Enter URL", "https://");
    if (input == null) return;
    const raw = input.trim();
    if (!raw) return;
    const hasProtocol = /^(https?:|mailto:|tel:)/i.test(raw);
    const href = hasProtocol ? raw : `https://${raw}`;
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, href);
  }, []);

  const MATCHERS = useMemo<LinkMatcher[]>(() => {
    // Match http(s) URLs or bare www. domains
    const URL_REGEX = /((https?:\/\/)|www\.)\S+/i;
    const EMAIL_REGEX = /[\w.+-]+@[\w-]+\.[\w.-]+/i;
    return [
      createLinkMatcherWithRegExp(URL_REGEX, (text: string) => (/^https?:/i.test(text) ? text : `https://${text}`)),
      createLinkMatcherWithRegExp(EMAIL_REGEX, (text: string) => `mailto:${text}`),
    ];
  }, []);

  return (
    <CustomErrorBoundary>
      <div className={styles.wrapper}>
        <StrictMode>
          <LexicalComposer initialConfig={initialConfig}>
            <Toolbar />
            <RichTextPlugin
              contentEditable={<ContentEditable className={styles.editorSurface} />}
              placeholder={<div style={{ opacity: 0.5, padding: 8 }}>{placeholder}</div>}
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <LinkPlugin />
            <AutoLinkPlugin matchers={MATCHERS} />
            <ListPlugin />
            <OnChangePlugin onChange={handleChange} />
            <Keybindings onLinkPrompt={linkPrompt} />
            <InitialHTML html={initialHTML} />
          </LexicalComposer>
        </StrictMode>

        <div className={styles.counter}>
          {wordCount} words{charCount ? ` • ${charCount} characters` : ""}
        </div>
      </div>
    </CustomErrorBoundary>
  );
}
