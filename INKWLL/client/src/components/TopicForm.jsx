import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function sanitizeTag(raw) {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 30);
}

export default function TopicForm({
  initialValues = { title: '', content: '', tags: [] },
  onSubmit,
  onCancel,
  submitLabel = 'Save Topic',
  submitting = false,
}) {
  const [title, setTitle] = useState(initialValues.title || '');
  const [content, setContent] = useState(initialValues.content || '');
  const [tags, setTags] = useState(initialValues.tags || []);
  const [tagDraft, setTagDraft] = useState('');
  const [editorMode, setEditorMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 860 ? 'write' : 'split'
  ); // 'write' | 'preview' | 'split'
  const [errors, setErrors] = useState({});
  const textareaRef = useRef(null);

  const addTagFromDraft = (rawValue) => {
    const parts = rawValue.split(',').map(sanitizeTag).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.includes(p) && next.length < 12) {
          next.push(p);
        }
      }
      return next;
    });
    setTagDraft('');
  };

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTagFromDraft(tagDraft);
    } else if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const removeTag = (target) => {
    setTags((prev) => prev.filter((t) => t !== target));
  };

  const insertMarkdown = (prefix, suffix = '', placeholder = 'text') => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const updated =
      content.slice(0, start) + prefix + selected + suffix + content.slice(end);

    setContent(updated);
    if (errors.content) setErrors((prev) => ({ ...prev, content: '' }));

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const validate = () => {
    const next = {};
    if (!title.trim()) {
      next.title = 'Please give your topic a title.';
    } else if (title.trim().length > 200) {
      next.title = 'Title must be 200 characters or fewer.';
    }
    if (!content.trim()) {
      next.content = 'Study notes cannot be empty.';
    } else if (content.trim().length < 20) {
      next.content = 'Add at least 20 characters so InkWell can generate meaningful quizzes.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const finalTags = [...tags];
    if (tagDraft.trim()) {
      const extra = sanitizeTag(tagDraft);
      if (extra && !finalTags.includes(extra) && finalTags.length < 12) {
        finalTags.push(extra);
      }
      setTagDraft('');
    }
    if (!validate()) return;

    onSubmit({
      title: title.trim(),
      content: content.trim(),
      tags: finalTags,
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="topic-form">
      <div className="field">
        <div className="field__row">
          <label htmlFor="topic-title" className="field__label">
            Topic Title
          </label>
          <span className="field__counter">{title.length} / 200</span>
        </div>
        <input
          id="topic-title"
          type="text"
          maxLength={200}
          placeholder="e.g., Cellular Respiration & ATP Synthesis"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
          }}
          className={`field__input field__input--lg ${errors.title ? 'field__input--error' : ''}`}
        />
        {errors.title && <span className="field__error">{errors.title}</span>}
      </div>

      <div className="field">
        <div className="field__row">
          <label htmlFor="topic-tags" className="field__label">
            Tags <span className="field__optional">(optional, up to 12)</span>
          </label>
          <span className="field__counter">{tags.length} / 12</span>
        </div>

        <div className="tag-editor">
          {tags.map((tag) => (
            <span key={tag} className="tag-chip">
              #{tag}
              <button
                type="button"
                className="tag-chip__remove"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
              >
                ×
              </button>
            </span>
          ))}
          {tags.length < 12 && (
            <input
              id="topic-tags"
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={handleTagKeyDown}
              onBlur={() => {
                if (tagDraft.trim()) addTagFromDraft(tagDraft);
              }}
              placeholder={tags.length === 0 ? 'biology, midterm, chapter-4 (press Enter)' : 'Add tag…'}
              className="tag-editor__input"
            />
          )}
        </div>
      </div>

      <div className="field">
        <div className="editor-header">
          <div className="editor-toolbar" role="toolbar" aria-label="Markdown formatting">
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('## ', '', 'Section Heading')}
              title="Heading"
            >
              H2
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('**', '**', 'bold term')}
              title="Bold"
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('*', '*', 'italic')}
              title="Italic"
            >
              <em>I</em>
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('`', '`', 'code')}
              title="Inline code"
            >
              {'</>'}
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('\n- ', '', 'Key takeaway')}
              title="Bullet list"
            >
              • List
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={() => insertMarkdown('\n> ', '', 'Important definition')}
              title="Blockquote"
            >
              ❝ Quote
            </button>
          </div>

          <div className="editor-tabs" role="tablist" aria-label="Editor view mode">
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === 'write'}
              className={`editor-tab ${editorMode === 'write' ? 'editor-tab--active' : ''}`}
              onClick={() => setEditorMode('write')}
            >
              Write
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === 'split'}
              className={`editor-tab editor-tab--desktop ${editorMode === 'split' ? 'editor-tab--active' : ''}`}
              onClick={() => setEditorMode('split')}
            >
              Split
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === 'preview'}
              className={`editor-tab ${editorMode === 'preview' ? 'editor-tab--active' : ''}`}
              onClick={() => setEditorMode('preview')}
            >
              Preview
            </button>
          </div>
        </div>

        <div className={`markdown-workbench markdown-workbench--${editorMode}`}>
          {(editorMode === 'write' || editorMode === 'split') && (
            <div className="markdown-workbench__pane">
              <textarea
                ref={textareaRef}
                id="topic-content"
                rows={16}
                placeholder={`# Key Concepts\n\nWrite your study notes using **Markdown**.\n\n- Summarize definitions and formulas\n- Use lists, tables, or code blocks\n- Generate a 3-question quiz anytime!`}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (errors.content) setErrors((prev) => ({ ...prev, content: '' }));
                }}
                className={`markdown-textarea ${errors.content ? 'field__input--error' : ''}`}
                aria-label="Study notes in Markdown"
              />
            </div>
          )}

          {(editorMode === 'preview' || editorMode === 'split') && (
            <div className="markdown-workbench__pane markdown-workbench__preview">
              {content.trim() ? (
                <div className="prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                </div>
              ) : (
                <p className="preview-placeholder">
                  Live Markdown preview will appear here as you type…
                </p>
              )}
            </div>
          )}
        </div>

        <div className="field__row">
          {errors.content ? (
            <span className="field__error">{errors.content}</span>
          ) : (
            <span className="field__hint">
              Supports GitHub-Flavored Markdown (headings, bold, lists, tables, code blocks).
            </span>
          )}
          <span className="field__counter">
            {content.length.toLocaleString()} chars
            {content.length > 4000 ? ' (first 4,000 used for AI quiz)' : ''}
          </span>
        </div>
      </div>

      <div className="form-actions">
        {onCancel && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
