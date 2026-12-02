import { useEffect, useState } from 'react';
import { Bot, Sparkles, X } from 'lucide-react';
import ChatPanel from '../features/AssistantChat';

export function AssistantWidget() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <div className="assistant-widget">
      <div className={`assistant-widget-panel ${open ? 'visible' : ''}`} aria-hidden={!open}>
        <div className="assistant-widget-heading">
          <div className="assistant-heading-icon"><Bot size={21} /></div>
          <div>
            <strong>DevOrbia AI</strong>
            <span><i /> Workspace assistant</span>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close AI assistant"><X size={19} /></button>
        </div>
        <ChatPanel compact />
      </div>
      <button
        type="button"
        className={`assistant-float-button ${open ? 'active' : ''}`}
        onClick={() => setOpen(value => !value)}
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={open}
      >
        {open ? <X size={23} /> : <><Sparkles size={17} /><Bot size={23} /></>}
      </button>
    </div>
  );
}