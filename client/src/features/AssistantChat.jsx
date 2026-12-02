import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useEffect, useRef, useState } from 'react';
import { Bot, Sparkles, Send, RotateCcw, User } from 'lucide-react';
import { RecordSelect, ErrorBox } from '../components/ui';
import { send, errorMessage } from '../api/client';

const suggestions = [
  'Summarize my accessible workspace',
  'Which tasks need attention?',
  'What work is overdue?',
  'How can I improve project delivery?'
];

export default function ChatPanel({ compact = false }) {
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [projectId, setProjectId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  async function ask(question) {
    const prompt = question.trim();
    if (!prompt || busy) return;

    const previous = messages.slice(-8).map(item => ({
      role: item.role,
      content: item.content.slice(0, 1800)
    }));

    setMessages(items => [...items, { role: 'user', content: prompt }]);
    setMessage('');
    setError('');
    setBusy(true);

    try {
      const result = await send('post', '/ai/chat', {
        message: prompt,
        projectId: projectId || undefined,
        history: previous
      });

      setMessages(items => [...items, {
        role: 'assistant',
        content: result.answer || 'I could not generate a response.'
      }]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function changeProject(value) {
    setProjectId(value);
    setMessages([]);
    setError('');
  }

  function clearChat() {
    setMessages([]);
    setError('');
    setMessage('');
  }

  return (
    <div className={`assistant-chat ${compact ? 'compact-chat' : ''}`}>
      <div className="assistant-toolbar">
        <div className="assistant-project">
          <RecordSelect
            resource="projects"
            value={projectId}
            onChange={changeProject}
            placeholder="All accessible work"
          />
          <span>{projectId ? 'Project context' : 'Workspace context'}</span>
        </div>
        <button type="button" className="assistant-icon-button" onClick={clearChat} title="Clear conversation" aria-label="Clear conversation">
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="assistant-messages" aria-live="polite">
        {messages.length === 0 ? (
          <div className="assistant-welcome">
            <div className="assistant-welcome-icon"><Sparkles size={27} /></div>
            <h2>How can I help you?</h2>
            <p>Ask questions about your projects, tasks and workspace. I'll use the information you are allowed to access.</p>
            <div className="assistant-suggestions">
              {suggestions.map(prompt => (
                <button key={prompt} type="button" disabled={busy} onClick={() => ask(prompt)}>
                  <span>{prompt}</span>
                  <span className="suggestion-arrow">&#8594;</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="assistant-message-list">
            {messages.map((item, index) => (
              <div className={`assistant-message ${item.role}`} key={`${index}-${item.role}`}>
                <span className="assistant-message-avatar">
                  {item.role === 'assistant' ? <Bot size={17} /> : <User size={17} />}
                </span>
                <div className="assistant-message-content">
                  <span className="assistant-message-label">{item.role === 'assistant' ? 'DevOrbia AI' : 'You'}</span>
                  <div className="assistant-message-text">
  <ReactMarkdown remarkPlugins={[remarkGfm]}>
    {item.content}
  </ReactMarkdown>
</div>
                </div>
              </div>
            ))}
            {busy && (
              <div className="assistant-message assistant">
                <span className="assistant-message-avatar"><Bot size={17} /></span>
                <div className="assistant-message-content">
                  <span className="assistant-message-label">DevOrbia AI</span>
                  <div className="assistant-typing"><i /><i /><i /><span>Thinking...</span></div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="assistant-composer-area">
        <ErrorBox error={error} />
        <form className="assistant-composer" onSubmit={event => {
          event.preventDefault();
          ask(message);
        }}>
          <textarea
            ref={inputRef}
            value={message}
            onChange={event => setMessage(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                ask(message);
              }
            }}
            placeholder="Ask anything about your workspace..."
            aria-label="Message DevOrbia AI"
            rows={1}
            maxLength={2000}
            disabled={busy}
          />
          <button type="submit" disabled={busy || !message.trim()} aria-label="Send message">
            {busy ? <span className="assistant-send-loader" /> : <Send size={18} />}
          </button>
        </form>
        <div className="assistant-disclaimer">
          <span><Sparkles size={12} /> AI responses may need verification.</span>
          <span>Read-only assistant</span>
        </div>
      </div>
    </div>
  );
}