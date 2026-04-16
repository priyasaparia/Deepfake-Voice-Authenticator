import React from 'react';
import { AlertTriangle, CheckCircle, Info, ShieldAlert } from 'lucide-react';

const ALERT_CONFIG = {
  danger: {
    icon: ShieldAlert,
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    text: 'text-red-400',
    iconColor: 'text-red-500',
  },
  warning: {
    icon: AlertTriangle,
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/30',
    text: 'text-yellow-400',
    iconColor: 'text-yellow-500',
  },
  safe: {
    icon: CheckCircle,
    bg: 'bg-green-500/10',
    border: 'border-green-500/30',
    text: 'text-green-400',
    iconColor: 'text-green-500',
  },
  info: {
    icon: Info,
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    text: 'text-blue-400',
    iconColor: 'text-blue-500',
  },
};

export default function AlertPanel({ alerts = [] }) {
  if (alerts.length === 0) return null;

  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
        Alerts
      </h3>
      <div className="space-y-2">
        {alerts.map((alert, i) => {
          const config = ALERT_CONFIG[alert.level] || ALERT_CONFIG.info;
          const Icon = config.icon;
          return (
            <div
              key={i}
              className={`flex items-start gap-3 p-3 rounded-xl border ${config.bg} ${config.border}`}
            >
              <Icon className={`w-5 h-5 mt-0.5 flex-shrink-0 ${config.iconColor}`} />
              <span className={`text-sm ${config.text}`}>{alert.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
