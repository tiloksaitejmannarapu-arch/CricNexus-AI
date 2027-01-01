import { useState } from 'react';
import { Send } from 'lucide-react';
import { apiPost } from '../lib/api';
import { ErrorBanner, PageIntro, Panel, SimpleMarkdown } from './ui';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  tablesUsed?: string[];
}

const PROMPT_GROUPS = [
  {
    heading: 'Era & scoring trends',
    prompts: [
      'How did IPL scoring rates evolve from 2008 to 2026?',
      'Which teams won the IPL titles between 2020 and 2026?',
    ],
  },
  {
    heading: 'Players & matchups',
    prompts: [
      'Compare Virat Kohli and Jasprit Bumrah in IPL history.',
      'Who are the all-time leading run scorers and wicket takers?',
    ],
  },
  {
    heading: 'Venues & strategy',
    prompts: [
      'How significant is chasing advantage across top venues?',
      'Compare Powerplay, Middle, and Death overs run rates.',
    ],
  },
];

export function AiAnalystView() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (qText?: string) => {
    const question = (qText ?? input).trim();
    if (!question || loading) return;
    setError(null);
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: question }]);
    setLoading(true);
    try {
      const res = await apiPost<{ answer: string; tablesUsed: string[] }>('/api/ai/analyze', { question });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.answer, tablesUsed: res.tablesUsed },
      ]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Grounded cricket research"
        title="AI Research Desk"
        description="Every query retrieves verified figures directly from the IPL 2008–2026 SQLite archive before synthesizing analysis."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
        {/* Left Reference Prompts Rail */}
        <Panel className="divide-y divide-[#E2E6ED]">
          <div className="px-5 py-3.5 bg-[#F8F9FB]">
            <div className="text-[11.5px] font-semibold text-[#0B1220]">Suggested briefs</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Select a prompt to query live records</div>
          </div>
          {PROMPT_GROUPS.map((g) => (
            <div key={g.heading} className="p-4 space-y-2">
              <div className="text-[10.5px] font-medium text-slate-400 tracking-wide">{g.heading}</div>
              {g.prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  className="w-full text-left text-[12px] text-slate-700 hover:text-[#0B1220] py-1.5 px-2 hover:bg-[#F4F5F7] transition-colors cursor-pointer leading-snug"
                >
                  {prompt}
                </button>
              ))}
            </div>
          ))}
          <div className="p-4 text-[11px] text-slate-500 space-y-1">
            <div className="font-medium text-slate-700">Grounding scope</div>
            <div className="font-mono text-[10.5px]">IPL 2008–2026 · 1,243 matches · 295,732 deliveries</div>
          </div>
        </Panel>

        {/* Right Editorial Briefing Thread */}
        <Panel className="flex flex-col min-h-[540px]">
          <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[65vh]">
            {messages.length === 0 ? (
              <div className="py-12 max-w-lg">
                <div className="font-display text-lg font-semibold text-[#0B1220]">
                  Ready to brief on 19 seasons of IPL history
                </div>
                <p className="text-[13px] text-slate-600 mt-2 leading-relaxed">
                  Ask about any franchise, player, venue, phase split, title race, or direct rivalry. Answers cite exact figures retrieved from the archive and distinguish defunct clubs accurately.
                </p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div key={idx} className={m.role === 'user' ? 'pb-4 border-b border-[#E2E6ED]' : 'pb-5 border-b border-[#EEF0F4] last:border-b-0'}>
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                    {m.role === 'user' ? 'Inquiry' : 'Analyst briefing'}
                  </div>
                  {m.role === 'user' ? (
                    <div className="font-display text-[17px] font-semibold text-[#0B1220] leading-snug">
                      {m.content}
                    </div>
                  ) : (
                    <>
                      <SimpleMarkdown text={m.content} />
                      {m.tablesUsed && m.tablesUsed.length > 0 && (
                        <div className="text-[10.5px] text-slate-500 mt-3 font-mono">
                          Archive tables queried: {m.tablesUsed.join(' · ')}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="text-[12px] font-mono text-slate-500 animate-pulse">
                Retrieving database records and composing briefing…
              </div>
            )}
            {error && <ErrorBanner message={error} />}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="p-4 border-t border-[#E2E6ED] bg-[#F8F9FB] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask an analytical question about IPL 2008–2026…"
              className="flex-1 text-[13px] border border-[#CBD2DE] px-3.5 py-2.5 bg-white text-[#0B1220]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[12px] font-medium text-white bg-[#0B1220] hover:bg-[#192842] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 text-[#F2B705]" />
              <span>Submit</span>
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
