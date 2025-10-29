'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

interface Stats {
  totalRecords: number;
  avgPrice: number;
  topSuburb: string;
  topSuburbPrice: number;
}

interface Message {
  id: number;
  text: string;
  isUser: boolean;
  timestamp: Date;
}

interface TopLocality {
  locality: string;
  avg_price: number;
  median_price: number;
  total_sales: number;
}

interface MarketTrend {
  year: number;
  avg_price: number;
  median_price: number;
  total_sales: number;
}

interface MarketOverview {
  locality: string;
  period: string;
  overall_growth_rate: number;
  total_transactions: number;
  trends: MarketTrend[];
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [chatActive, setChatActive] = useState(false);
  const [topLocalities, setTopLocalities] = useState<TopLocality[]>([]);
  const [marketOverview, setMarketOverview] = useState<MarketOverview | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (chatActive && messages.length > 0) {
      scrollToTop();
      setTimeout(() => scrollToBottom(), 100);
    }
  }, [messages, chatActive]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const statsResponse = await fetch('/api/stats');
      const statsData = await statsResponse.json();

      const topSuburbResponse = await fetch('/api/top-localities', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          limit: 6,
          property_type: 'residence',
          sort_by: 'avg_price',
        }),
      });
      const topSuburbData = await topSuburbResponse.json();

      let marketInsights: MarketOverview | null = null;
      try {
        const defaultLocality = topSuburbData?.top_localities?.[0]?.locality || 'Sydney';
        const marketResponse = await fetch('/api/market-trends', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            locality: defaultLocality,
            start_year: 2020,
            end_year: 2024,
          }),
        });

        if (marketResponse.ok) {
          const marketData = await marketResponse.json();
          if (!marketData.error) {
            marketInsights = marketData;
          }
        }
      } catch (error) {
        console.error('Error fetching market overview:', error);
      }

      setStats({
        totalRecords: statsData.total_records,
        avgPrice: Math.round(statsData.avg_price),
        topSuburb: topSuburbData.top_localities?.[0]?.locality || 'N/A',
        topSuburbPrice: Math.round(topSuburbData.top_localities?.[0]?.avg_price || 0),
      });
      setTopLocalities(topSuburbData.top_localities || []);
      setMarketOverview(marketInsights);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (num: number) => {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(num);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-AU').format(num);
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    if (!chatActive) {
      setChatActive(true);
    }

    const currentInput = input.trim();
    const userMessage: Message = {
      id: messages.length,
      text: currentInput,
      isUser: true,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: currentInput }),
      });

      const data = await response.json();

      const aiMessage: Message = {
        id: messages.length + 1,
        text: data.response || 'Sorry, I encountered an error. Please try again.',
        isUser: false,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      const errorMessage: Message = {
        id: messages.length + 1,
        text: `Sorry, I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`,
        isUser: false,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatMessage = (text: string) => {
    const lines = text.split('\n');
    const elements: JSX.Element[] = [];
    let key = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.startsWith('### ')) {
        elements.push(<h3 key={key++}>{line.substring(4)}</h3>);
      } else if (line.startsWith('## ')) {
        elements.push(<h2 key={key++}>{line.substring(3)}</h2>);
      } else if (line.match(/^\d+\.\s/)) {
        const items: string[] = [line];
        while (i + 1 < lines.length && lines[i + 1].match(/^\d+\.\s/)) {
          i++;
          items.push(lines[i]);
        }
        elements.push(
          <ol key={key++}>
            {items.map((item, idx) => {
              const content = item.replace(/^\d+\.\s/, '');
              return (
                <li
                  key={idx}
                  dangerouslySetInnerHTML={{
                    __html: content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                  }}
                />
              );
            })}
          </ol>
        );
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        const items: string[] = [line];
        while (i + 1 < lines.length && (lines[i + 1].startsWith('- ') || lines[i + 1].startsWith('* '))) {
          i++;
          items.push(lines[i]);
        }
        elements.push(
          <ul key={key++}>
            {items.map((item, idx) => {
              const content = item.substring(2);
              return (
                <li
                  key={idx}
                  dangerouslySetInnerHTML={{
                    __html: content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                  }}
                />
              );
            })}
          </ul>
        );
      } else if (line.trim() !== '') {
        elements.push(
          <p
            key={key++}
            dangerouslySetInnerHTML={{
              __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            }}
          />
        );
      } else {
        elements.push(<br key={key++} />);
      }
    }

    return <div className="chat-markdown">{elements}</div>;
  };

  const suggestions = [
    "What's the average house price in Castle Hill?",
    'Show me market trends in Newcastle from 2020 to 2024',
    'What are the top 10 most expensive suburbs in NSW?',
    'Find properties under $600,000 in the Central Coast',
  ];

  const features = [
    {
      title: 'Market Explorer',
      description: 'Search, filter and compare suburbs side-by-side to uncover undervalued markets.',
      link: '/explorer',
    },
    {
      title: 'Price Predictor',
      description: 'Predict median prices and see price drivers using our fine-tuned AI models.',
      link: '/predictor',
    },
    {
      title: 'Top Suburbs',
      description: 'Discover the best performing suburbs with instant segmentation and filters.',
      link: '/top-suburbs',
    },
    {
      title: 'Market Analytics',
      description: 'Interactive charts to monitor YoY growth, stock levels and sales velocity.',
      link: '/analytics',
    },
  ];

  const workflow = [
    {
      step: '01',
      title: 'Understand the market in minutes',
      copy: 'Start with live stats on sales volumes, top performers and growth momentum across NSW.',
    },
    {
      step: '02',
      title: 'Interrogate with AI',
      copy: 'Use the conversation assistant to generate curated lists, trend breakdowns and investment theses.',
    },
    {
      step: '03',
      title: 'Act with confidence',
      copy: 'Move into detailed tools to explore comparables, forecast prices and share polished reports.',
    },
  ];

  const testimonials = [
    {
      quote: '“We used to spend hours collating suburb reports. Now we have insights ready before client meetings start.”',
      name: 'Alex Thompson',
      role: 'Buyer’s Agent, North Shore'
    },
    {
      quote: '“The AI analyst nails the context – it references growth data, comparable sales and supply shifts effortlessly.”',
      name: 'Priya Nair',
      role: 'Property Strategist'
    },
    {
      quote: '“This is now part of every acquisition pitch. Clients love the clarity and visual storytelling.”',
      name: 'Marcus Lee',
      role: 'Investment Director'
    },
  ];

  return (
    <div className="flex flex-col bg-[#050505]" style={{ minHeight: 'calc(100vh - 73px)' }}>
      <div className="flex-1 overflow-y-auto flex items-start justify-center">
        <div className="w-full">
          <div className={`transition-opacity duration-500 ${chatActive ? 'opacity-0 pointer-events-none hidden' : 'opacity-100'}`}>
            <main className="px-6 lg:px-12 py-12 lg:py-16">
              <div className="max-w-6xl mx-auto space-y-16">
                <section className="hero-panel">
                  <div className="hero-content">
                    <span className="hero-badge">AI-first property intelligence</span>
                    <h1 className="hero-title">
                      Unlock the next wave of NSW real estate opportunities
                    </h1>
                    <p className="hero-subtitle">
                      Track performance, interrogate trends and co-pilot your deal flow with a tailored AI assistant trained on thousands of NSW property transactions.
                    </p>
                    <div className="hero-actions">
                      <button
                        onClick={() => {
                          setChatActive(true);
                          setTimeout(() => inputRef.current?.focus(), 120);
                        }}
                        className="cta-button"
                      >
                        Launch AI analyst
                      </button>
                      <Link href="/explorer" className="secondary-button">
                        Browse market explorer
                      </Link>
                    </div>
                    <ul className="hero-list">
                      <li>Realtime suburb leaderboards and growth rates</li>
                      <li>Conversational analysis backed by verified sales data</li>
                      <li>Seamless handoff into deep-dive analytics tools</li>
                    </ul>
                  </div>
                  <div className="hero-visual">
                    <div className="hero-snapshot">
                      <div className="snapshot-header">
                        <span>Live snapshot</span>
                        <span className="snapshot-pill">Updated just now</span>
                      </div>
                      {loading ? (
                        <div className="snapshot-loading">
                          <div className="loader-line" />
                          <div className="loader-line" />
                          <div className="loader-line" />
                        </div>
                      ) : (
                        <div className="snapshot-grid">
                          <div className="snapshot-card">
                            <span className="snapshot-label">Sales records analysed</span>
                            <span className="snapshot-value">{stats ? formatNumber(stats.totalRecords) : 'N/A'}</span>
                            <span className="snapshot-meta">State-wide</span>
                          </div>
                          <div className="snapshot-card">
                            <span className="snapshot-label">Median purchase price</span>
                            <span className="snapshot-value">{stats ? formatCurrency(stats.avgPrice) : 'N/A'}</span>
                            <span className="snapshot-meta">12 month rolling</span>
                          </div>
                          <div className="snapshot-card">
                            <span className="snapshot-label">Top performing suburb</span>
                            <span className="snapshot-value">{stats?.topSuburb || 'N/A'}</span>
                            <span className="snapshot-meta">Avg price {stats ? formatCurrency(stats.topSuburbPrice) : 'N/A'}</span>
                          </div>
                          {marketOverview && (
                            <div className="snapshot-card">
                              <span className="snapshot-label">Growth spotlight</span>
                              <span className="snapshot-value">{marketOverview.overall_growth_rate > 0 ? '+' : ''}{marketOverview.overall_growth_rate.toFixed(1)}%</span>
                              <span className="snapshot-meta">{marketOverview.locality} • {marketOverview.period}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                <section>
                  <div className="section-heading">
                    <div>
                      <span className="section-badge">Market pulse</span>
                      <h2 className="section-title">NSW hot spots gaining velocity</h2>
                    </div>
                    <p className="section-subtitle">
                      Instantly identify the suburbs generating outsized momentum across price, liquidity and sales volumes.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {loading ? (
                      [...Array(3)].map((_, index) => (
                        <div key={index} className="insight-card animate-pulse">
                          <div className="insight-header" />
                          <div className="insight-body" />
                        </div>
                      ))
                    ) : topLocalities.length > 0 ? (
                      topLocalities.slice(0, 6).map((locality, index) => (
                        <div key={locality.locality} className="insight-card">
                          <div className="insight-header">
                            <span className="insight-rank">#{index + 1}</span>
                            <div>
                              <p className="insight-title">{locality.locality}</p>
                              <p className="insight-meta">Median {formatCurrency(locality.median_price)}</p>
                            </div>
                          </div>
                          <div className="insight-body">
                            <div>
                              <p className="insight-label">Average purchase price</p>
                              <p className="insight-value">{formatCurrency(locality.avg_price)}</p>
                            </div>
                            <div>
                              <p className="insight-label">Annual transactions</p>
                              <p className="insight-value">{formatNumber(locality.total_sales)}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="insight-empty">
                        <p>We couldn't surface top suburbs right now. Try again shortly.</p>
                      </div>
                    )}
                  </div>
                </section>

                <section className="feature-section">
                  <div className="section-heading">
                    <div>
                      <span className="section-badge">Product suite</span>
                      <h2 className="section-title">Everything you need to go from signal to signed deal</h2>
                    </div>
                    <p className="section-subtitle">
                      Seamlessly transition between discovery, validation and decision with experiences crafted for property professionals.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {features.map((feature, idx) => (
                      <Link
                        key={feature.link}
                        href={feature.link}
                        className="card feature-card"
                        style={{ animationDelay: `${idx * 0.1}s` }}
                      >
                        <span className="feature-icon" aria-hidden>→</span>
                        <h3 className="feature-title">{feature.title}</h3>
                        <p className="feature-copy">{feature.description}</p>
                        <span className="feature-link">Open tool</span>
                      </Link>
                    ))}
                  </div>
                </section>

                <section className="workflow-section">
                  <div className="section-heading">
                    <div>
                      <span className="section-badge">Workflow</span>
                      <h2 className="section-title">Designed for advisors, analysts and acquisition teams</h2>
                    </div>
                    <p className="section-subtitle">
                      Move faster with a guided experience that blends expert intuition with explainable AI support.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {workflow.map((item) => (
                      <div key={item.step} className="workflow-card">
                        <span className="workflow-step">{item.step}</span>
                        <h3 className="workflow-title">{item.title}</h3>
                        <p className="workflow-copy">{item.copy}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="testimonial-section">
                  <div className="section-heading">
                    <div>
                      <span className="section-badge">Trusted teams</span>
                      <h2 className="section-title">Helping NSW operators tell stronger property stories</h2>
                    </div>
                    <p className="section-subtitle">
                      Leading advisory, buyer’s agency and investment firms leverage NSW Property Insights to accelerate strategy and client delivery.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {testimonials.map((item) => (
                      <div key={item.name} className="testimonial-card">
                        <p className="testimonial-quote">{item.quote}</p>
                        <p className="testimonial-author">{item.name}</p>
                        <p className="testimonial-role">{item.role}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="cta-section">
                  <div className="cta-panel">
                    <div>
                      <h2 className="cta-title">Ready for a personalised market intelligence briefing?</h2>
                      <p className="cta-copy">
                        Start a conversation with the AI analyst or jump straight into the market explorer to build your next report.
                      </p>
                    </div>
                    <div className="cta-actions">
                      <button
                        onClick={() => {
                          setChatActive(true);
                          setTimeout(() => inputRef.current?.focus(), 120);
                        }}
                        className="cta-button"
                      >
                        Ask the AI analyst
                      </button>
                      <Link href="/analytics" className="secondary-button">
                        Review analytics dashboards
                      </Link>
                    </div>
                  </div>
                </section>
              </div>
            </main>
          </div>

          {chatActive && (
            <div className="w-full">
              <div className="max-w-4xl mx-auto px-6 lg:px-8 pt-8 pb-4 animate-fade-in">
                <button
                  onClick={() => {
                    setChatActive(false);
                    setMessages([]);
                  }}
                  className="flex items-center gap-2 px-4 py-2 mb-6 text-sm text-zinc-400 hover:text-white bg-[#1a1a1a] hover:bg-[#222] border border-white/10 hover:border-white/20 rounded-xl transition-all duration-200"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Back to experience
                </button>

                <div className="space-y-6">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.isUser ? 'justify-end' : 'justify-start'} animate-slide-up`}
                    >
                      <div className="flex flex-col max-w-[85%]">
                        <div className={message.isUser ? 'message-user' : 'message-bot'}>
                          {message.isUser ? (
                            <p style={{ color: '#000000' }}>{message.text}</p>
                          ) : (
                            formatMessage(message.text)
                          )}
                        </div>
                        <span
                          className={`text-xs text-zinc-600 mt-2 px-2 ${message.isUser ? 'text-right' : 'text-left'}`}
                          suppressHydrationWarning
                        >
                          {message.timestamp.toLocaleTimeString('en-AU', {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </span>
                      </div>
                    </div>
                  ))}

                  {isLoading && (
                    <div className="flex justify-start animate-fade-in">
                      <div className="message-bot">
                        <div className="typing-indicator">
                          <div className="typing-dot"></div>
                          <div className="typing-dot"></div>
                          <div className="typing-dot"></div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex-shrink-0">
        {!chatActive && (
          <div className="px-6 lg:px-8 pb-6 bg-[#050505]">
            <div className="max-w-4xl mx-auto">
              <p className="text-xs text-zinc-500 mb-3 font-medium">Suggested questions</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suggestions.map((suggestion, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setInput(suggestion);
                      setTimeout(() => handleSend(), 100);
                    }}
                    className="text-left px-4 py-3 bg-[#1a1a1a] border border-white/10 rounded-xl text-sm text-zinc-300 hover:bg-[#222] hover:border-white/20 transition-all duration-200"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="bg-[#0f0f0f] border-t border-white/10">
          <div className="max-w-4xl mx-auto px-6 lg:px-8 py-4">
            <div className="flex gap-3 items-end">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask about property prices, trends, or recommendations..."
                className="flex-1 bg-[#1a1a1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:border-white/30 resize-none transition-all duration-200"
                style={{ outline: 'none', minHeight: '44px', maxHeight: '120px' }}
                rows={1}
                disabled={isLoading}
              />
              <button
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                className="bg-white text-black px-6 py-3 rounded-xl font-medium hover:bg-zinc-200 disabled:opacity-30 disabled:cursor-not-allowed transition-all duration-200"
              >
                {isLoading ? '...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
