import { Bot } from 'lucide-react';
import { PageHeader, Panel } from '../components/ui';
import ChatPanel from '../features/AssistantChat';

export default function Assistant() {
  return (
    <div className="assistant-page">
      <PageHeader
        eyebrow="WORKSPACE INTELLIGENCE"
        title="AI Assistant"
        description="Understand your projects, find important tasks and get evidence-based recommendations."
      />
      <Panel className="assistant-main-panel">
        <div className="assistant-heading">
          <div className="assistant-heading-icon"><Bot size={22} /></div>
          <div>
            <strong>DevOrbia AI</strong>
            <span><i /> Ready to assist</span>
          </div>
          <span className="assistant-readonly-label">READ ONLY</span>
        </div>
        <ChatPanel />
      </Panel>
      <p className="assistant-page-note">Your conversation is temporary and is not saved to the organization database.</p>
    </div>
  );
}