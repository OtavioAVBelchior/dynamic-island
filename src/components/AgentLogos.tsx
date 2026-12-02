import React from 'react';
import type { AgentId } from '../../shared/types';

export interface AgentTheme {
  id: AgentId;
  name: string;
  shortName: string;
  accent: string;
  glow: string;
  ring: string;
}

export const AGENT_THEMES: Record<AgentId, AgentTheme> = {
  claude: {
    id: 'claude',
    name: 'Claude Code',
    shortName: 'Claude',
    accent: '#E07B54',
    glow: 'rgba(224, 123, 84, 0.42)',
    ring: 'rgba(242, 166, 133, 0.55)',
  },
  agy: {
    id: 'agy',
    name: 'Antigravity',
    shortName: 'AGY',
    accent: '#60A5FA',
    glow: 'rgba(96, 165, 250, 0.42)',
    ring: 'rgba(147, 197, 253, 0.55)',
  },
  codex: {
    id: 'codex',
    name: 'OpenAI Codex',
    shortName: 'Codex',
    accent: '#34D399',
    glow: 'rgba(52, 211, 153, 0.38)',
    ring: 'rgba(110, 231, 183, 0.52)',
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    shortName: 'Grok',
    accent: '#E2E8F0',
    glow: 'rgba(226, 232, 240, 0.34)',
    ring: 'rgba(241, 245, 249, 0.5)',
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini CLI',
    shortName: 'Gemini',
    accent: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.4)',
    ring: 'rgba(196, 181, 253, 0.52)',
  },
  custom: {
    id: 'custom',
    name: 'Custom Agent',
    shortName: 'Agent',
    accent: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.36)',
    ring: 'rgba(253, 224, 71, 0.5)',
  },
};

export const AgentLogo: React.FC<{
  agent: AgentId;
  size?: number;
  className?: string;
}> = ({ agent, size = 20, className = '' }) => {
  switch (agent) {
    case 'claude':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="Claude"
        >
          <defs>
            <linearGradient id="claudeGrad" x1="2" y1="2" x2="22" y2="22">
              <stop offset="0%" stopColor="#F5A97F" />
              <stop offset="100%" stopColor="#D96B43" />
            </linearGradient>
          </defs>
          <g stroke="url(#claudeGrad)" strokeWidth="2.1" strokeLinecap="round">
            <line x1="12" y1="2.8" x2="12" y2="21.2" />
            <line x1="2.8" y1="12" x2="21.2" y2="12" />
            <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" />
            <line x1="18.5" y1="5.5" x2="5.5" y2="18.5" />
            <line x1="8.3" y1="3.6" x2="15.7" y2="20.4" strokeWidth="1.4" opacity="0.85" />
            <line x1="20.4" y1="8.3" x2="3.6" y2="15.7" strokeWidth="1.4" opacity="0.85" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#FFF3EC" />
        </svg>
      );

    case 'agy':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="Antigravity"
        >
          <defs>
            <linearGradient id="agyGrad" x1="3" y1="2" x2="21" y2="22">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
          <ellipse
            cx="12"
            cy="12"
            rx="9.5"
            ry="4.2"
            transform="rotate(-28 12 12)"
            stroke="url(#agyGrad)"
            strokeWidth="1.6"
            opacity="0.85"
          />
          <path
            d="M12 3.2L17.4 18.8H14.5L13.3 15.1H10.7L9.5 18.8H6.6L12 3.2ZM11.3 12.7H12.7L12 10.2L11.3 12.7Z"
            fill="url(#agyGrad)"
          />
          <circle cx="18.8" cy="7.4" r="1.5" fill="#E0F2FE" />
        </svg>
      );

    case 'codex':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="OpenAI Codex"
        >
          <defs>
            <linearGradient id="codexGrad" x1="2" y1="2" x2="22" y2="22">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.6L19.8 7.1V16.9L12 21.4L4.2 16.9V7.1L12 2.6Z"
            stroke="url(#codexGrad)"
            strokeWidth="1.7"
            fill="rgba(16, 185, 129, 0.12)"
          />
          <path
            d="M9.6 9.2L6.8 12L9.6 14.8M14.4 9.2L17.2 12L14.4 14.8M12.8 8.4L11.2 15.6"
            stroke="#ECFDF5"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'grok':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="Grok"
        >
          <defs>
            <linearGradient id="grokGrad" x1="3" y1="3" x2="21" y2="21">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <circle
            cx="12"
            cy="12"
            r="8.2"
            stroke="url(#grokGrad)"
            strokeWidth="1.9"
            strokeDasharray="38 14"
            strokeLinecap="round"
          />
          <path
            d="M6.2 18.2L18.4 5.4"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="15.8" cy="15.6" r="1.6" fill="#E2E8F0" />
        </svg>
      );

    case 'gemini':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="Gemini"
        >
          <defs>
            <linearGradient id="geminiGrad" x1="3" y1="3" x2="21" y2="21">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="50%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#F472B6" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.5C12.8 7.8 16.2 11.2 21.5 12C16.2 12.8 12.8 16.2 12 21.5C11.2 16.2 7.8 12.8 2.5 12C7.8 11.2 11.2 7.8 12 2.5Z"
            fill="url(#geminiGrad)"
          />
        </svg>
      );

    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-label="Agent"
        >
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15"
            rx="4"
            stroke="#FBBF24"
            strokeWidth="1.8"
          />
          <path
            d="M8 10L10.5 12L8 14M12.5 14H16"
            stroke="#FEF3C7"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};
